import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";
import { resolveCliInstallSourcePath, resolveCliShimPath } from "./path";

describe("cli-install-path", () => {
  it("uses the bundled shim for packaged macOS installs", () => {
    expect(
      resolveCliInstallSourcePath({
        platform: "darwin",
        isPackaged: true,
        executablePath: "/Applications/AgentLink.app/Contents/MacOS/AgentLink",
        shimPath: "/Applications/AgentLink.app/Contents/Resources/bin/agentlink",
      }),
    ).toBe("/Applications/AgentLink.app/Contents/Resources/bin/agentlink");
  });

  it("prefers the original AppImage path on linux", () => {
    expect(
      resolveCliInstallSourcePath({
        platform: "linux",
        isPackaged: true,
        executablePath: "/tmp/.mount_agentlink123/agentlink",
        shimPath: "/tmp/.mount_agentlink123/resources/bin/agentlink",
        appImagePath: "/home/user/Applications/AgentLink.AppImage",
      }),
    ).toBe("/home/user/Applications/AgentLink.AppImage");
  });

  it("uses the bundled shim for packaged linux installs outside an AppImage", () => {
    expect(
      resolveCliInstallSourcePath({
        platform: "linux",
        isPackaged: true,
        executablePath: "/opt/AgentLink/AgentLink",
        shimPath: "/opt/AgentLink/resources/bin/agentlink",
      }),
    ).toBe("/opt/AgentLink/resources/bin/agentlink");
  });

  it("falls back to the shim on windows and in development", () => {
    expect(
      resolveCliInstallSourcePath({
        platform: "win32",
        isPackaged: true,
        executablePath: "C:\\Users\\user\\AppData\\Local\\Programs\\AgentLink\\AgentLink.exe",
        shimPath:
          "C:\\Users\\user\\AppData\\Local\\Programs\\AgentLink\\resources\\bin\\agentlink.cmd",
      }),
    ).toBe("C:\\Users\\user\\AppData\\Local\\Programs\\AgentLink\\resources\\bin\\agentlink.cmd");

    expect(
      resolveCliInstallSourcePath({
        platform: "linux",
        isPackaged: false,
        executablePath: "/opt/AgentLink/agentlink",
        shimPath: "/opt/AgentLink/resources/bin/agentlink",
      }),
    ).toBe("/opt/AgentLink/resources/bin/agentlink");
  });
});

describe("CLI executable selection", () => {
  const resolveWorkspaceCli = () =>
    createRequire(import.meta.url).resolve("@agentlink/cli/bin/agentlink");

  it("uses the workspace CLI for an unpackaged Electron launcher", () => {
    expect(
      resolveCliShimPath({
        platform: "linux",
        isPackaged: false,
        executablePath: "/nix/store/electron/bin/electron",
        resolveWorkspaceCli,
      }),
    ).toBe(resolveWorkspaceCli());
  });

  it("uses the application shim for a packaged launcher", () => {
    expect(
      resolveCliShimPath({
        platform: "linux",
        isPackaged: true,
        executablePath: "/opt/AgentLink/agentlink",
        resolveWorkspaceCli,
      }),
    ).toBe(path.join("/opt/AgentLink", "resources", "bin", "agentlink"));
    expect(
      resolveCliShimPath({
        platform: "darwin",
        isPackaged: true,
        executablePath: "/Applications/AgentLink.app/Contents/MacOS/AgentLink",
        resolveWorkspaceCli,
      }),
    ).toBe(path.join("/Applications/AgentLink.app", "Contents", "Resources", "bin", "agentlink"));
  });
});
