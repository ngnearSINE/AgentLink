import { describe, expect, it } from "vitest";
import {
  buildDirectConnectionUri,
  isImportableConnectionLink,
  normalizeDirectConnectionHost,
  parseDirectConnectionPaste,
} from "./direct-connection-host";

const labels = {
  hostRequired: "host required",
  invalidPort: "invalid port",
};

function buildUri(host: string, port = "6797"): string {
  return buildDirectConnectionUri({ host, port, useTls: false, password: "" }, labels);
}

describe("normalizeDirectConnectionHost", () => {
  it.each([
    ["100.66.69.36", { host: "100.66.69.36", port: null, isIpv6: false }],
    ["  100.66.69.36  ", { host: "100.66.69.36", port: null, isIpv6: false }],
    ["100.66.69.36:6797", { host: "100.66.69.36", port: "6797", isIpv6: false }],
    ["tcp://100.66.69.36:6797", { host: "100.66.69.36", port: "6797", isIpv6: false }],
    ["http://100.66.69.36:6797/path?x=1#y", { host: "100.66.69.36", port: "6797", isIpv6: false }],
    ["HTTPS://example.test", { host: "example.test", port: null, isIpv6: false }],
    ["my-host.local:7000", { host: "my-host.local", port: "7000", isIpv6: false }],
    ["[::1]", { host: "::1", port: null, isIpv6: true }],
    ["[::1]:7000", { host: "::1", port: "7000", isIpv6: true }],
    ["::1", { host: "::1", port: null, isIpv6: true }],
    ["fe80::1", { host: "fe80::1", port: null, isIpv6: true }],
    ["", { host: "", port: null, isIpv6: false }],
  ])("normalizes %j", (input, expected) => {
    expect(normalizeDirectConnectionHost(input)).toEqual(expected);
  });
});

describe("buildDirectConnectionUri", () => {
  it.each([
    ["100.66.69.36", "tcp://100.66.69.36:6797"],
    ["100.66.69.36:6797", "tcp://100.66.69.36:6797"],
    ["tcp://100.66.69.36:6797", "tcp://100.66.69.36:6797"],
    ["http://100.66.69.36:6797/path?x", "tcp://100.66.69.36:6797"],
    ["my-host.local:6797", "tcp://my-host.local:6797"],
    ["[::1]", "tcp://[::1]:6797"],
    ["[::1]:7000", "tcp://[::1]:7000"],
    ["::1", "tcp://[::1]:6797"],
    ["fe80::1", "tcp://[fe80::1]:6797"],
  ])("builds a tcp URI from host %j", (host, expected) => {
    expect(buildUri(host)).toBe(expected);
  });

  it("lets a port typed in the host field override the port field", () => {
    expect(buildUri("100.66.69.36:7000", "6797")).toBe("tcp://100.66.69.36:7000");
  });

  it("keeps TLS and password settings", () => {
    expect(
      buildDirectConnectionUri(
        { host: "tcp://example.test:443", port: "6797", useTls: true, password: "secret" },
        labels,
      ),
    ).toBe("tcp://example.test:443?ssl=true&password=secret");
  });

  it("honors scheme, ssl, and password from a typed URI in Host", () => {
    expect(
      buildDirectConnectionUri(
        {
          host: "tcp://secure.example.test:7443?ssl=true&password=example",
          port: "6797",
          useTls: false,
          password: "",
        },
        labels,
      ),
    ).toBe("tcp://secure.example.test:7443?ssl=true&password=example");
    expect(
      buildDirectConnectionUri(
        { host: "https://myhost.ts.net", port: "6797", useTls: false, password: "" },
        labels,
      ),
    ).toBe("tcp://myhost.ts.net:443?ssl=true");
  });

  it.each(["", "   ", "tcp://", "http:///path"])("requires a host for %j", (host) => {
    expect(() => buildUri(host)).toThrow("host required");
  });

  it("rejects an invalid port", () => {
    expect(() => buildUri("100.66.69.36", "70000")).toThrow("invalid port");
    expect(() => buildUri("100.66.69.36:0")).toThrow("invalid port");
    expect(() => buildUri("[::1]:0x10")).toThrow("invalid port");
    expect(() => buildUri("100.66.69.36", "0x10")).toThrow("invalid port");
  });
});

