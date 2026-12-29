/**
 * Runs the relay in a plain Node process.
 *
 * The routing rules live in cloudflare-adapter.ts. This file supplies what Cloudflare gives that
 * code (rooms, tagged sockets, WebSocket pairs) and the limits a public process needs.
 */

import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type RawData, type WebSocket as NodeWebSocket } from "ws";
import worker, { RelayDurableObject, type DurableObjectState } from "./cloudflare-adapter.js";

export interface NodeRelayOptions {
  /** Daemons that may use this relay. Leave it out to let any daemon in. */
  allowedServerIds?: ReadonlySet<string>;
  maxConnections?: number;
  maxConnectionsPerDaemon?: number;
  maxMessageBytes?: number;
  /** Bytes one connection may have waiting: for its daemon to arrive, or for a slow reader. */
  maxPendingBytes?: number;
  heartbeatMs?: number;
}

export interface NodeRelay {
  /** Takes over an HTTP upgrade of `/ws`. Answers with an HTTP error when it refuses. */
  handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): Promise<void>;
  connectionCount(): number;
  close(): void;
}

const MIB = 1024 * 1024;
const DEFAULTS = {
  maxConnections: 1000,
  maxConnectionsPerDaemon: 100,
  maxMessageBytes: 32 * MIB,
  maxPendingBytes: 64 * MIB,
  heartbeatMs: 30_000,
};

type Frame = string | ArrayBuffer;

/** The relay's end of a connection. The relay may send before the HTTP upgrade has finished. */
class RelaySocket {
  alive = true;
  private socket: NodeWebSocket | null = null;
  private queued: Frame[] = [];
  private attachment: unknown = null;

  constructor(private readonly maxPendingBytes: number) {}

  open(socket: NodeWebSocket): void {
    this.socket = socket;
    for (const frame of this.queued.splice(0)) socket.send(frame);
  }

  /** Throws when the frame cannot be delivered: the relay then keeps it or restarts the session. */
  send(frame: Frame): void {
    if (!this.socket) {
      this.queued.push(frame);
      return;
    }
    if (this.socket.readyState !== this.socket.OPEN) throw new Error("WebSocket is not open");
    if (this.socket.bufferedAmount > this.maxPendingBytes) {
      this.socket.terminate();
      throw new Error("WebSocket reads too slowly");
    }
    this.socket.send(frame);
  }

  close(code?: number, reason?: string): void {
    this.socket?.close(code, reason);
  }

  /** Drops a peer that has not answered since the last call. */
  checkAlive(): void {
    if (!this.alive) {
      this.socket?.terminate();
      return;
    }
    this.alive = false;
    this.socket?.ping();
  }

  serializeAttachment(value: unknown): void {
    this.attachment = value;
  }

  deserializeAttachment(): unknown {
    return this.attachment;
  }
}

/** The relay code is typed against the browser's WebSocket and uses only what RelaySocket has. */
function asWebSocket(socket: RelaySocket): WebSocket {
  return socket as unknown as WebSocket;
}

function asRelaySocket(socket: WebSocket): RelaySocket {
  return socket as unknown as RelaySocket;
}

/** Stands in for Cloudflare's 101 response, which Node's Response refuses to build. */
class AcceptedResponse extends Response {
  constructor(
    readonly room: Room,
    readonly socket: RelaySocket,
  ) {
    super(null, { status: 204 });
  }
}

/** The sockets of one daemon's room, by the tags the relay looks them up with. */
class RoomSockets implements DurableObjectState {
  private readonly tagsOf = new Map<RelaySocket, readonly string[]>();
  private readonly tagged = new Map<string, Set<WebSocket>>();

  get size(): number {
    return this.tagsOf.size;
  }

  all(): RelaySocket[] {
    return [...this.tagsOf.keys()];
  }

  acceptWebSocket(socket: WebSocket, tags: string[] = []): void {
    this.tagsOf.set(asRelaySocket(socket), tags);
    for (const tag of tags) {
      const members = this.tagged.get(tag) ?? new Set();
      this.tagged.set(tag, members.add(socket));
    }
  }

  getWebSockets(tag?: string): WebSocket[] {
    if (tag === undefined) return this.all().map(asWebSocket);
    return [...(this.tagged.get(tag) ?? [])];
  }

  remove(socket: RelaySocket): void {
    for (const tag of this.tagsOf.get(socket) ?? []) {
      const members = this.tagged.get(tag);
      members?.delete(asWebSocket(socket));
      if (members?.size === 0) this.tagged.delete(tag);
    }
    this.tagsOf.delete(socket);
  }
}

class Room extends RelayDurableObject {
  constructor(
    readonly sockets: RoomSockets,
    private readonly maxPendingBytes: number,
  ) {
    super(sockets);
  }

  protected override createWebSocketPair(): [WebSocket, WebSocket] {
    const socket = asWebSocket(new RelaySocket(this.maxPendingBytes));
    return [socket, socket];
  }

  protected override asSwitchingProtocolsResponse(client: WebSocket): Response {
    return new AcceptedResponse(this, asRelaySocket(client));
  }

