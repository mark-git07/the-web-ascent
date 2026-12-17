import Foundation
import CoreGraphics
import ImageIO

guard CommandLine.arguments.count == 3 else { fatalError("Usage: assemble.swift sheet.png output-directory") }
let sourceURL = URL(fileURLWithPath: CommandLine.arguments[1])
let outputURL = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true)
guard let source = CGImageSourceCreateWithURL(sourceURL as CFURL, nil),
      let sheet = CGImageSourceCreateImageAtIndex(source, 0, nil) else { fatalError("Cannot read sprite sheet") }
let width = sheet.width / 3
let height = sheet.height / 2
var frames: [CGImage] = []
for index in 0..<6 {
    let rect = CGRect(x: (index % 3) * width, y: (index / 3) * height, width: width, height: height)
    guard let frame = sheet.cropping(to: rect) else { fatalError("Cannot crop frame \(index)") }
    frames.append(frame)
    let url = outputURL.appendingPathComponent("frame-\(index + 1).png")
    guard let destination = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil) else { fatalError("Cannot create PNG") }
    CGImageDestinationAddImage(destination, frame, nil)
    guard CGImageDestinationFinalize(destination) else { fatalError("Cannot save PNG") }
}
let gifURL = outputURL.appendingPathComponent("full-body-character.gif")
guard let gif = CGImageDestinationCreateWithURL(gifURL as CFURL, "com.compuserve.gif" as CFString, frames.count, nil) else { fatalError("Cannot create GIF") }
CGImageDestinationSetProperties(gif, [kCGImagePropertyGIFDictionary: [kCGImagePropertyGIFLoopCount: 0]] as CFDictionary)
for frame in frames {
    CGImageDestinationAddImage(gif, frame, [kCGImagePropertyGIFDictionary: [kCGImagePropertyGIFDelayTime: 0.18]] as CFDictionary)
}
guard CGImageDestinationFinalize(gif) else { fatalError("Cannot save GIF") }
guard let check = CGImageSourceCreateWithURL(gifURL as CFURL, nil) else { fatalError("Cannot reopen GIF") }
let count = CGImageSourceGetCount(check)
guard count == 6 else { fatalError("Wrong animation frame count: \(count)") }
for index in 0..<count {
    guard let frame = CGImageSourceCreateImageAtIndex(check, index, nil), frame.width == width, frame.height == height else { fatalError("Invalid frame \(index)") }
}
print("Verified GIF: \(count) frames, \(width)×\(height), infinite loop, 1.08 seconds")
print(gifURL.path)
