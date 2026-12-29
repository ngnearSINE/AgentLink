import type { ActionContext } from "@/actions";
import { GIT_COMMANDS } from "@/git/commands";

interface CoreActionDefinition {
  id: string;
  title: string;
  context?: ActionContext;
}

/**
 * Every action AgentLink itself registers. A shortcut, a Command Center row or a
 * button dispatches one of these ids; a mounted surface attaches the handler,
 * and the app shell supplies the `run` for the ones no surface owns.
 */
export const CORE_ACTIONS: readonly CoreActionDefinition[] = [
  // App shell
  { id: "agentlink.project.open", title: "Open project" },
  { id: "agentlink.workspace.new", title: "New workspace" },
  { id: "agentlink.command-center.toggle", title: "Toggle command center" },
  { id: "agentlink.command-center.files", title: "Search files" },
  { id: "agentlink.command-center.archived", title: "Show archived" },
  { id: "agentlink.shortcuts-dialog.toggle", title: "Show keyboard shortcuts" },
  { id: "agentlink.settings.toggle", title: "Toggle settings" },
  { id: "agentlink.theme.cycle", title: "Cycle theme" },
  { id: "agentlink.sidebar.toggle.left", title: "Toggle left sidebar" },
  { id: "agentlink.sidebar.toggle.right", title: "Toggle right sidebar", context: "workspace" },
  { id: "agentlink.sidebar.toggle.both", title: "Toggle both sidebars" },
  { id: "agentlink.workspace.navigate.index", title: "Jump to workspace" },
  { id: "agentlink.workspace.previous", title: "Previous workspace" },
  { id: "agentlink.workspace.next", title: "Next workspace" },
  { id: "agentlink.workspace.switcher.next", title: "Switch to recent workspace" },
  { id: "agentlink.workspace.switcher.previous", title: "Switch to recent workspace (reverse)" },
  { id: "agentlink.workspace.project.pick", title: "Switch project" },

  // Workspace
  { id: "agentlink.workspace.archive", title: "Archive workspace", context: "workspace" },
  { id: "agentlink.workspace.archive.undo", title: "Undo archive workspace" },
  { id: "agentlink.workspace.pin", title: "Pin chat", context: "workspace" },
  { id: "agentlink.workspace.rename", title: "Rename workspace", context: "workspace" },
  { id: "agentlink.workspace.setup.show", title: "Show setup", context: "workspace" },
  { id: "agentlink.workspace.focus.toggle", title: "Toggle focus mode", context: "workspace" },

  // Git, on the workspace's checkout
  ...GIT_COMMANDS.map(({ id, title }) => ({ id, title, context: "workspace" as const })),

  // Tabs
  { id: "agentlink.workspace.tab.menu.open", title: "New tab", context: "workspace" },
  { id: "agentlink.workspace.tab.target.agent", title: "New agent", context: "workspace" },
  { id: "agentlink.workspace.tab.target.browser", title: "New browser", context: "workspace" },
  { id: "agentlink.workspace.tab.target.changes", title: "Changes", context: "workspace" },
  { id: "agentlink.workspace.tab.target.files", title: "Files", context: "workspace" },
  { id: "agentlink.workspace.terminal.new", title: "New terminal", context: "workspace" },
  { id: "agentlink.workspace.tab.close-current", title: "Close current tab", context: "workspace" },
  { id: "agentlink.workspace.tab.reopen-closed", title: "Reopen closed tab", context: "workspace" },
  { id: "agentlink.workspace.tab.navigate.index", title: "Jump to tab", context: "workspace" },
  { id: "agentlink.workspace.tab.previous", title: "Previous tab", context: "workspace" },
  { id: "agentlink.workspace.tab.next", title: "Next tab", context: "workspace" },
  { id: "agentlink.workspace.tab.open.changes", title: "Open changes", context: "workspace" },
  { id: "agentlink.workspace.tab.open.files", title: "Open files", context: "workspace" },
  {
    id: "agentlink.workspace.tab.open.pull-request",
    title: "Open pull request",
    context: "workspace",
  },
  {
    id: "agentlink.workspace.tab.open.pull-request.side-pane",
    title: "Open pull request in side pane",
    context: "workspace",
  },
  {
    id: "agentlink.workspace.tab.open.pull-request.focused-pane",
    title: "Open pull request in focused pane",
    context: "workspace",
  },
  { id: "agentlink.workspace.tab.rename-current", title: "Rename tab", context: "workspace" },
  { id: "agentlink.workspace.tab.reload-current", title: "Reload agent", context: "workspace" },
  {
    id: "agentlink.workspace.tab.copy-resume-command",
    title: "Copy resume command",
    context: "workspace",
  },
  { id: "agentlink.workspace.tab.copy-id", title: "Copy id", context: "workspace" },
  { id: "agentlink.workspace.tab.copy-file-path", title: "Copy file path", context: "workspace" },
  { id: "agentlink.workspace.tab.reveal-in-files", title: "Reveal in files", context: "workspace" },
  {
    id: "agentlink.workspace.tab.close-left",
    title: "Close tabs to the left",
    context: "workspace",
  },
  {
    id: "agentlink.workspace.tab.close-right",
    title: "Close tabs to the right",
    context: "workspace",
  },
  { id: "agentlink.workspace.tab.close-others", title: "Close other tabs", context: "workspace" },

  // Panes
  { id: "agentlink.workspace.pane.split.right", title: "Split pane right", context: "workspace" },
  { id: "agentlink.workspace.pane.split.down", title: "Split pane down", context: "workspace" },
  { id: "agentlink.workspace.pane.focus.left", title: "Focus pane left", context: "workspace" },
  { id: "agentlink.workspace.pane.focus.right", title: "Focus pane right", context: "workspace" },
  { id: "agentlink.workspace.pane.focus.up", title: "Focus pane up", context: "workspace" },
  { id: "agentlink.workspace.pane.focus.down", title: "Focus pane down", context: "workspace" },
  { id: "agentlink.workspace.pane.move-tab.left", title: "Move tab left", context: "workspace" },
  { id: "agentlink.workspace.pane.move-tab.right", title: "Move tab right", context: "workspace" },
  { id: "agentlink.workspace.pane.move-tab.up", title: "Move tab up", context: "workspace" },
  { id: "agentlink.workspace.pane.move-tab.down", title: "Move tab down", context: "workspace" },
  {
    id: "agentlink.workspace.pane.maximize.toggle",
    title: "Toggle maximize pane",
    context: "workspace",
  },
  { id: "agentlink.workspace.pane.close", title: "Close pane", context: "workspace" },

  // Composer
  { id: "agentlink.agent.interrupt", title: "Interrupt agent", context: "agent" },
  { id: "agentlink.message-input.focus", title: "Focus message input", context: "agent" },
  { id: "agentlink.message-input.model-toggle", title: "Toggle model picker", context: "agent" },
  { id: "agentlink.message-input.effort-cycle", title: "Cycle effort", context: "agent" },
  { id: "agentlink.message-input.mode-cycle", title: "Cycle agent mode", context: "agent" },
  { id: "agentlink.message-input.voice-toggle", title: "Toggle voice mode", context: "agent" },
  { id: "agentlink.message-input.voice-mute-toggle", title: "Mute voice mode", context: "agent" },
  {
    id: "agentlink.message-input.dictation-toggle",
    title: "Start/stop dictation",
    context: "agent",
  },
  { id: "agentlink.message-input.dictation-confirm", title: "Confirm dictation", context: "agent" },
];
