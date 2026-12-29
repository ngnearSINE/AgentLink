package dev.ngnear.agentlink.terminal

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AgentLinkTerminalModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AgentLinkTerminal")

    View(AgentLinkTerminalView::class) {
      Events("onCellMetrics")

      Prop("frame") { view: AgentLinkTerminalView, frame: TerminalFrameRecord -> view.setFrame(frame) }
      Prop("theme") { view: AgentLinkTerminalView, theme: TerminalThemeRecord -> view.setTheme(theme) }
      Prop("fontFamily") { view: AgentLinkTerminalView, family: String -> view.setFontFamily(family) }
      Prop("fontSize") { view: AgentLinkTerminalView, size: Double -> view.setFontSize(size) }
      Prop("customGlyphs") { view: AgentLinkTerminalView, glyphs: List<TerminalCustomGlyphRecord> ->
        view.setCustomGlyphs(glyphs)
      }

      OnViewDidUpdateProps { view: AgentLinkTerminalView -> view.commit() }
    }

    View(AgentLinkTerminalInputView::class) {
      Events("onTerminalInput", "onTerminalKey", "onFocusChange")

      AsyncFunction("focusInput") { view: AgentLinkTerminalInputView -> view.focusInput() }
      AsyncFunction("showKeyboard") { view: AgentLinkTerminalInputView -> view.showKeyboard() }
      AsyncFunction("blurInput") { view: AgentLinkTerminalInputView -> view.blurInput() }
    }
  }
}
