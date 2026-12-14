/**
 * Подготовка iOS-проекта после `npx cap add ios` на macOS-раннере:
 * Info.plist (имя OpenEyes, разрешения, быстрые действия с иконки),
 * AppIcon, чёрный LaunchScreen без логотипа Capacitor и нативный SceneDelegate.swift.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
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
  { type: 'org.hannits.stride.sos', title: 'SOS · Серфинг тяги', icon: 'waveform.path.ecg' },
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

// Нативный Swift-мост OpenEyes: бейдж на иконке, быстрые действия, размытие в переключателе задач и тема системы.
const sceneDelegateSwift = `import UIKit
import UserNotifications
import Capacitor

final class StrideNativeState {
    static let shared = StrideNativeState()

    private let privacyKey = "stride.privacyBlur"

    var pendingRoute: String?
    var currentStyle: UIUserInterfaceStyle = .dark
    weak var window: UIWindow?
    weak var viewController: StrideBridgeViewController?
    weak var plugin: StrideNativePlugin?

    var privacyBlurEnabled: Bool {
        get { UserDefaults.standard.bool(forKey: privacyKey) }
        set { UserDefaults.standard.set(newValue, forKey: privacyKey) }
    }

    func routeForShortcut(_ type: String) -> String? {
        switch type {
        case "org.hannits.stride.sos":
            return "/sos"
        case "org.hannits.stride.chat":
            return "/chat"
        case "org.hannits.stride.journal":
            return "/journal"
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
        CAPPluginMethod(name: "consumePendingRoute", returnType: CAPPluginReturnPromise)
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
        let enabled = call.getBool("enabled") ?? false
        DispatchQueue.main.async {
            StrideNativeState.shared.privacyBlurEnabled = enabled
            call.resolve()
        }
    }

    @objc public func setAppearance(_ call: CAPPluginCall) {
        let theme = call.getString("theme") ?? "dark"
        let isLight = theme == "light"
        let bgColor = isLight
            ? UIColor(red: 243.0 / 255.0, green: 241.0 / 255.0, blue: 250.0 / 255.0, alpha: 1.0)
            : UIColor(red: 17.0 / 255.0, green: 16.0 / 255.0, blue: 31.0 / 255.0, alpha: 1.0)
        DispatchQueue.main.async {
            let style: UIUserInterfaceStyle = isLight ? .light : .dark
            StrideNativeState.shared.currentStyle = style
            StrideNativeState.shared.window?.overrideUserInterfaceStyle = style
            StrideNativeState.shared.window?.backgroundColor = bgColor
            self.bridge?.webView?.backgroundColor = bgColor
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
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var privacyOverlay: UIVisualEffectView?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        if let shortcut = connectionOptions.shortcutItem {
            StrideNativeState.shared.pendingRoute = StrideNativeState.shared.routeForShortcut(shortcut.type)
        }

        let win = UIWindow(windowScene: windowScene)
        win.backgroundColor = .black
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

    func sceneWillResignActive(_ scene: UIScene) {
        guard StrideNativeState.shared.privacyBlurEnabled, let win = window, privacyOverlay == nil else { return }
        let blur = UIVisualEffectView(effect: UIBlurEffect(style: .systemUltraThinMaterial))
        blur.frame = win.bounds
        blur.autoresizingMask = [.flexibleWidth, .flexibleHeight]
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

  const contentsPath = join(appIconDir, 'Contents.json')
  const targets = new Map()
  if (existsSync(contentsPath)) {
    const contents = JSON.parse(readFileSync(contentsPath, 'utf8'))
    for (const img of contents.images ?? []) {
      if (!img.filename) continue
      const base = Number.parseFloat(String(img.size ?? '1024').split('x')[0])
      const scale = Number.parseFloat(String(img.scale ?? '1x').replace('x', '')) || 1
      const px = Math.max(20, Math.round(base * scale))
      targets.set(img.filename, px)
    }
  }
  if (targets.size === 0) {
    for (const file of readdirSync(appIconDir)) {
      if (file.endsWith('.png')) targets.set(file, 1024)
    }
  }
  if (targets.size === 0) {
    targets.set('AppIcon-512@2x.png', 1024)
  }

  for (const [filename, px] of targets) {
    execFileSync(
      'sips',
      ['-s', 'format', 'png', '-z', String(px), String(px), flatBmp, '--out', join(appIconDir, filename)],
      { stdio: 'inherit' },
    )
  }
}

// Заменяем стандартный белый сплеш Capacitor чёрным фоном с глазом OpenEyes для бесшовного перехода.
if (existsSync(sourceSplashIcon) && existsSync(splashDir)) {
  const flatSplash = join(tmpdir(), 'openeyes-launch.png')
  execFileSync(
    'sips',
    ['-s', 'format', 'png', '--padToHeightWidth', '2732', '2732', '--padColor', '000000', sourceSplashIcon, '--out', flatSplash],
    { stdio: 'inherit' },
  )
  for (const file of readdirSync(splashDir)) {
    if (file.endsWith('.png')) {
      execFileSync('cp', [flatSplash, join(splashDir, file)], { stdio: 'inherit' })
    }
  }
}

console.log('OpenEyes iOS Info.plist, SceneDelegate, LaunchScreen, and AppIcon prepared successfully.')
