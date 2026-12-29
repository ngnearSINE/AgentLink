import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { BrowserKeyboardPolicy } from "./features/browser-keyboard/index.js";
import type { HostTransportSpec } from "@agentlink/protocol/host-target";
import type { AgentLinkInternalLinkTarget } from "@agentlink/protocol/internal-link";
import type { BrowserProxyStatusSnapshot } from "./features/browser-proxy/index.js";
import type { DesktopWindowChromeMode } from "./window/chrome.js";

// This preload runs in Electron's sandbox and is tsc-compiled (not bundled), so it MUST
// NOT emit any runtime module load other than "electron" — a require() of a local or
// third-party module throws and aborts the preload before exposeInMainWorld runs, leaving
// window.agentLinkDesktop undefined (the 0.1.108 regression, #2103). Keep this literal in sync
// with AGENTLINK_BROWSER_PROFILE_PARTITION in features/browser-profile.ts; preload-sandbox.test.ts
// guards both the no-local-import rule and this drift. Type-only imports are fine (erased at emit).
const AGENTLINK_BROWSER_PROFILE_PARTITION = "persist:agentlink-browser";

type EventHandler = (payload: unknown) => void;

function readArgValue(prefix: string): string | undefined {
  return process.argv.find((argument) => argument.startsWith(prefix))?.slice(prefix.length);
}

function readWindowChromeMode(): DesktopWindowChromeMode {
  const prefix = "--agentlink-window-chrome-mode=";
  const value = process.argv.find((argument) => argument.startsWith(prefix))?.slice(prefix.length);
  if (value === "native-mac" || value === "custom-windows" || value === "custom-linux") {
    return value;
  }
  // COMPAT(windowChromeMode): added in v0.5.3; remove after 2026-11-25.
  if (process.platform === "darwin") return "native-mac";
  return process.platform === "linux" ? "custom-linux" : "custom-windows";
}

interface AttachedBrowserRegistration {
  partition: string;
  browserId: string;
  serverId: string;
  workspaceId: string;
  webContentsId: number;
}

