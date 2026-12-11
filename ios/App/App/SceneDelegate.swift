import UIKit
import WebKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = HubBridgeViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

/// Capacitor 기본 셸 + 인앱 전용 링크 가드.
final class HubBridgeViewController: CAPBridgeViewController {
    private var linkGuard: HubLinkGuard?

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(HubStayInAppPlugin())
        guard let webView, let current = webView.uiDelegate else { return }
        let guardDelegate = HubLinkGuard(next: current)
        linkGuard = guardDelegate
        webView.uiDelegate = guardDelegate
    }
}

/**
 허브 앱은 Safari·외부 브라우저를 열지 않는다.
 - anyplan.me / supabase 저장소: WebView 안에서만
 - 그 외 URL: 로드 취소(시스템 브라우저로 넘기지 않음)
 */
final class HubStayInAppPlugin: CAPInstancePlugin, CAPBridgedPlugin {
    public let identifier = "HubStayInAppPlugin"
    public let jsName = "HubStayInApp"
    public let pluginMethods: [CAPPluginMethod] = []

    public override func shouldOverrideLoad(_ navigationAction: WKNavigationAction) -> NSNumber? {
        guard let url = navigationAction.request.url else {
            return NSNumber(value: true)
        }

        if let scheme = url.scheme?.lowercased() {
            if scheme == "about" || scheme == "capacitor" || scheme == "ionic"
                || scheme == "blob" || scheme == "data" {
                return nil
            }
            // tel/mailto 등 시스템 스킴도 앱 밖으로 나가지 않게 막는다
            if scheme != "http" && scheme != "https" {
                return NSNumber(value: true)
            }
        }

        guard let host = url.host?.lowercased() else {
            return NSNumber(value: true)
        }

        if HubAllowedHost.contains(host) {
            // false = 플러그인이 허용 → WebView에서 로드
            return NSNumber(value: false)
        }

        // true = 취소만 (UIApplication.open / Safari 호출 안 함)
        return NSNumber(value: true)
    }
}

enum HubAllowedHost {
    static func contains(_ host: String) -> Bool {
        if host == "anyplan.me" || host.hasSuffix(".anyplan.me") {
            return true
        }
        // 문서 서명 URL·Auth 콜백이 supabase 호스트일 수 있음
        if host.hasSuffix(".supabase.co") {
            return true
        }
        return false
    }
}

/// target=_blank / window.open 이 Safari로 새지 않게 같은 WebView로 받는다.
final class HubLinkGuard: NSObject, WKUIDelegate {
    private weak var next: (NSObject & WKUIDelegate)?

    init(next: WKUIDelegate) {
        self.next = next as? NSObject & WKUIDelegate
        super.init()
    }

    override func responds(to aSelector: Selector!) -> Bool {
        if super.responds(to: aSelector) {
            return true
        }
        return next?.responds(to: aSelector) ?? false
    }

    override func forwardingTarget(for aSelector: Selector!) -> Any? {
        if let next, next.responds(to: aSelector) {
            return next
        }
        return super.forwardingTarget(for: aSelector)
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        guard let url = navigationAction.request.url else { return nil }
        if let host = url.host?.lowercased(), HubAllowedHost.contains(host) {
            webView.load(URLRequest(url: url))
        }
        // 허용 호스트가 아니면 무시 — Safari/외부 브라우저 금지
        return nil
    }
}
