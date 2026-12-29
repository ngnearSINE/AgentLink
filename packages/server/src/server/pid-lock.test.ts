import { mkdtemp, open, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

import {
  acquirePidLock,
  getPidLockInfo,
  isLocked,
  PidLockError,
  refreshPidLock,
  releasePidLock,
  updatePidLock,
} from "./pid-lock.js";

describe("pid-lock ownership", () => {
  test("writes and releases lock for explicit owner pid", async () => {
    const parent = await mkdtemp(join(tmpdir(), "agentlink-pid-lock-owner-"));
    const agentLinkHome = join(parent, "home");
    const ownerPid = process.pid + 10_000;

    try {
      await (
        acquirePidLock as unknown as (
          home: string,
          sockPath: string | null,
          options: { ownerPid: number },
        ) => Promise<void>
      )(agentLinkHome, null, { ownerPid });

      if (process.platform !== "win32") {
        expect((await stat(agentLinkHome)).mode & 0o777).toBe(0o700);
      }
      const lock = await getPidLockInfo(agentLinkHome);
      expect(lock?.pid).toBe(ownerPid);
      expect(lock?.listen).toBeNull();
      expect(lock?.ownerEndpoint).toBeUndefined();
      expect(lock?.heartbeat).toBe(true);

      await updatePidLock(
        agentLinkHome,
        {
          listen: "127.0.0.1:6797",
          serverId: "srv_test",
          ownerEndpoint: "/run/user/1000/agentlink/owner-1234567890abcdef.sock",
        },
        { ownerPid },
      );

      const updatedLock = await getPidLockInfo(agentLinkHome);
      expect(updatedLock?.listen).toBe("127.0.0.1:6797");
      expect(updatedLock?.ownerEndpoint).toBe(
        "/run/user/1000/agentlink/owner-1234567890abcdef.sock",
      );

      // Degraded worker without ownerEndpoint clears the previous ownerEndpoint.
      await updatePidLock(
        agentLinkHome,
        { listen: "127.0.0.1:6797", serverId: "srv_test" },
        { ownerPid },
      );
      const degradedLock = await getPidLockInfo(agentLinkHome);
      expect(degradedLock?.listen).toBe("127.0.0.1:6797");
      expect(degradedLock?.ownerEndpoint).toBeUndefined();

      // Worker exit clears both listen and ownerEndpoint.
      await updatePidLock(
        agentLinkHome,
        { listen: null, serverId: null, ownerEndpoint: undefined },
        { ownerPid },
      );
      const clearedLock = await getPidLockInfo(agentLinkHome);
      expect(clearedLock?.listen).toBeNull();
      expect(clearedLock?.ownerEndpoint).toBeUndefined();

      await (
        releasePidLock as unknown as (home: string, options: { ownerPid: number }) => Promise<void>
      )(agentLinkHome, { ownerPid: ownerPid + 1 });
      const lockAfterWrongOwnerRelease = await getPidLockInfo(agentLinkHome);
      expect(lockAfterWrongOwnerRelease?.pid).toBe(ownerPid);

      await (
        releasePidLock as unknown as (home: string, options: { ownerPid: number }) => Promise<void>
      )(agentLinkHome, { ownerPid });
      const lockAfterOwnerRelease = await getPidLockInfo(agentLinkHome);
      expect(lockAfterOwnerRelease).toBeNull();
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  });

  test("keeps a stale heartbeat lock when the recorded pid is alive without a reachability check", async () => {
    const agentLinkHome = await mkdtemp(join(tmpdir(), "agentlink-pid-lock-stale-heartbeat-"));
    const replacementOwnerPid = process.pid + 10_000;

    try {
      const pidPath = join(agentLinkHome, "agentlink.pid");
      await writeFile(
        pidPath,
        JSON.stringify({
          pid: process.pid,
          startedAt: new Date().toISOString(),
          hostname: "old-host",
          uid: process.getuid?.() ?? 0,
          listen: "127.0.0.1:6797",
          desktopManaged: true,
          heartbeat: true,
        }),
      );
      const staleTime = new Date(Date.now() - 10 * 60_000);
      await utimes(pidPath, staleTime, staleTime);

      await expect(isLocked(agentLinkHome)).resolves.toMatchObject({ locked: true });
      await expect(
        acquirePidLock(agentLinkHome, null, { ownerPid: replacementOwnerPid }),
      ).rejects.toThrow("Another AgentLink daemon is already running");

      const lock = await getPidLockInfo(agentLinkHome);
      expect(lock?.pid).toBe(process.pid);
    } finally {
      await rm(agentLinkHome, { recursive: true, force: true });
    }
  });

  test("preserves a stale live desktop heartbeat lock", async () => {
    const agentLinkHome = await mkdtemp(
      join(tmpdir(), "agentlink-pid-lock-stale-desktop-heartbeat-"),
    );
    const replacementOwnerPid = process.pid + 10_000;

    try {
      const pidPath = join(agentLinkHome, "agentlink.pid");
      await writeFile(
        pidPath,
        JSON.stringify({
          pid: process.pid,
          startedAt: new Date().toISOString(),
          hostname: "old-host",
          uid: process.getuid?.() ?? 0,
          listen: "127.0.0.1:6797",
          desktopManaged: true,
          heartbeat: true,
        }),
      );
      const staleTime = new Date(Date.now() - 10 * 60_000);
      await utimes(pidPath, staleTime, staleTime);

      await expect(
        acquirePidLock(agentLinkHome, null, { ownerPid: replacementOwnerPid }),
      ).rejects.toThrow("Another AgentLink daemon is already running");

      const lock = await getPidLockInfo(agentLinkHome);
      expect(lock?.pid).toBe(process.pid);
      expect(lock?.listen).toBe("127.0.0.1:6797");
    } finally {
      await rm(agentLinkHome, { recursive: true, force: true });
    }
  });

  test("keeps a stale live lock written by a pre-heartbeat daemon", async () => {
    const agentLinkHome = await mkdtemp(join(tmpdir(), "agentlink-pid-lock-legacy-live-"));
    const pidPath = join(agentLinkHome, "agentlink.pid");

    try {
      await writeFile(
        pidPath,
        JSON.stringify({
          pid: process.pid,
          startedAt: new Date().toISOString(),
          hostname: "old-host",
          uid: process.getuid?.() ?? 0,
          listen: "127.0.0.1:6797",
          desktopManaged: true,
        }),
      );
      const staleTime = new Date(Date.now() - 10 * 60_000);
      await utimes(pidPath, staleTime, staleTime);

      await expect(
        acquirePidLock(agentLinkHome, null, { ownerPid: process.pid + 10_000 }),
      ).rejects.toThrow("Another AgentLink daemon is already running");

      const lock = await getPidLockInfo(agentLinkHome);
      expect(lock?.pid).toBe(process.pid);
    } finally {
      await rm(agentLinkHome, { recursive: true, force: true });
    }
  });

  test("preserves a stale live legacy desktop lock", async () => {
    const agentLinkHome = await mkdtemp(join(tmpdir(), "agentlink-pid-lock-legacy-desktop-"));
    const replacementOwnerPid = process.pid + 10_000;
    const pidPath = join(agentLinkHome, "agentlink.pid");

    try {
      await writeFile(
        pidPath,
        JSON.stringify({
          pid: process.pid,
          startedAt: new Date().toISOString(),
          hostname: "old-host",
          uid: process.getuid?.() ?? 0,
          listen: "127.0.0.1:6797",
          desktopManaged: true,
        }),
      );
      const staleTime = new Date(Date.now() - 10 * 60_000);
      await utimes(pidPath, staleTime, staleTime);

      await expect(
        acquirePidLock(agentLinkHome, null, { ownerPid: replacementOwnerPid }),
      ).rejects.toThrow("Another AgentLink daemon is already running");

      const lock = await getPidLockInfo(agentLinkHome);
      expect(lock?.pid).toBe(process.pid);
      expect(lock?.heartbeat).toBeUndefined();
    } finally {
      await rm(agentLinkHome, { recursive: true, force: true });
    }
  });

  test("rejects a heartbeat refresh after another supervisor takes ownership", async () => {
    const agentLinkHome = await mkdtemp(join(tmpdir(), "agentlink-pid-lock-refresh-owner-"));

    try {
      await acquirePidLock(agentLinkHome, null, { ownerPid: process.pid + 10_000 });

      await expect(refreshPidLock(agentLinkHome, { ownerPid: process.pid })).rejects.toBeInstanceOf(
        PidLockError,
      );
    } finally {
      await rm(agentLinkHome, { recursive: true, force: true });
    }
  });

  test("retries a heartbeat refresh while its owner is rewriting the lock", async () => {
    const agentLinkHome = await mkdtemp(join(tmpdir(), "agentlink-pid-lock-refresh-rewrite-"));
    const pidPath = join(agentLinkHome, "agentlink.pid");

    try {
      await acquirePidLock(agentLinkHome, null, { ownerPid: process.pid });
      const lock = await getPidLockInfo(agentLinkHome);
      expect(lock).not.toBeNull();

      const rewriteHandle = await open(pidPath, "r+");
      await rewriteHandle.truncate(0);

      const refresh = refreshPidLock(agentLinkHome, { ownerPid: process.pid });
      await new Promise((resolve) => setTimeout(resolve, 250));
      await rewriteHandle.writeFile(JSON.stringify(lock));
      await rewriteHandle.close();

      await expect(refresh).resolves.toBeUndefined();
    } finally {
      await rm(agentLinkHome, { recursive: true, force: true });
    }
  });

  test("keeps a fresh lock when the recorded pid is alive", async () => {
    const agentLinkHome = await mkdtemp(join(tmpdir(), "agentlink-pid-lock-fresh-heartbeat-"));

    try {
      await writeFile(
        join(agentLinkHome, "agentlink.pid"),
        JSON.stringify({
          pid: process.pid,
          startedAt: new Date().toISOString(),
          hostname: "current-host",
          uid: process.getuid?.() ?? 0,
          listen: "127.0.0.1:6797",
          desktopManaged: true,
          heartbeat: true,
        }),
      );

      await expect(
        acquirePidLock(agentLinkHome, null, { ownerPid: process.pid + 10_000 }),
      ).rejects.toThrow("Another AgentLink daemon is already running");

      const lock = await getPidLockInfo(agentLinkHome);
      expect(lock?.pid).toBe(process.pid);
      expect(lock?.listen).toBe("127.0.0.1:6797");
    } finally {
      await rm(agentLinkHome, { recursive: true, force: true });
    }
  });

  test("starts over an empty lock file left by a supervisor killed before writing it", async () => {
    const agentLinkHome = await mkdtemp(join(tmpdir(), "agentlink-pid-lock-empty-"));
    const ownerPid = process.pid + 10_000;

    try {
      await writeFile(join(agentLinkHome, "agentlink.pid"), "");

      await expect(getPidLockInfo(agentLinkHome)).resolves.toBeNull();
      await acquirePidLock(agentLinkHome, null, { ownerPid });

      const lock = await getPidLockInfo(agentLinkHome);
      expect(lock?.pid).toBe(ownerPid);
    } finally {
      await rm(agentLinkHome, { recursive: true, force: true });
    }
  });

  test("keeps a lock file whose contents cannot be read as a lock", async () => {
    const agentLinkHome = await mkdtemp(join(tmpdir(), "agentlink-pid-lock-unparseable-"));
    const pidPath = join(agentLinkHome, "agentlink.pid");

    try {
      await writeFile(pidPath, JSON.stringify({ pid: "unknown" }));

      await expect(
        acquirePidLock(agentLinkHome, null, { ownerPid: process.pid + 10_000 }),
      ).rejects.toThrow("Cannot read daemon state");

      await expect(readFile(pidPath, "utf-8")).resolves.toBe(JSON.stringify({ pid: "unknown" }));
    } finally {
      await rm(agentLinkHome, { recursive: true, force: true });
    }
  });
});
