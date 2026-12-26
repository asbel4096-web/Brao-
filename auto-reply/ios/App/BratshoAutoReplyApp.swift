import SwiftUI

@main
struct BratshoAutoReplyApp: App {
    var body: some Scene {
        WindowGroup { RootView() }
    }
}

struct RootView: View {
    @StateObject private var page = WebPage()

    var body: some View {
        ZStack {
            Color.white.ignoresSafeArea()
            WebView(page: page)
            if page.failed {
                OfflineView { page.retry() }
            } else if !page.opened {
                ProgressView().controlSize(.large)
            }
        }
    }
}

struct OfflineView: View {
    let retry: () -> Void
    private let arabic = Locale.preferredLanguages.first?.hasPrefix("ar") ?? true

    var body: some View {
        VStack(spacing: 16) {
            Text(arabic ? "تعذر الاتصال" : "Could not connect").font(.title2.bold())
            Text(arabic ? "تأكد من الانترنت ثم حاول مرة أخرى." : "Check your internet, then try again.")
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            Button(arabic ? "حاول مرة أخرى" : "Try again", action: retry)
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                .tint(Color("LaunchBlue"))
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.white)
    }
}