contextBridge.exposeInMainWorld("agentLinkDesktop", {
  platform: process.platform,
  deviceName: readArgValue("--agentlink-device-name="),
  osVersion: readArgValue("--agentlink-os-version="),
  windowChromeMode: readWindowChromeMode(),
  browserHostLabel: readArgValue("--agentlink-browser-host-label="),
  browserHostInstanceId: readArgValue("--agentlink-browser-host-instance-id="),
  invoke: (command: string, args?: Record<string, unknown>) =>
    ipcRenderer.invoke("agentlink:invoke", command, args),
  getPendingOpenProject: () =>
    ipcRenderer.invoke("agentlink:get-pending-open-project") as Promise<string | null>,
  agentNavigation: {
    ready: () =>
      ipcRenderer.invoke(
        "agentlink:agent-navigation:ready",
      ) as Promise<AgentLinkInternalLinkTarget | null>,
  },
  events: {
    on: (event: string, handler: EventHandler): Promise<() => void> => {
      const listener = (_ipcEvent: Electron.IpcRendererEvent, payload: unknown) => {
        handler(payload);
      };
      ipcRenderer.on(`agentlink:event:${event}`, listener);
      return Promise.resolve(() => {
        ipcRenderer.removeListener(`agentlink:event:${event}`, listener);
      });
    },
  },
  window: {
    openNew: (options?: { pendingOpenProjectPath?: string | null }) =>
      ipcRenderer.invoke("agentlink:window:openNew", options),
    getCurrentWindow: () => ({
      minimize: () => ipcRenderer.invoke("agentlink:window:minimize"),
      close: () => ipcRenderer.invoke("agentlink:window:close"),
      toggleMaximize: () => ipcRenderer.invoke("agentlink:window:toggleMaximize"),
      isMaximized: () => ipcRenderer.invoke("agentlink:window:isMaximized"),
      setFullscreen: (fullscreen: boolean) =>
        ipcRenderer.invoke("agentlink:window:setFullscreen", fullscreen),
      isFullscreen: () => ipcRenderer.invoke("agentlink:window:isFullscreen"),
      updateChrome: (update: { backgroundColor?: string; trafficLightOffsetY?: number }) =>
        ipcRenderer.invoke("agentlink:window:updateChrome", update),
      onResized: (handler: EventHandler): (() => void) => {
        const listener = (_ipcEvent: Electron.IpcRendererEvent, payload: unknown) => {
          handler(payload);
        };
        ipcRenderer.on("agentlink:window:resized", listener);
        return () => {
          ipcRenderer.removeListener("agentlink:window:resized", listener);
        };
      },
      setBadgeCount: (count?: number) =>
        ipcRenderer.invoke("agentlink:window:setBadgeCount", count),
    }),
  },
  dialog: {
    ask: (message: string, options?: Record<string, unknown>) =>
      ipcRenderer.invoke("agentlink:dialog:ask", message, options),
    askWithCheckbox: (message: string, options: Record<string, unknown>) =>
      ipcRenderer.invoke("agentlink:dialog:askWithCheckbox", message, options),
    open: (options?: Record<string, unknown>) =>
      ipcRenderer.invoke("agentlink:dialog:open", options),
  },
  notification: {
    isSupported: () => ipcRenderer.invoke("agentlink:notification:isSupported"),
    sendNotification: (payload: { title: string; body?: string; data?: Record<string, unknown> }) =>
      ipcRenderer.invoke("agentlink:notification:send", payload),
  },
  opener: {
    openUrl: (url: string) => ipcRenderer.invoke("agentlink:opener:openUrl", url),
    listAllowedProtocols: () =>
      ipcRenderer.invoke("agentlink:opener:listAllowedProtocols") as Promise<string[]>,
    resetAllowedProtocols: () =>
      ipcRenderer.invoke("agentlink:opener:resetAllowedProtocols") as Promise<void>,
  },
  editor: {
    listTargets: (input?: { workspacePath?: string }) =>
      ipcRenderer.invoke("agentlink:editor:listTargets", input),
    openTarget: (input: {
      editorId: string;
      workspacePath: string;
      filePath?: string;
      line?: number;
      column?: number;
    }) => ipcRenderer.invoke("agentlink:editor:openTarget", input),
    openDefaultApp: (input: { path: string }) =>
      ipcRenderer.invoke("agentlink:editor:openDefaultApp", input),
  },
  webUtils: {
    getPathForFile: (file: File) => webUtils.getPathForFile(file),
  },
  menu: {
    showContextMenu: (input?: Record<string, unknown>) =>
      ipcRenderer.invoke("agentlink:menu:showContextMenu", input),
    setCapturingShortcut: (capturing: boolean) =>
      ipcRenderer.invoke("agentlink:menu:set-capturing-shortcut", capturing),
    reportEditCommand: (requestId: string, handled: boolean) =>
      ipcRenderer.invoke("agentlink:menu:edit-command-handled", { requestId, handled }),
  },
  browser: {
    setShortcutPolicy: (input: BrowserKeyboardPolicy) =>
      ipcRenderer.invoke("agentlink:browser:set-shortcut-policy", input),
    profilePartition: AGENTLINK_BROWSER_PROFILE_PARTITION,
    listProfiles: () => ipcRenderer.invoke("agentlink:browser:list-profiles"),
    createProfile: (input: unknown) =>
      ipcRenderer.invoke("agentlink:browser:create-profile", input),
    renameProfile: (input: unknown) =>
      ipcRenderer.invoke("agentlink:browser:rename-profile", input),
    removeProfile: (input: unknown) =>
      ipcRenderer.invoke("agentlink:browser:remove-profile", input),
    registerAttachedBrowser: (input: AttachedBrowserRegistration) =>
      ipcRenderer.invoke("agentlink:browser:register-attached", input),
    unregisterWorkspaceBrowser: (browserId: string) =>
      ipcRenderer.invoke("agentlink:browser:unregister-workspace-browser", browserId),
    setWorkspaceActiveBrowser: (input: {
      serverId: string;
      workspaceId: string;
      browserId: string | null;
    }) => ipcRenderer.invoke("agentlink:browser:set-workspace-active-browser", input),
    focus: (browserId: string) => ipcRenderer.invoke("agentlink:browser:focus", browserId),
    openDevTools: (browserId: string) =>
      ipcRenderer.invoke("agentlink:browser:open-devtools", browserId),
    clearProfile: (input?: {
      slug?: string;
      legacyBrowserIds?: string[];
      hostServerIds?: string[];
    }) => ipcRenderer.invoke("agentlink:browser:clear-profile", input),
    ensureHostProxy: (input: {
      serverId: string;
      target: HostTransportSpec;
      profileSlug?: string;
      forceReconnect?: boolean;
    }) =>
      ipcRenderer.invoke(
        "agentlink:browser-proxy:ensure-host",
        input,
      ) as Promise<BrowserProxyStatusSnapshot>,
    updateHostProxyTarget: (input: { serverId: string; target: HostTransportSpec }) =>
      ipcRenderer.invoke("agentlink:browser-proxy:update-target", input),
    getHostProxyStatus: (serverId: string) =>
      ipcRenderer.invoke(
        "agentlink:browser-proxy:get-status",
        serverId,
      ) as Promise<BrowserProxyStatusSnapshot | null>,
    releaseHostProxy: (serverId: string) =>
      ipcRenderer.invoke("agentlink:browser-proxy:release-host", serverId),
    deliverProxyTicket: (input: { requestId: string; ticket?: string; error?: string }) =>
      ipcRenderer.invoke("agentlink:browser-proxy:deliver-ticket", input),
    executeAutomationCommand: (
      request: Record<string, unknown>,
      context: { serverId: string; uploadRoot: string | null },
    ) => ipcRenderer.invoke("agentlink:browser:execute-automation-command", request, context),
    acknowledgeFocusGuard: (input: { token: string; composing: boolean }) =>
      ipcRenderer.send("agentlink:browser:focus-guard-ready", input),
    captureElement: (
      browserId: string,
      rect: { x: number; y: number; width: number; height: number },
    ) => ipcRenderer.invoke("agentlink:browser:capture-element", browserId, rect),
    copyElement: (payload: { text?: string; imageDataUrl?: string }) =>
      ipcRenderer.invoke("agentlink:browser:copy-element", payload),
  },
});