describe("parseDirectConnectionPaste", () => {
  it.each([
    ["localhost:6798", { host: "localhost", port: "6798" }],
    ["  localhost:6798\n", { host: "localhost", port: "6798" }],
    ["100.91.42.18:6797", { host: "100.91.42.18", port: "6797" }],
    ["hetzner.tail8a2f.ts.net:6798", { host: "hetzner.tail8a2f.ts.net", port: "6798" }],
    ["localhost:6798/", { host: "localhost", port: "6798" }],
    ["localhost:6798/ws", { host: "localhost", port: "6798" }],
    ["[::1]:6798", { host: "::1", port: "6798" }],
    ["[fe80::1]:7000/", { host: "fe80::1", port: "7000" }],
    ["[::1]", { host: "::1" }],
    ["localhost/", { host: "localhost" }],
    ["http://localhost:6798", { host: "localhost", port: "6798", useTls: false }],
    ["http://localhost:6798/", { host: "localhost", port: "6798", useTls: false }],
    ["http://myhost.ts.net", { host: "myhost.ts.net", port: "80", useTls: false }],
    ["https://myhost.ts.net:6797", { host: "myhost.ts.net", port: "6797", useTls: true }],
    ["https://myhost.ts.net:6797/", { host: "myhost.ts.net", port: "6797", useTls: true }],
    ["HTTPS://MyHost.ts.net", { host: "MyHost.ts.net", port: "443", useTls: true }],
    ["https://myhost.ts.net/", { host: "myhost.ts.net", port: "443", useTls: true }],
    ["ws://localhost:6798/ws", { host: "localhost", port: "6798", useTls: false }],
    ["ws://myhost.ts.net/ws", { host: "myhost.ts.net", port: "80", useTls: false }],
    ["wss://myhost.ts.net:6797/ws", { host: "myhost.ts.net", port: "6797", useTls: true }],
    ["wss://myhost.ts.net/ws", { host: "myhost.ts.net", port: "443", useTls: true }],
    ["wss://[2001:db8::1]:7443/ws", { host: "2001:db8::1", port: "7443", useTls: true }],
    ["tcp://localhost:6798", { host: "localhost", port: "6798", useTls: false, password: "" }],
    [
      "tcp://myhost.ts.net:6797?ssl=true",
      { host: "myhost.ts.net", port: "6797", useTls: true, password: "" },
    ],
    [
      "tcp://myhost.ts.net:6797?ssl=true&password=a%26b%3Dc+d",
      { host: "myhost.ts.net", port: "6797", useTls: true, password: "a&b=c d" },
    ],
    [
      "tcp://[::1]:7000?ssl=true&password=secret",
      { host: "::1", port: "7000", useTls: true, password: "secret" },
    ],
    ["tcp://myhost.ts.net", { host: "myhost.ts.net", useTls: false, password: "" }],
    ["tcp://myhost.ts.net?ssl=true", { host: "myhost.ts.net", useTls: true, password: "" }],
    [
      "https://myhost.ts.net:6797?password=pw",
      { host: "myhost.ts.net", port: "6797", useTls: true, password: "pw" },
    ],
    [
      "https://:my%20pass@myhost.ts.net:6797",
      { host: "myhost.ts.net", port: "6797", useTls: true, password: "my pass" },
    ],
    [
      "localhost:6798?ssl=true&password=pw",
      { host: "localhost", port: "6798", useTls: true, password: "pw" },
    ],
  ])("extracts fields from %j", (input, expected) => {
    expect(parseDirectConnectionPaste(input)).toEqual(expected);
  });

  it.each([
    "",
    "   ",
    "localhost",
    "100.91.42.18",
    "::1",
    "fe80::1",
    "2001:db8::1",
    "localhost:0",
    "localhost:65536",
    "localhost:70000",
    "localhost:abc",
    "localhost:",
    "http://localhost:0",
    "http://localhost:70000",
    "http://localhost:abc",
    "http://localhost:",
    "tcp://localhost:abc",
    "http://",
    "https://",
    "tcp://",
    "http:///path",
    ":6798",
    "[]:6798",
    "ftp://example.com:21",
    "ssh://user@host:22",
    "fe80:abcd",
    "my host:6798",
    "line1\nlocalhost:6798",
    "ngnearSINE/AgentLink",
    "alice@example.com",
    "alice@example.com/",
    "relay://relay.agentlink.test:443/srv_abc?key=k",
    "https://agentlink.ngnear.dev/#connect=abc",
    "https://agentlink.ngnear.dev/#offer=abc",
  ])("returns null for %j", (input) => {
    expect(parseDirectConnectionPaste(input)).toBeNull();
  });
});

describe("isImportableConnectionLink", () => {
  it.each([
    "https://agentlink.ngnear.dev/#offer=abc",
    "relay://relay.example:443/srv_alpha?key=AAAA",
    "tcp://100.87.114.102:33367?invite=agentlink_inv_test",
    "tcp://[2001:db8::7]:6797?ssl=true&invite=agentlink_inv_test",
    "tcp://100.87.114.102:33367?%69nvite=agentlink_inv_test",
  ])("accepts %s", (link) => {
    expect(isImportableConnectionLink(link)).toBe(true);
  });

  it.each([
    "",
    "not a link",
    "tcp://100.87.114.102:33367",
    "tcp://100.87.114.102:33367?invite=",
    "tcp://100.87.114.102:33367#notes?invite=agentlink_inv_test",
    "tcp://100.87.114.102:33367?invite=a&invite=b",
    "tcp://100.87.114.102?invite=agentlink_inv_test",
    "tcp://100.87.114.102:99999?invite=agentlink_inv_test",
    "https://example.com/?invite=abc",
  ])("rejects %j", (link) => {
    expect(isImportableConnectionLink(link)).toBe(false);
  });
});
