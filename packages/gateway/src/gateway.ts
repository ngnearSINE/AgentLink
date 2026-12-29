import { createServer, type Server } from "node:http";
import { createNodeRelay, type NodeRelayOptions } from "@agentlink/relay/node";
import { createWebUiMiddleware } from "@agentlink/server/web-ui";
import express from "express";
import type { Logger } from "pino";
import { resolveLink } from "./links.js";

export interface GatewayOptions {
  /** The exported web app. Null serves only the relay and the links. */
  webAppDir: string | null;
  /** The pages under public-docs, without their extension. */
  docs: ReadonlySet<string>;
  llmsText: string;
  relay?: NodeRelayOptions;
  logger: Logger;
}

export interface Gateway {
  server: Server;
  close(): void;
}

export function createGateway(options: GatewayOptions): Gateway {
  const { webAppDir, docs, llmsText, logger } = options;
  const relay = createNodeRelay(options.relay);
  const app = express();
  app.disable("x-powered-by");

  app.use((_request, response, next) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("X-Frame-Options", "DENY");
    // The address of the app page holds a pairing offer.
    response.setHeader("Referrer-Policy", "no-referrer");
    next();
  });
  app.get("/health", (_request, response) => {
    response.json({ status: "ok", connections: relay.connectionCount() });
  });
  app.get("/ws", (_request, response) => {
    response.status(426).send("Expected WebSocket upgrade");
  });
  app.get("/llms.txt", (_request, response) => {
    response.type("text/plain").send(llmsText);
  });
  app.get(/^\/(docs|schemas|changelog|download)(\/|$)/, (request, response) => {
    const target = resolveLink(request.path, docs);
    if (target) response.redirect(302, target);
    else response.status(404).end();
  });
  app.use(
    createWebUiMiddleware({
      enabled: webAppDir !== null,
      distDir: webAppDir,
      label: null,
      logger,
    }),
  );

  const server = createServer(app);
  server.on("upgrade", (request, socket, head) => {
    const { pathname } = new URL(request.url ?? "/", "http://gateway.invalid");
    if (pathname !== "/ws") {
      socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
      return;
    }
    relay.handleUpgrade(request, socket, head).catch((error: unknown) => {
      logger.error({ err: error }, "Relay upgrade failed");
      socket.destroy();
    });
  });

  return {
    server,
    close() {
      relay.close();
      server.close();
    },
  };
}
