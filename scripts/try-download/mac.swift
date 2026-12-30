// Uses a window through macOS accessibility, as VoiceOver would: what is written in it, pressing, typing. For
// mac.sh, on a runner that has granted the terminal that right. The app is Seedee unless APP names another.
//   ax text                  everything that is written in its windows, one thing a line
//   ax press <name>          the button, link or line of a menu of that name, waiting for it; one that stays pressed is a checkbox to macOS
//   ax type <name> <words>   into the field of that name
//   ax keys <chord|words>…   cmd+shift+g, cmd+a, return; anything else is typed as it is
//   ax close                 the red button of the window
//   ax webgl                 whether a web view here can draw at all: 0 it can, 3 it can’t
//   ax drawn <picture>       whether there is something in the middle of that picture of the screen, and not one colour only
import AppKit
import ApplicationServices
import WebKit

let args = Array(CommandLine.arguments.dropFirst())
let bundle = ProcessInfo.processInfo.environment["APP"] ?? "io.github.kcybe.seedee"

func fail(_ why: String) -> Never { FileHandle.standardError.write((why + "\n").data(using: .utf8)!); exit(1) }
if !AXIsProcessTrusted() { fail("This terminal may not use accessibility here.") }

func value(_ e: AXUIElement, _ name: String) -> AnyObject? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, name as CFString, &v) == .success ? v : nil }
func string(_ e: AXUIElement, _ name: String) -> String { value(e, name) as? String ?? "" }
func children(_ e: AXUIElement) -> [AXUIElement] { value(e, kAXChildrenAttribute) as? [AXUIElement] ?? [] }
func running() -> NSRunningApplication? { NSRunningApplication.runningApplications(withBundleIdentifier: bundle).first }
func windows() -> [AXUIElement] {
  guard let app = running() else { return [] }
  return value(AXUIElementCreateApplication(app.processIdentifier), kAXWindowsAttribute) as? [AXUIElement] ?? []
}
func everything(_ from: [AXUIElement]) -> [AXUIElement] {
  var all = from, next = 0
  while next < all.count && all.count < 6000 { all += children(all[next]); next += 1 }
  return all
}
/** What an element calls itself, or else what is written inside it. */
func name(_ e: AXUIElement) -> String {
  for n in [kAXTitleAttribute, kAXDescriptionAttribute] where !string(e, n).isEmpty { return string(e, n) }
  if let label = value(e, kAXTitleUIElementAttribute), !string(label as! AXUIElement, kAXValueAttribute).isEmpty { return string(label as! AXUIElement, kAXValueAttribute) }
  return everything(children(e)).map { string($0, kAXValueAttribute) }.filter { !$0.isEmpty }.joined(separator: " ")
}
func find(_ roles: [String], _ wanted: String) -> AXUIElement {
  let end = Date().addingTimeInterval(120)
  while Date() < end {
    let there = everything(windows()).filter { roles.contains(string($0, kAXRoleAttribute)) }.map { ($0, name($0)) }
    if let exact = there.first(where: { $0.1 == wanted }) ?? there.first(where: { $0.1.contains(wanted) }) { return exact.0 }
    Thread.sleep(forTimeInterval: 0.5)
  }
  fail("There is no \(wanted) to be found.")
}

let codes: [String: CGKeyCode] = ["a": 0, "g": 5, "return": 36]
func post(_ code: CGKeyCode, _ flags: CGEventFlags, _ text: [UniChar] = []) {
  for down in [true, false] {
    let event = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: down)!
    event.flags = flags
    if !text.isEmpty { event.keyboardSetUnicodeString(stringLength: text.count, unicodeString: text) }
    event.post(tap: .cghidEventTap)
    Thread.sleep(forTimeInterval: 0.02)
  }
}
func front() { running()?.activate(); Thread.sleep(forTimeInterval: 0.4) }
func key(_ chord: String) {
  let parts = chord.split(separator: "+").map(String.init)
  if let last = parts.last, let code = codes[last] {
    var flags: CGEventFlags = []
    if parts.contains("cmd") { flags.insert(.maskCommand) }
    if parts.contains("shift") { flags.insert(.maskShift) }
    post(code, flags)
  } else { for unit in chord.utf16 { post(0, [], [unit]) } }
  Thread.sleep(forTimeInterval: 0.6)
}

switch args.first {
case "text":
  for e in everything(windows()) {
    let role = string(e, kAXRoleAttribute)
    let text = ["AXStaticText", "AXTextField"].contains(role) ? string(e, kAXValueAttribute) : ["AXButton", "AXLink", "AXHeading", "AXWindow", "AXPopUpButton", "AXMenuItem", "AXCheckBox"].contains(role) ? name(e) : ""
    if !text.isEmpty { print(text) }
  }
case "press" where args.count == 2:
  let e = find(["AXButton", "AXLink", "AXPopUpButton", "AXMenuItem", "AXCheckBox"], args[1])
  let done = AXUIElementPerformAction(e, kAXPressAction as CFString)
  if done != .success { fail("\(args[1]) would not be pressed (\(done.rawValue)).") }
case "type" where args.count == 3:
  let e = find(["AXTextField"], args[1])
  front()
  AXUIElementSetAttributeValue(e, kAXFocusedAttribute as CFString, kCFBooleanTrue)
  Thread.sleep(forTimeInterval: 0.3)
  key(args[2])
case "keys" where args.count > 1:
  front()
  args.dropFirst().forEach(key)
case "close":
  guard let window = windows().first, let button = value(window, kAXCloseButtonAttribute) else { fail("There is no window to close.") }
  AXUIElementPerformAction(button as! AXUIElement, kAXPressAction as CFString)
case "webgl":
  // the first thing the room’s drawing library asks of it
  _ = NSApplication.shared
  let web = WKWebView(frame: NSRect(x: 0, y: 0, width: 64, height: 64))
  var answer: Bool?
  web.evaluateJavaScript("(() => { const g = document.createElement('canvas').getContext('webgl2'); return !!g?.getShaderPrecisionFormat(g.VERTEX_SHADER, g.HIGH_FLOAT) })()") { r, _ in answer = r as? Bool }
  let end = Date().addingTimeInterval(120)
  while answer == nil && Date() < end { RunLoop.main.run(until: Date().addingTimeInterval(0.2)) }
  guard let can = answer else { fail("The web view did not answer.") }
  exit(can ? 0 : 3)
case "drawn" where args.count == 2:
  guard let data = FileManager.default.contents(atPath: args[1]), let picture = NSBitmapImageRep(data: data) else { fail("There is no picture \(args[1]).") }
  var colours = Set<Int>()
  for x in 0..<60 { for y in 0..<40 {
    guard let c = picture.colorAt(x: picture.pixelsWide * (30 + x) / 120, y: picture.pixelsHigh * (30 + y) / 100)?.usingColorSpace(.deviceRGB) else { continue }
    colours.insert(Int(c.redComponent * 15) << 8 | Int(c.greenComponent * 15) << 4 | Int(c.blueComponent * 15))
  } }
  print("\(colours.count) colours in the middle of \(args[1])")
  if colours.count < 5 { fail("Nothing is drawn there.") }
default:
  fail("ax text | press <name> | type <name> <words> | keys <chord>… | close | webgl | drawn <picture>")
}
