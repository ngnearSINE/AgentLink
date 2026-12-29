#!/usr/bin/env npx tsx

import assert from "node:assert";
import { getDaemonHost, resolveDaemonPassword } from "../src/utils/client.js";
import { selectDaemonTarget } from "../src/utils/daemon-target.js";
import { resolveCliVersion } from "../src/version.js";

console.log("=== CLI IPC Target Helpers ===\n");

{
  const target = selectDaemonTarget(
    { home: "/tmp/selected-home" },
    { AGENTLINK_HOST: "ignored:12345", AGENTLINK_LISTEN: "ignored:23456" },
  );
  assert.deepStrictEqual(target, { kind: "instance", home: "/tmp/selected-home" });
  assert.strictEqual(getDaemonHost({ target }), "home /tmp/selected-home");
  assert.throws(() =>
    selectDaemonTarget({}, { AGENTLINK_HOME: "/tmp/a", AGENTLINK_HOST: "unused:12345" }),
  );
}

{
  console.log("Test 8: CLI app version resolves for daemon hello compatibility");
  assert.match(resolveCliVersion(), /^\d+\.\d+\.\d+/);
  console.log("✓ CLI app version resolves for daemon hello compatibility\n");
}

{
  console.log("Test 10: daemon password resolution prefers TCP URI query, falls back to env");
  const previousEnv = process.env.AGENTLINK_PASSWORD;
  try {
    delete process.env.AGENTLINK_PASSWORD;
    assert.strictEqual(
      resolveDaemonPassword("tcp://example.com:6797?ssl=true&password=query-secret"),
      "query-secret",
    );
    assert.strictEqual(resolveDaemonPassword("tcp://missing.example:6797"), undefined);
    assert.strictEqual(resolveDaemonPassword("example.com:6797"), undefined);

    process.env.AGENTLINK_PASSWORD = "env-secret";
    assert.strictEqual(
      resolveDaemonPassword("tcp://example.com:6797?ssl=true&password=query-secret"),
      "query-secret",
      "URI password should take precedence over env var",
    );
    assert.strictEqual(
      resolveDaemonPassword("tcp://missing.example:6797"),
      "env-secret",
      "TCP host without query password should fall back to env var",
    );
    assert.strictEqual(
      resolveDaemonPassword("example.com:6797"),
      "env-secret",
      "Bare host should pick up env var password",
    );
    assert.strictEqual(resolveDaemonPassword("localhost:6797"), "env-secret");

    process.env.AGENTLINK_PASSWORD = "";
    assert.strictEqual(
      resolveDaemonPassword("localhost:6797"),
      undefined,
      "Empty env var should be treated as unset",
    );
  } finally {
    if (previousEnv === undefined) {
      delete process.env.AGENTLINK_PASSWORD;
    } else {
      process.env.AGENTLINK_PASSWORD = previousEnv;
    }
  }
  console.log("✓ daemon password resolution prefers TCP URI query, falls back to env\n");
}

console.log("=== All CLI IPC target tests passed ===");
