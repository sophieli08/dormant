Pod::Spec.new do |s|
  s.name           = 'DormantVideo'
  s.version        = '1.0.0'
  s.summary        = 'Makes timelapse videos for Dormant'
  s.description    = 'Turns timelapse photos into an H.264 MP4 with AVAssetWriter'
  s.author         = 'Dormant'
  s.homepage       = 'https://trydormant.vercel.app'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,swift}'
end
