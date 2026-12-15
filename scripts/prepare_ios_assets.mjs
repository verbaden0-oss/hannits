/**
 * Подготовка iOS-проекта после `npx cap add ios` на macOS-раннере:
 * Info.plist (имя OpenEyes, разрешения, быстрые действия с иконки),
 * AppIcon, LaunchScreen без логотипа Capacitor и нативный SceneDelegate.swift.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = process.cwd()
const plistPath = resolve(root, 'ios/App/App/Info.plist')
const sceneDelegatePath = resolve(root, 'ios/App/App/SceneDelegate.swift')
const appIconDir = resolve(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset')
const splashDir = resolve(root, 'ios/App/App/Assets.xcassets/Splash.imageset')
const sourceIcon = resolve(root, 'public/icons/icon-maskable-512.png')
const sourceSplashIcon = resolve(root, 'public/icons/icon-512.png')

if (!existsSync(plistPath)) {
  throw new Error(`Missing iOS Info.plist at ${plistPath}`)
}

function plistBuddy(command) {
  execFileSync('/usr/libexec/PlistBuddy', ['-c', command, plistPath], { stdio: 'pipe' })
}

function setPlistValue(key, type, value) {
  try {
    plistBuddy(`Set :${key} ${value}`)
  } catch {
    execFileSync('/usr/libexec/PlistBuddy', ['-c', `Add :${key} ${type} ${value}`, plistPath], { stdio: 'inherit' })
  }
}

setPlistValue('CFBundleDisplayName', 'string', 'OpenEyes')
setPlistValue('CFBundleDevelopmentRegion', 'string', 'ru')
setPlistValue('NSFaceIDUsageDescription', 'string', 'Вход в OpenEyes и защита личных записей с помощью Face ID')
// Без этой строки iOS закрывает приложение, когда в выборе фото нажимают «Снять фото».
setPlistValue('NSCameraUsageDescription', 'string', 'Камера нужна, чтобы снять фото профиля')
setPlistValue('ITSAppUsesNonExemptEncryption', 'bool', 'false')

// Быстрые действия по долгому нажатию на иконку OpenEyes на рабочем столе iPhone.
try {
  plistBuddy('Delete :UIApplicationShortcutItems')
} catch {
  // Ключ отсутствует в базовом шаблоне
}
plistBuddy('Add :UIApplicationShortcutItems array')
const shortcuts = [
  { type: 'org.hannits.stride.sos', title: 'SOS · Пауза и дыхание', icon: 'waveform.path.ecg' },
  { type: 'org.hannits.stride.chat', title: 'Наставник', icon: 'sparkles' },
  { type: 'org.hannits.stride.journal', title: 'Новая запись', icon: 'square.and.pencil' },
  { type: 'org.hannits.stride.plan', title: 'План на сегодня', icon: 'checklist' },
]
shortcuts.forEach((item, idx) => {
  plistBuddy(`Add :UIApplicationShortcutItems:${idx} dict`)
  plistBuddy(`Add :UIApplicationShortcutItems:${idx}:UIApplicationShortcutItemType string ${item.type}`)
  plistBuddy(`Add :UIApplicationShortcutItems:${idx}:UIApplicationShortcutItemTitle string "${item.title}"`)
  plistBuddy(`Add :UIApplicationShortcutItems:${idx}:UIApplicationShortcutItemIconSymbolName string ${item.icon}`)
})

execFileSync('plutil', ['-lint', plistPath], { stdio: 'inherit' })

// Нативный Swift-мост OpenEyes: бейдж на иконке, быстрые действия, размытие в переключателе задач, настройки и тема системы.
const sceneDelegateSwift = `import UIKit
import UserNotifications
import Capacitor

final class StrideNativeState {
    static let shared = StrideNativeState()

    private let privacyKey = "stride.privacyBlur"
    private let themeKey = "stride.theme"

    var pendingRoute: String?
    var currentStyle: UIUserInterfaceStyle = .dark
    weak var window: UIWindow?
    weak var viewController: StrideBridgeViewController?
    weak var plugin: StrideNativePlugin?

    var privacyBlurEnabled: Bool {
        get {
            if UserDefaults.standard.object(forKey: privacyKey) == nil {
                return true
            }
            return UserDefaults.standard.bool(forKey: privacyKey)
        }
        set { UserDefaults.standard.set(newValue, forKey: privacyKey) }
    }

    var savedTheme: String {
        get { UserDefaults.standard.string(forKey: themeKey) ?? "system" }
        set { UserDefaults.standard.set(newValue, forKey: themeKey) }
    }

    func resolvedStyle(for traitCollection: UITraitCollection?) -> UIUserInterfaceStyle {
        switch savedTheme {
        case "light":
            return .light
        case "dark":
            return .dark
        default:
            return traitCollection?.userInterfaceStyle == .light ? .light : .dark
        }
    }

    func backgroundColor(for style: UIUserInterfaceStyle) -> UIColor {
        return style == .light
            ? UIColor(red: 243.0 / 255.0, green: 241.0 / 255.0, blue: 250.0 / 255.0, alpha: 1.0)
            : UIColor(red: 17.0 / 255.0, green: 16.0 / 255.0, blue: 31.0 / 255.0, alpha: 1.0)
    }

    func routeForShortcut(_ type: String) -> String? {
        switch type {
        case "org.hannits.stride.sos":
            return "/sos"
        case "org.hannits.stride.chat":
            return "/chat"
        case "org.hannits.stride.journal":
            return "/journal?new=1"
        case "org.hannits.stride.plan":
            return "/plan"
        default:
            return nil
        }
    }

    func deliverShortcut(_ item: UIApplicationShortcutItem) -> Bool {
        guard let route = routeForShortcut(item.type) else { return false }
        if let activePlugin = plugin {
            activePlugin.notifyShortcut(route)
        } else {
            pendingRoute = route
        }
        return true
    }
}

final class StrideBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        let plugin = StrideNativePlugin()
        StrideNativeState.shared.plugin = plugin
        StrideNativeState.shared.viewController = self
        let bgColor = StrideNativeState.shared.backgroundColor(for: StrideNativeState.shared.currentStyle)
        webView?.isOpaque = false
        webView?.backgroundColor = bgColor
        webView?.scrollView.backgroundColor = bgColor
        bridge?.registerPluginInstance(plugin)
    }

    override var preferredStatusBarStyle: UIStatusBarStyle {
        return StrideNativeState.shared.currentStyle == .light ? .darkContent : .lightContent
    }
}

@objc(StrideNativePlugin)
public final class StrideNativePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StrideNativePlugin"
    public let jsName = "StrideNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setBadge", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPrivacyBlur", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setAppearance", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "consumePendingRoute", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openAppSettings", returnType: CAPPluginReturnPromise)
    ]

    func notifyShortcut(_ route: String) {
        notifyListeners("shortcut", data: ["route": route], retainUntilConsumed: true)
    }

    @objc public func setBadge(_ call: CAPPluginCall) {
        let count = max(0, call.getInt("count") ?? 0)
        if #available(iOS 16.0, *) {
            UNUserNotificationCenter.current().setBadgeCount(count) { _ in
                call.resolve()
            }
        } else {
            DispatchQueue.main.async {
                UIApplication.shared.applicationIconBadgeNumber = count
                call.resolve()
            }
        }
    }

    @objc public func setPrivacyBlur(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? true
        DispatchQueue.main.async {
            StrideNativeState.shared.privacyBlurEnabled = enabled
            call.resolve()
        }
    }

    @objc public func setAppearance(_ call: CAPPluginCall) {
        let theme = call.getString("theme") ?? "dark"
        let isLight = theme == "light"
        let style: UIUserInterfaceStyle = isLight ? .light : .dark
        let bgColor = StrideNativeState.shared.backgroundColor(for: style)
        DispatchQueue.main.async {
            StrideNativeState.shared.savedTheme = theme
            StrideNativeState.shared.currentStyle = style
            StrideNativeState.shared.window?.overrideUserInterfaceStyle = style
            StrideNativeState.shared.window?.backgroundColor = bgColor
            self.bridge?.webView?.backgroundColor = bgColor
            self.bridge?.webView?.scrollView.backgroundColor = bgColor
            StrideNativeState.shared.viewController?.setNeedsStatusBarAppearanceUpdate()
            call.resolve()
        }
    }

    @objc public func consumePendingRoute(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let route = StrideNativeState.shared.pendingRoute
            StrideNativeState.shared.pendingRoute = nil
            call.resolve(["route": route ?? NSNull()])
        }
    }

    @objc public func openAppSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = URL(string: UIApplication.openSettingsURLString),
                  UIApplication.shared.canOpenURL(url) else {
                call.resolve(["opened": false])
                return
            }
            UIApplication.shared.open(url, options: [:]) { ok in
                call.resolve(["opened": ok])
            }
        }
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var privacyOverlay: UIVisualEffectView?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        if let shortcut = connectionOptions.shortcutItem {
            StrideNativeState.shared.pendingRoute = StrideNativeState.shared.routeForShortcut(shortcut.type)
        }

        let initialStyle = StrideNativeState.shared.resolvedStyle(for: windowScene.traitCollection)
        StrideNativeState.shared.currentStyle = initialStyle

        let win = UIWindow(windowScene: windowScene)
        win.overrideUserInterfaceStyle = initialStyle
        win.backgroundColor = StrideNativeState.shared.backgroundColor(for: initialStyle)
        let rootVC = StrideBridgeViewController()
        win.rootViewController = rootVC
        win.makeKeyAndVisible()
        self.window = win
        StrideNativeState.shared.window = win

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        completionHandler(StrideNativeState.shared.deliverShortcut(shortcutItem))
    }

    private func makeOpenEyesEmblem(style: UIUserInterfaceStyle) -> UIView {
        let size: CGFloat = 88
        let container = UIView(frame: CGRect(x: 0, y: 0, width: size, height: size))
        container.translatesAutoresizingMaskIntoConstraints = false
        container.layer.cornerRadius = size / 2
        let accent = style == .light
            ? UIColor(red: 91.0 / 255.0, green: 70.0 / 255.0, blue: 214.0 / 255.0, alpha: 1.0)
            : UIColor(red: 180.0 / 255.0, green: 167.0 / 255.0, blue: 255.0 / 255.0, alpha: 1.0)
        container.backgroundColor = accent.withAlphaComponent(0.14)
        container.layer.borderWidth = 1.5
        container.layer.borderColor = accent.withAlphaComponent(0.32).cgColor

        let eyePath = UIBezierPath()
        eyePath.move(to: CGPoint(x: 20, y: 44))
        eyePath.addQuadCurve(to: CGPoint(x: 68, y: 44), controlPoint: CGPoint(x: 44, y: 22))
        eyePath.addQuadCurve(to: CGPoint(x: 20, y: 44), controlPoint: CGPoint(x: 44, y: 66))

        let eyeLayer = CAShapeLayer()
        eyeLayer.path = eyePath.cgPath
        eyeLayer.fillColor = UIColor.clear.cgColor
        eyeLayer.strokeColor = accent.cgColor
        eyeLayer.lineWidth = 2.4
        eyeLayer.lineJoin = .round
        container.layer.addSublayer(eyeLayer)

        let irisLayer = CAShapeLayer()
        irisLayer.path = UIBezierPath(ovalIn: CGRect(x: 35, y: 35, width: 18, height: 18)).cgPath
        irisLayer.fillColor = accent.withAlphaComponent(0.22).cgColor
        irisLayer.strokeColor = accent.cgColor
        irisLayer.lineWidth = 2.2
        container.layer.addSublayer(irisLayer)

        let pupilLayer = CAShapeLayer()
        pupilLayer.path = UIBezierPath(ovalIn: CGRect(x: 40.5, y: 40.5, width: 7, height: 7)).cgPath
        pupilLayer.fillColor = accent.cgColor
        container.layer.addSublayer(pupilLayer)

        NSLayoutConstraint.activate([
            container.widthAnchor.constraint(equalToConstant: size),
            container.heightAnchor.constraint(equalToConstant: size)
        ])
        return container
    }

    func sceneWillResignActive(_ scene: UIScene) {
        guard StrideNativeState.shared.privacyBlurEnabled, let win = window, privacyOverlay == nil else { return }
        let blur = UIVisualEffectView(effect: UIBlurEffect(style: .systemThickMaterial))
        blur.overrideUserInterfaceStyle = StrideNativeState.shared.currentStyle
        blur.contentView.backgroundColor = StrideNativeState.shared.backgroundColor(for: StrideNativeState.shared.currentStyle)
        blur.frame = win.bounds
        blur.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        let emblem = makeOpenEyesEmblem(style: StrideNativeState.shared.currentStyle)
        blur.contentView.addSubview(emblem)
        NSLayoutConstraint.activate([
            emblem.centerXAnchor.constraint(equalTo: blur.contentView.centerXAnchor),
            emblem.centerYAnchor.constraint(equalTo: blur.contentView.centerYAnchor)
        ])
        win.addSubview(blur)
        privacyOverlay = blur
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        guard let overlay = privacyOverlay else { return }
        privacyOverlay = nil
        UIView.animate(withDuration: 0.18, animations: {
            overlay.alpha = 0
        }, completion: { _ in
            overlay.removeFromSuperview()
        })
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
`

if (existsSync(sceneDelegatePath)) {
  writeFileSync(sceneDelegatePath, sceneDelegateSwift, 'utf8')
}

if (existsSync(sourceIcon) && existsSync(appIconDir)) {
  mkdirSync(appIconDir, { recursive: true })
  const flatBmp = join(tmpdir(), 'stride-appicon-flat.bmp')
  // Перевод в BMP удаляет альфа-канал (требование AppIcon без прозрачности в iOS).
  execFileSync('sips', ['-s', 'format', 'bmp', sourceIcon, '--out', flatBmp], { stdio: 'inherit' })

  const lightIcon = 'AppIcon-Light.png'
  const darkIcon = 'AppIcon-Dark.png'
  const tintedIcon = 'AppIcon-Tinted.png'

  // iOS 18 AppIcon: универсальный набор 1024×1024 (Light / Dark / Tinted).
  for (const filename of [lightIcon, darkIcon, tintedIcon]) {
    execFileSync(
      'sips',
      ['-s', 'format', 'png', '-z', '1024', '1024', flatBmp, '--out', join(appIconDir, filename)],
      { stdio: 'inherit' },
    )
  }

  const contentsJson = {
    images: [
      {
        filename: lightIcon,
        idiom: 'universal',
        platform: 'ios',
        size: '1024x1024',
      },
      {
        appearances: [{ appearance: 'luminosity', value: 'dark' }],
        filename: darkIcon,
        idiom: 'universal',
        platform: 'ios',
        size: '1024x1024',
      },
      {
        appearances: [{ appearance: 'luminosity', value: 'tinted' }],
        filename: tintedIcon,
        idiom: 'universal',
        platform: 'ios',
        size: '1024x1024',
      },
    ],
    info: { author: 'xcode', version: 1 },
  }
  writeFileSync(join(appIconDir, 'Contents.json'), `${JSON.stringify(contentsJson, null, 2)}\n`, 'utf8')
}

// Индиго совпадает с фоном заставки OpenEyes.
if (existsSync(sourceSplashIcon) && existsSync(splashDir)) {
  const flatSplash = join(tmpdir(), 'openeyes-launch.png')
  execFileSync(
    'sips',
    ['-s', 'format', 'png', '--padToHeightWidth', '2732', '2732', '--padColor', '11101F', sourceSplashIcon, '--out', flatSplash],
    { stdio: 'inherit' },
  )
  for (const file of readdirSync(splashDir)) {
    if (file.endsWith('.png')) {
      execFileSync('cp', [flatSplash, join(splashDir, file)], { stdio: 'inherit' })
    }
  }
}

console.log('OpenEyes iOS Info.plist, SceneDelegate, LaunchScreen, and AppIcon prepared successfully.')
