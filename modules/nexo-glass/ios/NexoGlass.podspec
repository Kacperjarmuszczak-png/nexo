Pod::Spec.new do |s|
  s.name           = 'NexoGlass'
  s.version        = '1.0.0'
  s.summary        = 'Nexo: pływające przyciski w Liquid Glass (SwiftUI, iOS 26+)'
  s.description    = 'Natywne GlassEffectContainer / .buttonStyle(.glass) z zapasem dla iOS < 26 i „Ogranicz przezroczystość”.'
  s.author         = 'Nexo'
  s.homepage       = 'https://nexo-1sr.pages.dev'
  s.license        = { :type => 'Proprietary' }
  # Jak ExpoModulesCore w Expo SDK 58 – aplikacja nie ma wyższego deployment targetu, więc kod iOS 26 jest pod #available.
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '6.0'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
