// Timelapse photos → an MP4, with the phone's hardware H.264 encoder. Each photo is one video frame
// (fps a second), drawn to fill width × height. A photo that can't be read repeats the one before.
import AVFoundation
import ExpoModulesCore
import UIKit

public class DormantVideoModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DormantVideo")
    Events("onProgress")

    AsyncFunction("makeVideo") { (frames: [String], fps: Int, width: Int, height: Int, bitrate: Int, output: String, promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async {
        do {
          try self.encode(frames: frames, fps: fps, width: width, height: height, bitrate: bitrate, output: output)
          promise.resolve(output)
        } catch {
          promise.reject("ERR_DORMANT_VIDEO", error.localizedDescription)
        }
      }
    }
  }

  private func url(_ path: String) -> URL {
    if path.hasPrefix("file://"), let url = URL(string: path) { return url }
    return URL(fileURLWithPath: path)
  }

  private func failure(_ message: String) -> NSError {
    NSError(domain: "DormantVideo", code: 1, userInfo: [NSLocalizedDescriptionKey: message])
  }

  private func encode(frames: [String], fps: Int, width: Int, height: Int, bitrate: Int, output: String) throws {
    if frames.isEmpty { throw failure("This session has no timelapse.") }
    let out = url(output)
    try? FileManager.default.removeItem(at: out)
    let writer = try AVAssetWriter(outputURL: out, fileType: .mp4)
    writer.shouldOptimizeForNetworkUse = true // the index first, so it starts playing while it downloads
    let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: width,
      AVVideoHeightKey: height,
      AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: bitrate,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoMaxKeyFrameIntervalKey: fps,
      ],
    ])
    input.expectsMediaDataInRealTime = false
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB,
      kCVPixelBufferWidthKey as String: width,
      kCVPixelBufferHeightKey as String: height,
    ])
    guard writer.canAdd(input) else { throw failure("Couldn’t make the video.") }
    writer.add(input)
    guard writer.startWriting() else { throw writer.error ?? failure("Couldn’t make the video.") }
    writer.startSession(atSourceTime: .zero)

    let space = CGColorSpaceCreateDeviceRGB()
    var previous: CGImage?
    var lastSent = -1
    for (index, frame) in frames.enumerated() {
      try autoreleasepool {
        while !input.isReadyForMoreMediaData {
          if writer.status == .failed { throw writer.error ?? failure("Couldn’t make the video.") }
          Thread.sleep(forTimeInterval: 0.002)
        }
        guard let pool = adaptor.pixelBufferPool else { throw writer.error ?? failure("Couldn’t make the video.") }
        var made: CVPixelBuffer?
        CVPixelBufferPoolCreatePixelBuffer(nil, pool, &made)
        guard let buffer = made else { throw failure("Couldn’t make the video: out of memory.") }
        CVPixelBufferLockBaseAddress(buffer, [])
        defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
        guard let context = CGContext(
          data: CVPixelBufferGetBaseAddress(buffer), width: width, height: height, bitsPerComponent: 8,
          bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: space,
          bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue
        ) else { throw failure("Couldn’t make the video.") }
        context.setFillColor(UIColor.black.cgColor)
        context.fill(CGRect(x: 0, y: 0, width: width, height: height))
        let image = UIImage(contentsOfFile: url(frame).path)?.cgImage ?? previous
        if let image {
          context.interpolationQuality = .high
          context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
          previous = image
        }
        if !adaptor.append(buffer, withPresentationTime: CMTime(value: CMTimeValue(index), timescale: CMTimeScale(fps))) {
          throw writer.error ?? failure("Couldn’t make the video.")
        }
      }
      let percent = (index + 1) * 100 / frames.count
      if percent != lastSent {
        lastSent = percent
        sendEvent("onProgress", ["fraction": Double(index + 1) / Double(frames.count)])
      }
    }

    input.markAsFinished()
    let done = DispatchSemaphore(value: 0)
    writer.finishWriting { done.signal() }
    done.wait()
    if writer.status != .completed { throw writer.error ?? failure("Couldn’t make the video.") }
  }
}
