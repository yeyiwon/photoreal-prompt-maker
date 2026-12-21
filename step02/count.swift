// 이미지 파일과 질문을 받아 이 Mac의 Apple 모델이 센 개수를 JSON으로 낸다. 네트워크를 쓰지 않는다.
// 원본 방향과 좌우 반전본에 한 번씩 묻는다: count 이미지 질문 [이미지 질문 …]
import CoreImage
import Foundation
import FoundationModels

@Generable struct Count { @Guide(description: "The exact number, 0 if there are none", .range(0...30)) var number: Int }

@main struct Main {
  static func main() async throws {
    let model = SystemLanguageModel(guardrails: .permissiveContentTransformations); let args = Array(CommandLine.arguments.dropFirst()); var out: [[Int]] = []
    for i in stride(from: 0, to: args.count - 1, by: 2) {
      guard let picture = CIImage(contentsOf: URL(fileURLWithPath: args[i])) else { out.append([]); continue }
      var pair: [Int] = []
      for image in [picture, picture.oriented(.upMirrored)] {
        guard let cg = CIContext().createCGImage(image, from: image.extent) else { continue }
        let session = LanguageModelSession(model: model, instructions: "You look at pictures carefully and report only what is visible.")
        if let r = try? await session.respond(generating: Count.self, options: GenerationOptions(samplingMode: .greedy), prompt: { args[i + 1]; Attachment<ImageAttachmentContent>(cg) }) { pair.append(r.content.number) }
      }
      out.append(pair)
    }
    print(String(data: try JSONEncoder().encode(out), encoding: .utf8)!)
  }
}
