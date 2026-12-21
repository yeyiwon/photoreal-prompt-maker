// 이미지 한 장을 이 Mac의 Apple 모델로 본다. 전체를 한 번, 여섯 칸으로 나눠 한 번씩 보고 무엇이 보이는지 JSON으로 낸다. 네트워크를 쓰지 않는다.
// 입력(stdin): {"image": base64}  또는 {"image": base64, "boxes": [[x,y,w,h]]}이면 그 자리만 본다.
import CoreImage
import Foundation
import FoundationModels
import Vision

struct Order: Decodable { var image: Data; var boxes: [[Double]]? }
@Generable struct Part: Codable {
  @Guide(description: "Everyday name of one visible thing or building part, at most 4 words") var thing: String
  @Guide(description: "Its visible colour, 1 or 2 words") var colour: String
  @Guide(description: "What its surface looks like, for example its pattern, lines or finish, at most 6 words") var surface: String
}
@Generable struct Area: Codable {
  @Guide(description: "The things and building parts that are clearly visible, largest first, each kind only once", .maximumCount(5)) var parts: [Part]
  @Guide(description: "The largest plain area with nothing on it, at most 6 words, or none") var bare: String
}
@Generable struct Whole: Codable {
  @Guide(description: "What kind of place or building this is, at most 5 words") var place: String
  @Guide(description: "What in the picture shows that, at most 15 words") var evidence: String
  @Guide(description: "From where the picture is seen: camera height, direction and what is cut by the frame, at most 25 words") var camera: String
  @Guide(description: "How the space is laid out from front to back and left to right, at most 50 words") var layout: String
  @Guide(description: "Where the light seems to come from and which lamps or windows are visible, at most 25 words") var light: String
  @Guide(description: "What is unfinished or looks like a computer model rather than a photograph, at most 25 words") var unfinished: String
}
@Generable enum Place: String, Codable {
  case inside = "inside a room with the camera standing in it", open = "a room or floor seen from above because its roof or ceiling has been left out", outside = "a whole building or structure seen from outside, with its roof or cover on"
}
@Generable struct View: Codable {
  @Guide(description: "One sentence: is there a roof, ceiling or cover over the space, and where is the camera?") var look: String
  var view: Place
  @Guide(description: "Is there water such as a pool, pond or waterfall?") var water: Bool
}
struct Words: Encodable { var text: String; var box: [Double] }
func finish(_ body: some Encodable) -> Never { FileHandle.standardOutput.write(try! JSONEncoder().encode(body)); exit(0) }
let model = SystemLanguageModel(guardrails: .permissiveContentTransformations)
func ask<T: Generable & Sendable>(_ type: T.Type, _ question: String, _ image: CGImage) async -> T? {
  let session = LanguageModelSession(model: model, instructions: "You look at pictures carefully and report only what is visible. You never guess.")
  return try? await session.respond(generating: type, options: GenerationOptions(samplingMode: .greedy)) { question; Attachment<ImageAttachmentContent>(image) }.content
}
struct Seen: Encodable { var whole: Whole?; var areas: [Area?]; var again: [Area?]?; var views: [View?]?; var texts: [Words]; var seconds: Double }

@main struct Main {
  static func main() async {
    if case .unavailable(let reason) = model.availability { finish(["error": "unavailable", "detail": "\(reason)"]) }
    if CommandLine.arguments.contains("--check") { finish(["ok": true]) }
    guard let order = try? JSONDecoder().decode(Order.self, from: FileHandle.standardInput.readDataToEndOfFile()), var picture = CIImage(data: order.image, options: [.applyOrientationProperty: true]), picture.extent.width > 0 else { finish(["error": "unreadable"]) }
    let start = Date(); let k = min(1, 2000 / max(picture.extent.width, picture.extent.height)); picture = picture.transformed(by: .init(scaleX: k, y: k))
    guard let image = CIContext().createCGImage(picture, from: picture.extent) else { finish(["error": "unreadable"]) }
    let W = Double(image.width), H = Double(image.height), full = CGRect(x: 0, y: 0, width: W, height: H)
    var boxes: [[Double]] = order.boxes ?? []
    if order.boxes == nil { for row in 0..<2 { for col in 0..<3 { boxes.append([Double(col) / 3, Double(row) / 2, 1.0 / 3, 0.5]) } } }
    var tiles: [CGImage] = []
    for b in boxes where b.count == 4 {
      let part = CGRect(x: b[0] * W, y: b[1] * H, width: b[2] * W, height: b[3] * H)
      if let tile = image.cropping(to: part.intersection(full).integral) { tiles.append(tile) }
    }
    guard tiles.count == boxes.count else { finish(["error": "bad-input"]) }
    // 같은 칸을 좌우로 뒤집어 한 번 더 본다. 두 번 모두 같은 것을 말하면 잘못 봤을 가능성이 작다
    if order.boxes == nil { let context = CIContext(); for tile in tiles { let t = CIImage(cgImage: tile).oriented(.upMirrored); if let flipped = context.createCGImage(t, from: t.extent) { tiles.append(flipped) } } }
    guard tiles.count == boxes.count || tiles.count == boxes.count * 2 else { finish(["error": "bad-input"]) }
    async let whole = order.boxes == nil ? ask(Whole.self, "Describe this architectural picture.", image) : nil
    let mirror = CIContext().createCGImage(picture.oriented(.upMirrored), from: picture.extent) ?? image
    async let first = order.boxes == nil ? ask(View.self, "Describe the viewpoint of this architectural picture.", image) : nil
    async let second = order.boxes == nil ? ask(View.self, "Describe the viewpoint of this architectural picture.", mirror) : nil
    let areas = await withTaskGroup(of: (Int, Area?).self) { group in
      var out = [Area?](repeating: nil, count: tiles.count); var next = 0
      while next < min(3, tiles.count) { let i = next; group.addTask { (i, await ask(Area.self, "This is one part of an architectural picture. What is visible in it?", tiles[i])) }; next += 1 }
      for await (i, area) in group { out[i] = area; if next < tiles.count { let j = next; group.addTask { (j, await ask(Area.self, "This is one part of an architectural picture. What is visible in it?", tiles[j])) }; next += 1 } }
      return out
    }
    let request = VNRecognizeTextRequest(); request.recognitionLevel = .accurate; request.recognitionLanguages = ["ko-KR", "en-US"]; try? VNImageRequestHandler(cgImage: image).perform([request])
    let texts = (request.results ?? []).compactMap { r in r.topCandidates(1).first.flatMap { $0.confidence >= 0.5 ? Words(text: $0.string, box: [r.boundingBox.minX, 1 - r.boundingBox.maxY, r.boundingBox.width, r.boundingBox.height]) : nil } }
    finish(Seen(whole: await whole, areas: Array(areas.prefix(boxes.count)), again: order.boxes == nil ? Array(areas.dropFirst(boxes.count)) : nil, views: order.boxes == nil ? [await first, await second] : nil, texts: texts, seconds: Date().timeIntervalSince(start)))
  }
}
