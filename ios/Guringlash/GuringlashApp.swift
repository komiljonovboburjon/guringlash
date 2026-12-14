import SwiftUI
import AVFoundation

class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        let s = AVAudioSession.sharedInstance()
        try? s.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetooth])
        try? s.setActive(true)
        Notifier.requestPermissionOnce()
        return true
    }
}

@main
struct GuringlashApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var delegate
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            WebContainer()
                .ignoresSafeArea()
                .background(Color(red: 11 / 255, green: 16 / 255, blue: 32 / 255).ignoresSafeArea())
        }
        .onChange(of: phase) { p in
            // Ilova ochilganda eslatmalar ertangi kundan qayta rejalanadi
            if p == .active { Notifier.reschedule() }
        }
    }
}
