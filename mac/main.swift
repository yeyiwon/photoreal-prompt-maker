// 앱을 켜면 안에 든 서버를 띄우고 기본 브라우저로 연다. Dock 아이콘을 다시 누르면 화면을 다시 열고, 종료하면 서버도 끝난다.
import AppKit

final class Delegate: NSObject, NSApplicationDelegate {
  let server = Process(), input = Pipe(), output = Pipe()
  var address: URL?, log = ""

  func applicationDidFinishLaunching(_: Notification) {
    let contents = Bundle.main.bundleURL.appending(path: "Contents")
    server.executableURL = contents.appending(path: "MacOS/node")
    server.arguments = [contents.appending(path: "Resources/app/smart/server.js").path(percentEncoded: false), "--app"]
    server.environment = ProcessInfo.processInfo.environment.merging(["PORT": "47173"]) { $1 } // 브라우저가 지난 작업을 찾도록 늘 같은 포트를 쓴다. 이미 쓰이고 있으면 서버가 빈 포트로 옮긴다
    server.standardInput = input; server.standardOutput = output
    server.terminationHandler = { _ in DispatchQueue.main.async { self.failed() } }
    output.fileHandleForReading.readabilityHandler = { handle in
      let text = String(decoding: handle.availableData, as: UTF8.self)
      DispatchQueue.main.async { self.read(text) }
    }
    do { try server.run() } catch { failed() }
  }
  func read(_ text: String) {
    guard address == nil else { return }
    log += text
    if let found = log.range(of: #"http://localhost:\d+(?=\s)"#, options: .regularExpression) { address = URL(string: log[found] + "/smart/"); show() }
  }
  @objc func show() { if let address { NSWorkspace.shared.open(address) } }
  func failed() {
    let alert = NSAlert(); alert.messageText = "제작기를 켜지 못했습니다"
    alert.informativeText = "앱을 응용 프로그램 폴더로 옮겨 다시 열어 보세요. 그래도 안 되면 함께 받은 ‘브라우저용’ 파일을 쓰면 됩니다."
    alert.runModal(); NSApp.terminate(nil)
  }
  func applicationShouldHandleReopen(_: NSApplication, hasVisibleWindows _: Bool) -> Bool { show(); return false }
  func applicationWillTerminate(_: Notification) { server.terminationHandler = nil; if server.isRunning { server.terminate() } }
}

let app = NSApplication.shared, delegate = Delegate()
let menu = NSMenu(), item = NSMenuItem(), sub = NSMenu()
sub.addItem(withTitle: "제작기 화면 열기", action: #selector(Delegate.show), keyEquivalent: "n").target = delegate
sub.addItem(withTitle: "종료", action: #selector(NSApplication.terminate), keyEquivalent: "q")
item.submenu = sub; menu.addItem(item)
app.mainMenu = menu; app.delegate = delegate; app.setActivationPolicy(.regular); app.run()
