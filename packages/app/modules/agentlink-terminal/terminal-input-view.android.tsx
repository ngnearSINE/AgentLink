import { requireNativeView } from "expo";
import { forwardRef, useCallback, type Ref } from "react";
import type { ViewProps } from "react-native";
import type {
  AgentLinkTerminalInputKeyEvent,
  AgentLinkTerminalInputViewHandle,
  AgentLinkTerminalInputViewProps,
} from "./terminal-input-view";

export type {
  AgentLinkTerminalInputKeyEvent,
  AgentLinkTerminalInputViewHandle,
  AgentLinkTerminalInputViewProps,
};

interface NativeAgentLinkTerminalInputViewProps extends ViewProps {
  ref?: Ref<AgentLinkTerminalInputViewHandle>;
  onTerminalInput?: (event: { nativeEvent: { data: string } }) => void;
  onTerminalKey?: (event: { nativeEvent: AgentLinkTerminalInputKeyEvent }) => void;
  onFocusChange?: (event: { nativeEvent: { focused: boolean } }) => void;
}

const NativeAgentLinkTerminalInputView = requireNativeView<NativeAgentLinkTerminalInputViewProps>(
  "AgentLinkTerminal",
  "AgentLinkTerminalInputView",
);

export const AgentLinkTerminalInputView = forwardRef<
  AgentLinkTerminalInputViewHandle,
  AgentLinkTerminalInputViewProps
>(function AgentLinkTerminalInputView(
  { onTerminalInput, onTerminalKey, onFocusChange, ...props },
  ref,
) {
  const handleTerminalInput = useCallback(
    (event: { nativeEvent: { data: string } }) => onTerminalInput?.(event.nativeEvent.data),
    [onTerminalInput],
  );
  const handleTerminalKey = useCallback(
    (event: { nativeEvent: AgentLinkTerminalInputKeyEvent }) => onTerminalKey?.(event.nativeEvent),
    [onTerminalKey],
  );
  const handleFocusChange = useCallback(
    (event: { nativeEvent: { focused: boolean } }) => onFocusChange?.(event.nativeEvent.focused),
    [onFocusChange],
  );

  return (
    <NativeAgentLinkTerminalInputView
      {...props}
      ref={ref}
      onTerminalInput={handleTerminalInput}
      onTerminalKey={handleTerminalKey}
      onFocusChange={handleFocusChange}
    />
  );
});