  protected override bufferFrame(connectionId: string, message: Frame): void {
    super.bufferFrame(connectionId, message);
    let bytes = 0;
    for (const frame of this.pendingFrames.get(connectionId) ?? []) {
      bytes += typeof frame === "string" ? Buffer.byteLength(frame) : frame.byteLength;
    }
    if (bytes <= this.maxPendingBytes) return;
    this.pendingFrames.delete(connectionId);
    for (const client of this.sockets.getWebSockets(`client:${connectionId}`)) {
      client.close(1013, "Daemon is not reading");
    }
  }
}

function toFrame(data: RawData, isBinary: boolean): Frame {
  // `binaryType` is "arraybuffer", so binary messages already are one.
  if (isBinary) return data as ArrayBuffer;
  return data.toString();
}

function refuse(socket: Duplex, status: number, message: string, headers = ""): void {
  socket.end(
    `HTTP/1.1 ${status} ${message}\r\nConnection: close\r\nContent-Length: 0\r\n${headers}\r\n`,
  );
}

function toRequest(request: IncomingMessage): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }
  return new Request(new URL(request.url ?? "/", "http://relay.invalid"), { headers });
}

export function createNodeRelay(options: NodeRelayOptions = {}): NodeRelay {
  const { allowedServerIds } = options;
  const limits = { ...DEFAULTS, ...options };
  const rooms = new Map<string, Room>();
  const server = new WebSocketServer({
    noServer: true,
    maxPayload: limits.maxMessageBytes,
    // Every payload is encrypted, so compressing it costs memory and saves nothing.
    perMessageDeflate: false,
  });

  const connectionCount = () => {
    let count = 0;
    for (const room of rooms.values()) count += room.sockets.size;
    return count;
  };

  const leave = (name: string, room: Room, socket: RelaySocket) => {
    room.sockets.remove(socket);
    if (room.sockets.size === 0 && rooms.get(name) === room) rooms.delete(name);
  };

  const heartbeat = setInterval(() => {
    for (const room of rooms.values()) {
      for (const socket of room.sockets.all()) socket.checkAlive();
    }
  }, limits.heartbeatMs);
  heartbeat.unref();

  const route = async (request: Request) => {
    let roomName = "";
    const response = await worker.fetch(request, {
      RELAY: {
        idFromName: (name) => name,
        get: (id) => ({
          fetch: (routed) => {
            roomName = id.toString();
            const existing = rooms.get(roomName);
            if (existing && existing.sockets.size >= limits.maxConnectionsPerDaemon) {
              return Promise.resolve(new Response(null, { status: 429 }));
            }
            const room = existing ?? new Room(new RoomSockets(), limits.maxPendingBytes);
            rooms.set(roomName, room);
            return room.fetch(routed).finally(() => {
              if (room.sockets.size === 0) rooms.delete(roomName);
            });
          },
        }),
      },
    });
    return { roomName, response };
  };

  return {
    connectionCount,

    async handleUpgrade(request, socket, head) {
      // The peer may vanish at any point before `ws` takes the socket over.
      const ignoreError = () => socket.destroy();
      socket.on("error", ignoreError);

      const incoming = toRequest(request);
      const serverId = new URL(incoming.url).searchParams.get("serverId");
      if (allowedServerIds && !(serverId && allowedServerIds.has(serverId))) {
        refuse(socket, 403, "Forbidden", "x-agentlink-relay-error: route_denied\r\n");
        return;
      }
      if (connectionCount() >= limits.maxConnections) {
        refuse(socket, 503, "Relay is full");
        return;
      }

      const { roomName, response } = await route(incoming);
      if (!(response instanceof AcceptedResponse)) {
        const reason = response.headers.get("x-agentlink-relay-error");
        refuse(
          socket,
          response.status,
          "Refused",
          reason ? `x-agentlink-relay-error: ${reason}\r\n` : "",
        );
        return;
      }

      const { room, socket: relaySocket } = response;
      let opened = false;
      // `ws` runs the callback before handleUpgrade returns, or never when the handshake is invalid.
      server.handleUpgrade(request, socket, head, (ws) => {
        opened = true;
        socket.off("error", ignoreError);
        ws.binaryType = "arraybuffer";
        ws.on("message", (data, isBinary) => {
          relaySocket.alive = true;
          room.webSocketMessage(asWebSocket(relaySocket), toFrame(data, isBinary));
        });
        ws.on("pong", () => {
          relaySocket.alive = true;
        });
        ws.on("error", (error) => room.webSocketError(asWebSocket(relaySocket), error));
        ws.on("close", (code, reason) => {
          leave(roomName, room, relaySocket);
          room.webSocketClose(asWebSocket(relaySocket), code, reason.toString(), code !== 1006);
        });
        relaySocket.open(ws);
      });
      if (!opened) {
        leave(roomName, room, relaySocket);
        room.webSocketClose(asWebSocket(relaySocket), 1006, "Upgrade failed", false);
      }
    },

    close() {
      clearInterval(heartbeat);
      for (const room of rooms.values()) {
        for (const socket of room.sockets.all()) socket.close(1001, "Relay is restarting");
      }
      server.close();
    },
  };
}
