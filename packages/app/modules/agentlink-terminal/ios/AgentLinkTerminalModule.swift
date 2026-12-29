import ExpoModulesCore

public class AgentLinkTerminalModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AgentLinkTerminal")

    View(AgentLinkTerminalView.self) {
      Events("onCellMetrics")

      Prop("frame") { (view: AgentLinkTerminalView, frame: TerminalFrameRecord) in view.setFrame(frame) }
      Prop("theme") { (view: AgentLinkTerminalView, theme: TerminalThemeRecord) in view.setTheme(theme) }
      Prop("fontFamily") { (view: AgentLinkTerminalView, family: String) in view.setFontFamily(family) }
      Prop("fontSize") { (view: AgentLinkTerminalView, size: Double) in view.setFontSize(size) }
      Prop("customGlyphs") { (view: AgentLinkTerminalView, glyphs: [TerminalCustomGlyphRecord]) in
        view.setCustomGlyphs(glyphs)
      }

      OnViewDidUpdateProps { (view: AgentLinkTerminalView) in view.commit() }
    }
  }
}
