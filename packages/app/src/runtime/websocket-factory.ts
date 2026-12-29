import { nativeWebSocketFactory } from "@agentlink/client/internal/daemon-client-websocket-transport";
import type { WebSocketFactory } from "@agentlink/client/internal/daemon-client-transport-types";

export function createAppWebSocketFactory(): WebSocketFactory {
  return nativeWebSocketFactory;
}
