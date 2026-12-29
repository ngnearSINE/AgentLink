import { forwardRef, type Ref } from "react";
import type { ViewProps } from "react-native";

export interface AgentLinkTerminalInputViewHandle {
  focusInput: () => Promise<void>;
  showKeyboard: () => Promise<void>;
  blurInput: () => Promise<void>;
}

export interface AgentLinkTerminalInputKeyEvent {
  key: string;
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  meta: boolean;
}

export interface AgentLinkTerminalInputViewProps extends ViewProps {
  onTerminalInput?: (data: string) => void;
  onTerminalKey?: (event: AgentLinkTerminalInputKeyEvent) => void;
  onFocusChange?: (focused: boolean) => void;
}

export const AgentLinkTerminalInputView = forwardRef<
  AgentLinkTerminalInputViewHandle,
  AgentLinkTerminalInputViewProps
>(function AgentLinkTerminalInputView(
  _props: AgentLinkTerminalInputViewProps,
  _ref: Ref<AgentLinkTerminalInputViewHandle>,
) {
  return null;
});
