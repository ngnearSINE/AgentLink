Pod::Spec.new do |s|
  s.name           = 'AgentLinkScroll'
  s.version        = '0.1.0'
  s.summary        = 'Scroll view corrections for AgentLink'
  s.description    = 'Scroll view corrections for AgentLink'
  s.license        = 'Apache-2.0'
  s.author         = 'AgentLink'
  s.homepage       = 'https://agentlink.ngnear.dev'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :path => '.' }
  s.static_framework = true

  s.source_files = "**/*.{h,mm}"

  install_modules_dependencies(s)
end
