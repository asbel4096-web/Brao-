import SwiftUI
import UIKit
import WebKit

/// Which addresses stay inside the app. Everything else opens in Safari.
enum Hosts {
    static let app = (Bundle.main.object(forInfoDictionaryKey: "WebHost") as? String) ?? ""

    /// Meta's own sign-in pages, and Vercel's while the trial version is protected by it.
    private static let trusted = ["facebook.com", "instagram.com", "vercel.com"]

    static func staysInside(_ url: URL) -> Bool {
        guard url.scheme == "https", let host = url.host?.lowercased() else { return false }
        return host == app || trusted.contains { host == $0 || host.hasSuffix("." + $0) }
    }
}

@MainActor
final class WebPage: NSObject, ObservableObject {
    @Published private(set) var opened = false
    @Published private(set) var failed = false
    let view: WKWebView
    private let home: URL
    private var wanted: URL?

    override init() {
        guard let url = URL(string: "https://\(Hosts.app)/dashboard") else { fatalError("WebHost is not a valid address") }
        home = url
        view = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
        super.init()
        view.navigationDelegate = self
        view.uiDelegate = self
        view.allowsBackForwardNavigationGestures = true
        view.isOpaque = false
        view.backgroundColor = .white
        let pull = UIRefreshControl()
        pull.addTarget(self, action: #selector(pulled), for: .valueChanged)
        view.scrollView.refreshControl = pull
        view.load(URLRequest(url: home))
    }

    func retry() {
        failed = false
        view.load(URLRequest(url: wanted ?? home))
    }

    @objc private func pulled() {
        if view.url == nil { retry() } else { view.reload() }
    }

    private func finished() { view.scrollView.refreshControl?.endRefreshing() }

    private func handle(_ error: Error) {
        finished()
        let e = error as NSError
        // A replaced navigation, or one sent to Safari, is not a failure.
        if e.domain == NSURLErrorDomain && e.code == NSURLErrorCancelled { return }
        if e.domain == "WebKitErrorDomain" && e.code == 102 { return }
        wanted = (e.userInfo[NSURLErrorFailingURLErrorKey] as? URL).flatMap { Hosts.staysInside($0) ? $0 : nil }
        failed = true
    }

    private func openOutside(_ url: URL) {
        guard ["https", "http", "tel", "mailto"].contains(url.scheme ?? "") else { return }
        UIApplication.shared.open(url)
    }
}

extension WebPage: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        // Frames inside a page follow that page's own rules. New windows arrive in createWebViewWith.
        guard let frame = action.targetFrame, frame.isMainFrame, let url = action.request.url else { return .allow }
        if Hosts.staysInside(url) || url.absoluteString == "about:blank" { return .allow }
        openOutside(url)
        return .cancel
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        opened = true
        finished()
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { handle(error) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { handle(error) }

    /// iOS may stop the page's process while the app is in the background.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }
}

extension WebPage: WKUIDelegate {
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if Hosts.staysInside(url) { webView.load(action.request) } else { openOutside(url) }
        }
        return nil
    }
}

struct WebView: UIViewRepresentable {
    let page: WebPage
    func makeUIView(context: Context) -> WKWebView { page.view }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
