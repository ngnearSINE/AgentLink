import { describe, expect, it } from "vitest";
import { redirectSystemPath } from "./native-intent";

// Expo Router would treat these as routes and replace the whole app, and the
// pairing sheet with it, with its unmatched-route screen.
const connectionLinks = [
  "agentlink://pair#offer=abc",
  "agentlink://pair#connect=abc",
  "agentlink:///#offer=abc",
  "relay://relay.example.test:443?offer=abc",
];

describe("redirectSystemPath", () => {
  it.each(connectionLinks)("starts the app at its root for %s", (path) => {
    expect(redirectSystemPath({ path, initial: true })).toBe("/");
  });

  it.each(connectionLinks)("leaves a running app where it is for %s", (path) => {
    expect(redirectSystemPath({ path, initial: false })).toBeNull();
  });

  it.each([
    "agentlink://h/server-1/agent/agent-1",
    "agentlink://settings/appearance",
    "agentlink:///",
  ])("routes %s as usual", (path) => {
    expect(redirectSystemPath({ path, initial: false })).toBe(path);
  });
});
