// 이미지를 나눠서 이 Mac 안의 Apple 모델에 묻고, 자리마다 무엇이 보이는지 JSON으로 낸다. 네트워크를 쓰지 않고 아무것도 내려받지 않는다.
// 입력(stdin): {"image": base64}  8×4칸으로 나눠 좁게 한 번, 넓게 한 번 본다. 답은 칸 32개 × 2번이다.
import CoreImage
import Foundation
import FoundationModels

struct Order: Decodable { var image: Data }
@Generable struct Tile {
  @Guide(description: "a solid wall surface is visible") var wall: Bool
  @Guide(description: "a column or pillar is visible") var column: Bool
  @Guide(description: "the underside of a ceiling is visible") var ceiling: Bool
  @Guide(description: "a window, glass wall or door opening is visible") var glass: Bool
  @Guide(description: "furniture such as a sofa, chair, table, shelf or cabinet is visible") var furniture: Bool
  @Guide(description: "a plant or tree is visible") var plant: Bool
  @Guide(description: "a light fixture or lamp is visible") var light: Bool
  @Guide(description: "a large bare surface with nothing on it is visible") var empty: Bool
  @Guide(description: "book covers, printed text or logos are visible") var printed: Bool
  var keys: String { zip("WKCGFPLEB", [wall, column, ceiling, glass, furniture, plant, light, empty, printed]).filter { $0.1 }.map { String($0.0) }.joined() }
}
func finish(_ body: [String: Any]) -> Never { FileHandle.standardOutput.write(try! JSONSerialization.data(withJSONObject: body, options: [.sortedKeys])); exit(0) }
let model = SystemLanguageModel(guardrails: .permissiveContentTransformations)
func ask(_ image: CGImage) async -> String { // 답을 얻지 못하면 "!". 비어 있는 답과 구별한다
  let session = LanguageModelSession(model: model, instructions: "You look at pictures carefully and report only what is visible.")
  return (try? await session.respond(generating: Tile.self, options: GenerationOptions(samplingMode: .greedy)) { "This is a small part of an architectural picture. What is visible in it?"; Attachment<ImageAttachmentContent>(image) }.content.keys) ?? "!"
}
@main struct Main {
  static func main() async {
    if case .unavailable(let reason) = model.availability { finish(["error": "unavailable", "detail": "\(reason)"]) }
    if CommandLine.arguments.contains("--check") { finish(["ok": true]) }
    guard let order = try? JSONDecoder().decode(Order.self, from: FileHandle.standardInput.readDataToEndOfFile()) else { finish(["error": "bad-input"]) }
    let start = Date()
    guard var picture = CIImage(data: order.image, options: [.applyOrientationProperty: true]), picture.extent.width > 0 else { finish(["error": "unreadable"]) }
    let k = 1600 / picture.extent.width; picture = picture.transformed(by: .init(scaleX: k, y: k))
    guard let image = CIContext().createCGImage(picture, from: picture.extent) else { finish(["error": "unreadable"]) }
    let full = CGRect(x: 0, y: 0, width: image.width, height: image.height); let cw = full.width / 8, ch = full.height / 4; var tiles: [CGImage] = []
    for m in [0.0, 0.35] { for i in 0..<32 {
      let part = CGRect(x: (Double(i % 8) - m) * cw, y: (Double(i / 8) - m) * ch, width: cw * (1 + 2 * m), height: ch * (1 + 2 * m)).intersection(full).integral
      guard let tile = image.cropping(to: part) else { finish(["error": "unreadable"]) }; tiles.append(tile)
    } }
    let all = tiles
    let seen = await withTaskGroup(of: (Int, String).self) { group in
      var out = [String](repeating: "!", count: all.count); var next = 0
      while next < min(4, all.count) { let i = next; group.addTask { (i, await ask(all[i])) }; next += 1 }
      for await (i, keys) in group { out[i] = keys; if next < all.count { let j = next; group.addTask { (j, await ask(all[j])) }; next += 1 } }
      return out
    }
    var use = rusage(); getrusage(RUSAGE_SELF, &use)
    finish(["seen": seen, "seconds": Date().timeIntervalSince(start), "megabytes": Double(use.ru_maxrss) / 1_048_576])
  }
}
