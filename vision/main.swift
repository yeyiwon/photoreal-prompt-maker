// 표준 입력으로 받은 이미지 한 장을 이 Mac 안의 Apple 모델로 보고 관찰한 값을 JSON으로 낸다. 네트워크를 쓰지 않는다.
// 같은 질문을 원본과 좌우 반전본에 한 번씩 한다. 어느 답을 믿을지는 engine.js의 readSeen이 두 답을 비교해 정한다.
import CoreImage
import Foundation
import FoundationModels
import Vision

// 설명에 사물 이름을 예시로 넣지 않는다. 모델이 예시를 그대로 답으로 옮긴다.
@Generable struct Item: Codable {
  @Guide(description: "The everyday name of this one thing, with its visible shape or type if clear, at most 4 words. A single object or building part, never a room or an area") var thing: String
  @Guide(description: "Horizontal position", .anyOf(["left", "center", "right", "across the whole width"])) var side: String
  @Guide(description: "Depth", .anyOf(["front", "middle", "back"])) var depth: String
}
@Generable struct Items { @Guide(.count(5)) var items: [Item] }
@Generable struct Subject { @Guide(description: "Plain English noun phrase of 1 to 4 words naming the kind of place or object") var name: String }
@Generable struct Relation: Codable {
  @Guide(description: "The main repeated or grouped things, 1 to 3 words") var things: String
  @Guide(.anyOf(["arranged around", "facing", "in rows along", "in front of", "on both sides of", "on top of", "attached to", "standing alone"])) var relation: String
  @Guide(description: "The thing they relate to, 1 to 3 words") var anchor: String
}
@Generable struct Glazing { @Guide(description: "Where the largest window or glass wall is, or none if there is none", .anyOf(["none", "left", "center", "right"])) var side: String }
// 용도를 잘못 단정하지 않도록 근거가 되는 것을 따로 묻는다.
@Generable struct Shelves: Codable {
  @Guide(description: "What the shelves in this picture mostly hold, or no shelves", .anyOf(["no shelves", "books or magazines", "goods that are not books", "nothing, the shelves are empty", "cannot tell"])) var holds: String
  @Guide(description: "Whether some shelf compartments are visibly empty", .anyOf(["yes", "no", "cannot tell"])) var gaps: String
}
@Generable struct Seating { @Guide(description: "The seating in this picture, or no seating", .anyOf(["no seating", "chairs at tables", "sofas or armchairs", "both", "cannot tell"])) var kind: String }
@Generable struct Ceiling: Codable {
  @Guide(description: "How much of the underside of a ceiling this picture shows", .anyOf(["no ceiling", "a small part", "a large part"])) var visible: String
  @Guide(description: "The form of that ceiling", .anyOf(["no ceiling", "one flat plane", "planes at clearly different heights", "cannot tell"])) var shape: String
}
@Generable struct Kind { @Guide(.anyOf(["computer 3D model without realistic light", "realistic photograph", "line drawing", "poster, cover or logo artwork"])) var kind: String }
@Generable struct View { @Guide(.anyOf(["perspective view inside a room", "outside view of a building", "aerial view down into a model without a roof", "object seen from the front only", "object seen at an angle with a front and a side"])) var view: String }
@Generable struct Materials { @Guide(.maximumCount(3), .element(.anyOf(["wood", "fabric", "leather", "metal", "glass", "stone", "concrete", "brick", "paper", "plastic"]))) var materials: [String] }

struct Text: Encodable { var text: String; var height: Double }
struct Pass: Encodable { var items: [Item]; var relation: Relation; var materials: [String]; var glazing: String; var shelves: Shelves; var seating: String; var ceiling: Ceiling; var subject: String }
struct Seen: Encodable { var subject: String; var kind: String; var view: String; var original: Pass; var mirrored: Pass; var texts: [Text] }

func fail(_ code: String, _ detail: String = "") -> Never {
  let body = try! JSONEncoder().encode(["error": code, "detail": detail])
  FileHandle.standardOutput.write(body); exit(0)
}

let model = SystemLanguageModel(guardrails: .permissiveContentTransformations)
func ask<T: Generable & Sendable>(_ type: T.Type, _ question: String, _ image: CGImage) async throws -> T {
  let session = LanguageModelSession(model: model, instructions: "You look at pictures carefully and report only what is visible.")
  return try await session.respond(generating: type, options: GenerationOptions(samplingMode: .greedy)) { question; Attachment<ImageAttachmentContent>(image) }.content
}
func look(_ image: CGImage) async throws -> Pass {
  async let items = ask(Items.self, "List the five largest or most important things in this picture, largest first. Name each kind of thing only once, so all five are different.", image)
  async let relation = ask(Relation.self, "How are the main things in this picture arranged?", image)
  async let materials = ask(Materials.self, "Which materials do the surfaces in this picture seem to be?", image)
  async let glazing = ask(Glazing.self, "Is there a window or glass wall in this picture, and where?", image)
  async let shelves = ask(Shelves.self, "Are there shelves in this picture? If so, what is on them?", image)
  async let seating = ask(Seating.self, "Is there any seating in this picture?", image)
  async let ceiling = ask(Ceiling.self, "Can you see the underside of a ceiling in this picture?", image)
  async let subject = ask(Subject.self, "What place or object does this picture show?", image)
  return try await Pass(items: items.items, relation: relation, materials: materials.materials, glazing: glazing.side, shelves: shelves, seating: seating.kind, ceiling: ceiling, subject: subject.name)
}

@main struct Main {
  static func main() async {
    if case .unavailable(let reason) = model.availability { fail("unavailable", "\(reason)") }
    if CommandLine.arguments.contains("--check") { FileHandle.standardOutput.write(Data(#"{"ok":true}"#.utf8)); return }
    guard var picture = CIImage(data: FileHandle.standardInput.readDataToEndOfFile(), options: [.applyOrientationProperty: true]) else { fail("unreadable") }
    let k = min(1, 1600 / max(picture.extent.width, picture.extent.height))
    picture = picture.transformed(by: .init(scaleX: k, y: k))
    let flipped = picture.oriented(.upMirrored); let context = CIContext()
    guard let original = context.createCGImage(picture, from: picture.extent), let mirrored = context.createCGImage(flipped, from: flipped.extent) else { fail("unreadable") }
    do {
      async let kind = ask(Kind.self, "What kind of image is this?", original)
      async let view = ask(View.self, "Which view is this?", original)
      async let a = look(original)
      async let b = look(mirrored)
      let request = VNRecognizeTextRequest(); request.recognitionLevel = .accurate; request.recognitionLanguages = ["ko-KR", "en-US"]
      try VNImageRequestHandler(cgImage: original).perform([request])
      let texts = (request.results ?? []).compactMap { r in r.topCandidates(1).first.flatMap { $0.confidence >= 0.5 ? Text(text: $0.string, height: Double(r.boundingBox.height)) : nil } }
      let (first, second) = try await (a, b)
      let seen = try await Seen(subject: first.subject, kind: kind.kind, view: view.view, original: first, mirrored: second, texts: texts)
      FileHandle.standardOutput.write(try JSONEncoder().encode(seen))
    } catch { fail("failed", "\(error)") }
  }
}
