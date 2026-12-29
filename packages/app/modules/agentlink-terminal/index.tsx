import { requireNativeView } from "expo";
import { useCallback, useMemo } from "react";
import type { StyleProp, ViewStyle } from "react-native";

import type {
  AgentLinkTerminalCellMetrics,
  AgentLinkTerminalFrame,
  AgentLinkTerminalTheme,
} from "./contract";
import { encodeTerminalCustomGlyphs, type AgentLinkTerminalCustomGlyph } from "./custom-glyphs";
import { encodeTerminalFrame, type NativeAgentLinkTerminalFrame } from "./frame-encoding";

export * from "./contract";

export interface AgentLinkTerminalViewProps {
  frame: AgentLinkTerminalFrame;
  theme: AgentLinkTerminalTheme;
  fontFamily: string;
  /** Font size in points after the system font scale is applied. */
  fontSize: number;
  onCellMetrics?: (metrics: AgentLinkTerminalCellMetrics) => void;
  style?: StyleProp<ViewStyle>;
}

interface NativeAgentLinkTerminalViewProps extends Omit<
  AgentLinkTerminalViewProps,
  "frame" | "onCellMetrics"
> {
  frame: NativeAgentLinkTerminalFrame;
  customGlyphs: AgentLinkTerminalCustomGlyph[];
  onCellMetrics?: (event: { nativeEvent: AgentLinkTerminalCellMetrics }) => void;
}

const NativeAgentLinkTerminalView =
  requireNativeView<NativeAgentLinkTerminalViewProps>("AgentLinkTerminal");
const CUSTOM_GLYPHS = encodeTerminalCustomGlyphs();

export function AgentLinkTerminalView({
  frame,
  onCellMetrics,
  ...props
}: AgentLinkTerminalViewProps) {
  const nativeFrame = useMemo(() => encodeTerminalFrame(frame), [frame]);
  const handleCellMetrics = useCallback(
    (event: { nativeEvent: AgentLinkTerminalCellMetrics }) => onCellMetrics?.(event.nativeEvent),
    [onCellMetrics],
  );
  return (
    <NativeAgentLinkTerminalView
      {...props}
      frame={nativeFrame}
      customGlyphs={CUSTOM_GLYPHS}
      onCellMetrics={handleCellMetrics}
    />
  );
}
