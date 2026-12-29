Pod::Spec.new do |s|
  s.name = 'AgentLinkWindowLayout'
  s.version = '0.1.0'
  s.summary = 'System window layout geometry for AgentLink'
  s.description = 'Publishes system bar and division geometry'
  s.license = 'Apache-2.0'
  s.author = 'AgentLink'
  s.homepage = 'https://agentlink.ngnear.dev'
  s.platforms = { :ios => '16.4' }
  s.swift_version = '5.4'
  s.source = { :path => '.' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
