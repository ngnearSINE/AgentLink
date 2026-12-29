import { once } from "node:events";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { createNodeRelay, type NodeRelay, type NodeRelayOptions } from "./node-adapter.js";
import {
  deriveRelayRouteId,
  formatRelayPreimageAuthHeader,
  generateRelayRouteSecret,
} from "./route-auth.js";

let relay: NodeRelay;
let server: Server;

async function startRelay(options?: NodeRelayOptions): Promise<void> {
  relay = createNodeRelay(options);
  server = createServer();
  server.on("upgrade", (request, socket, head) => relay.handleUpgrade(request, socket, head));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
}

afterEach(() => {
  relay.close();
  server.closeAllConnections();
  server.close();
});

/** A peer that keeps what it receives, so a frame that arrives early is not lost. */
class Peer {
  readonly socket: WebSocket;
  private readonly received: string[] = [];
  private wake = () => {};

  constructor(query: string, headers: Record<string, string> = {}) {
    const { port } = server.address() as AddressInfo;
    this.socket = new WebSocket(`ws://127.0.0.1:${port}/ws?${query}`, { headers });
    this.socket.on("message", (data, isBinary) => {
      this.received.push(`${isBinary ? "binary" : "text"}:${data.toString()}`);
      this.wake();
    });
  }

  async open(): Promise<this> {
    await once(this.socket, "open");
    return this;
  }

  async next(): Promise<string> {
    while (this.received.length === 0) {
      await new Promise<void>((resolve) => {
        this.wake = resolve;
      });
    }
    return this.received.shift()!;
  }

  async closed(): Promise<number> {
    const [code] = await once(this.socket, "close");
    return code as number;
  }

  async refused(): Promise<{ status?: number; reason?: string | string[] }> {
    const [, response] = await once(this.socket, "unexpected-response");
    return {
      status: response.statusCode,
      reason: response.headers["x-agentlink-relay-error"],
    };
  }
}

const connect = (query: string, headers?: Record<string, string>) =>
  new Peer(query, headers).open();

describe("relay in Node", () => {
  it("carries text and binary both ways, starting with what the client sent first", async () => {
    await startRelay();
    const control = await connect("serverId=d1&role=server&v=2");
    expect(await control.next()).toBe('text:{"type":"sync","connectionIds":[]}');

    const client = await connect("serverId=d1&role=client&connectionId=c1&v=2");
    expect(await control.next()).toBe('text:{"type":"connected","connectionId":"c1"}');
    client.socket.send("hello");
    client.socket.send(Buffer.from("early"));

    const data = await connect("serverId=d1&role=server&connectionId=c1&v=2");
    expect(await data.next()).toBe("text:hello");
    expect(await data.next()).toBe("binary:early");
    data.socket.send(Buffer.from("reply"));
    expect(await client.next()).toBe("binary:reply");

    client.socket.close();
    expect(await data.closed()).toBe(1001);
    expect(await control.next()).toBe('text:{"type":"disconnected","connectionId":"c1"}');
  });

  it("keeps daemons apart", async () => {
    await startRelay();
    const first = await connect("serverId=d1&role=server&v=2");
    const second = await connect("serverId=d2&role=server&v=2");
    await first.next();
    await second.next();
    await connect("serverId=d2&role=client&connectionId=c1&v=2");
    expect(await second.next()).toContain("connected");
    first.socket.send(JSON.stringify({ type: "ping" }));
    expect(await first.next()).toContain("pong");
  });

  it("closes the client when its daemon goes away, and forgets empty rooms", async () => {
    await startRelay();
    const client = await connect("serverId=d1&role=client&connectionId=c1&v=2");
    const data = await connect("serverId=d1&role=server&connectionId=c1&v=2");
    expect(relay.connectionCount()).toBe(2);
    data.socket.terminate();
    expect(await client.closed()).toBe(1012);
    // The client can see the close before the relay's own socket has finished closing.
    await expect.poll(() => relay.connectionCount()).toBe(0);
  });

  it("accepts a self-proving route only from the daemon that holds its secret", async () => {
    await startRelay();
    const secret = generateRelayRouteSecret();
    const query = `serverId=${deriveRelayRouteId(secret)}&role=server&v=2`;
    expect(await new Peer(query).refused()).toEqual({ status: 403, reason: "missing_auth" });
    const other = formatRelayPreimageAuthHeader(generateRelayRouteSecret());
    expect(await new Peer(query, { authorization: other }).refused()).toEqual({
      status: 403,
      reason: "route_denied",
    });
    const daemon = await connect(query, { authorization: formatRelayPreimageAuthHeader(secret) });
    expect(await daemon.next()).toContain("sync");
  });

  it("lets in only the listed daemons and their clients", async () => {
    await startRelay({ allowedServerIds: new Set(["mine"]) });
    await connect("serverId=mine&role=server&v=2");
    await connect("serverId=mine&role=client&connectionId=c1&v=2");
    expect((await new Peer("serverId=other&role=server&v=2").refused()).status).toBe(403);
    expect((await new Peer("serverId=other&role=client&v=2").refused()).status).toBe(403);
  });

  it("limits connections per daemon and in total", async () => {
    await startRelay({ maxConnectionsPerDaemon: 1, maxConnections: 2 });
    await connect("serverId=d1&role=client&connectionId=c1&v=2");
    expect((await new Peer("serverId=d1&role=client&connectionId=c2&v=2").refused()).status).toBe(
      429,
    );
    await connect("serverId=d2&role=client&connectionId=c1&v=2");
    expect((await new Peer("serverId=d3&role=client&connectionId=c1&v=2").refused()).status).toBe(
      503,
    );
  });

  it("drops a client that sends too much while its daemon is away", async () => {
    await startRelay({ maxPendingBytes: 1000 });
    const client = await connect("serverId=d1&role=client&connectionId=c1&v=2");
    client.socket.send(Buffer.alloc(600));
    client.socket.send(Buffer.alloc(600));
    expect(await client.closed()).toBe(1013);
  });

  it("drops a peer that stops answering", async () => {
    await startRelay({ heartbeatMs: 50 });
    const { port } = server.address() as AddressInfo;
    const silent = new WebSocket(`ws://127.0.0.1:${port}/ws?serverId=d1&role=client&v=2`, {
      autoPong: false,
    });
    await once(silent, "open");
    const answering = await connect("serverId=d2&role=client&v=2");
    const [code] = await once(silent, "close");
    expect(code).toBe(1006);
    expect(answering.socket.readyState).toBe(WebSocket.OPEN);
  });
});
