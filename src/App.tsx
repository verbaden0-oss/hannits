import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { EdgeSwipe, TabBar, mainTabs } from './design/components'
import { Confetti } from './screens/shell/Confetti'
import { ChatHubSheet } from './screens/shell/ChatHubSheet'
import { CreateHubSheet } from './screens/shell/CreateHubSheet'
import { ToastHost } from './screens/shell/ToastHost'
import { AppLockGate } from './screens/shell/AppLockGate'
import { AuthGate } from './screens/shell/AuthGate'
import { backdropScale, useMotion } from './design/motion'
import { SheetDepthProvider, useSheetDepth } from './design/sheetDepth'
import { useVisualViewportCssVars } from './design/visualViewport'
import { maybeApplyUpdate, setUpdateGuard } from './pwa'
import { Splash } from './screens/splash'
import { initStride } from './db/seed'
import { useHabitStore } from './state/habits'
import { useSkillStore } from './state/skills'
import { useProfileStore } from './state/profile'
import { useTaskStore } from './state/tasks'
import { useGoalStore } from './state/goals'
import { useRecoveryStore } from './state/recovery'
import { useTherapyStore } from './state/therapy'
import { useDayRollover } from './state/day'
import { useReminderScheduler } from './state/reminders'
import { useSyncScheduler, useSyncStore } from './state/sync'
import { useDeviceStore } from './state/device'
import { useAppBadge } from './state/badge'
import { useAppLockLifecycle, useAppLockStore } from './state/appLock'
import {
  consumePendingNativeRoute,
  peekPendingNativeRoute,
  setNativeAppearance,
  subscribeNativeShortcuts,
} from './state/nativeIos'
import { useNativeNotificationActions } from './state/nativeReminders'
import { loadCatalog } from './state/catalog'
import { currentHour } from './engine/dates'
import { daypartOf } from './engine/daypart'
import { TodayScreen } from './screens/today'
import { PlanScreen } from './screens/plan'
import { JournalScreen } from './screens/journal'
import { RecoveryScreen } from './screens/recovery/RecoveryScreen'
import { CoachProvider, useHasCoachInbox } from './state/coach'
import { retryableInitialization } from './state/initialization'
import { AppErrorBoundary, AppFailure, AppLoading } from './screens/shell/AppStatus'

/**
 * Код-сплит: вкладки в основном бандле (мгновенные переходы без черного экрана),
 * визарды, чат, профиль, прогресс и экраны деталей — отдельными чанками с предзагрузкой.
 */
const loaders = {
  chat: () => import('./screens/chat').then((m) => ({ default: m.ChatScreen })),
  progress: () => import('./screens/progress').then((m) => ({ default: m.ProgressScreen })),
  profile: () => import('./screens/profile').then((m) => ({ default: m.ProfileScreen })),
  habitBuilder: () => import('./screens/builder-habit').then((m) => ({ default: m.HabitBuilderScreen })),
  skillBuilder: () => import('./screens/builder-skill').then((m) => ({ default: m.SkillBuilderScreen })),
  skill: () => import('./screens/skills/SkillScreen').then((m) => ({ default: m.SkillScreen })),
  session: () => import('./screens/session').then((m) => ({ default: m.SessionScreen })),
  onboarding: () => import('./screens/onboarding').then((m) => ({ default: m.OnboardingScreen })),
  sos: () => import('./screens/sos').then((m) => ({ default: m.SosScreen })),
}
const ChatScreen = lazy(loaders.chat)
const ProgressScreen = lazy(loaders.progress)
const ProfileScreen = lazy(loaders.profile)
const HabitBuilderScreen = lazy(loaders.habitBuilder)
const SkillBuilderScreen = lazy(loaders.skillBuilder)
const SkillScreen = lazy(loaders.skill)
const SessionScreen = lazy(loaders.session)
const OnboardingScreen = lazy(loaders.onboarding)
const SosScreen = lazy(loaders.sos)

function preloadScreens(): void {
  const run = () => {
    Object.values(loaders).forEach((load) => void load().catch(() => undefined))
    void import('./screens/today/CoachChatSheet').catch(() => undefined)
    void loadCatalog().catch(() => undefined)
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 3000 })
  else setTimeout(run, 1500)
}

/** Первый запуск: каталог в базу, persist и загрузка хранилищ. Один раз даже при двойном вызове эффекта. */
const initStores = retryableInitialization(loadAll)

async function loadAll(): Promise<void> {
  await initStride()
  await Promise.all([
    useHabitStore.getState().load(),
    useSkillStore.getState().load(),
    useProfileStore.getState().load(),
    useTaskStore.getState().load(),
    useGoalStore.getState().load(),
    useRecoveryStore.getState().load(),
    useTherapyStore.getState().load(),
  ])
  useDeviceStore.getState().adoptLegacyTheme()
}

const TAB_PATHS = ['/', '/today', '/plan', '/path', '/journal', '/recovery']

function isTabPath(pathname: string): boolean {
  return TAB_PATHS.includes(pathname)
}

/**
 * Тема устройства → data-theme на <html> (токены: светлые в :root, тёмные в [data-theme='dark']).
 * «Как в системе» разрешается в light/dark и следит за сменой темы системы.
 * Без light-dark()/color-scheme: их переключение на лету в iOS Safari ненадёжно.
 */
function useTheme(): void {
  const theme = useDeviceStore((s) => s.theme)
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      void setNativeAppearance(dark ? 'dark' : 'light')
      // Строка состояния и панель браузера — цветом фона текущей темы.
      const background = getComputedStyle(document.body).backgroundColor
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
        meta.content = background
      })
    }
    apply()
    if (theme !== 'system') return
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
}

/** Масштаб текста устройства → data-text-scale на <html> (100% / 115% / 130% / 150%). */
function useTextScale(): void {
  const textScale = useDeviceStore((s) => s.textScale)
  useEffect(() => {
    if (textScale === 100) delete document.documentElement.dataset.textScale
    else document.documentElement.dataset.textScale = String(textScale)
  }, [textScale])
}

/** Время суток → data-daypart (цвет живого фона). Обновляется при возвращении в приложение и раз в 10 минут. */
function useDaypart(): void {
  useEffect(() => {
    const apply = () => {
      document.documentElement.dataset.daypart = daypartOf(currentHour())
    }
    apply()
    const onVisible = () => {
      if (document.visibilityState === 'visible') apply()
    }
    const timer = setInterval(apply, 10 * 60 * 1000)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
}

/** Каркас с таб-баром и общей шторкой «+». Фон уменьшается, когда шторка открыта (SPEC). */
function Shell() {
  const onboarded = useProfileStore((s) => s.profile.onboarded)
  const hasCoachInbox = useHasCoachInbox()
  if (!onboarded) return <Navigate to="/onboarding" replace />

  return (
    <div className="relative h-full overflow-hidden">
      <div className="h-full">
        <Outlet />
      </div>
      <TabBar tabs={mainTabs} hasCoachInbox={hasCoachInbox} />
      <CreateHubSheet />
      <ChatHubSheet />
    </div>
  )
}

/** «Путь» теперь внутри «Плана»: старые ссылки ведут в нужный раздел, ?goal= и ?habit= сохраняются. */
function PathRedirect() {
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  const deepLink = params.has('goal') || params.has('habit')
  return <Navigate to={deepLink ? `/plan${search}` : '/plan?tab=goals'} replace />
}

/** Вложенный экран стека: свайп назад от левого края. */
function Stacked({ fallback, children }: { fallback: string; children: ReactNode }) {
  return <EdgeSwipe fallback={fallback}>{children}</EdgeSwipe>
}

function RouteView({ routeKey, location }: { routeKey: string; location: ReturnType<typeof useLocation> }) {
  const isTab = routeKey === 'tabs'
  const [fixedLocation] = useState(location)
  const activeLocation = isTab ? location : fixedLocation

  return (
    <Suspense fallback={<AppLoading />}>
      <Routes location={activeLocation}>
        <Route element={<Shell />}>
          <Route index element={<Navigate to="/today" replace />} />
          <Route path="today" element={<TodayScreen />} />
          <Route path="plan" element={<PlanScreen />} />
          <Route path="path" element={<PathRedirect />} />
          <Route path="journal" element={<JournalScreen />} />
          <Route path="recovery" element={<RecoveryScreen />} />
          <Route path="skills" element={<Navigate to="/plan?tab=skills" replace />} />
        </Route>
        <Route path="chat" element={<Stacked fallback="/today"><ChatScreen /></Stacked>} />
        <Route path="profile" element={<Stacked fallback="/today"><ProfileScreen /></Stacked>} />
        <Route path="progress" element={<Stacked fallback="/profile"><ProgressScreen /></Stacked>} />
        <Route path="habit/new" element={<Stacked fallback="/today"><HabitBuilderScreen /></Stacked>} />
        <Route path="skill/new" element={<Stacked fallback="/plan?tab=skills"><SkillBuilderScreen /></Stacked>} />
        <Route path="skill/:id" element={<Stacked fallback="/plan?tab=skills"><SkillScreen /></Stacked>} />
        <Route path="skill/:id/session" element={<Stacked fallback="/plan?tab=skills"><SessionScreen /></Stacked>} />
        <Route path="sos" element={<Stacked fallback="/recovery"><SosScreen /></Stacked>} />
        <Route path="plan/recovery" element={<Navigate to="/recovery" replace />} />
        <Route path="onboarding" element={<Stacked fallback="/onboarding"><OnboardingScreen /></Stacked>} />
        <Route path="*" element={<Navigate to="/today" replace />} />
      </Routes>
    </Suspense>
  )
}

/**
 * Маршруты со сдвигом как в iOS: вперёд — новый экран въезжает справа,
 * назад (кнопка, свайп, жест системы) — уезжает вправо.
 */
function AnimatedRoutes() {
  const location = useLocation()
  const navigate = useNavigate()
  const navType = useNavigationType()
  const m = useMotion()

  useNativeNotificationActions(navigate)

  useEffect(() => {
    let active = true
    void peekPendingNativeRoute().then((route) => {
      if (!active || !route) return
      void consumePendingNativeRoute()
      if (route !== '/sos' || !useAppLockStore.getState().emergencySosOpen) {
        navigate(route, { state: { shortcut: true } })
      }
    })
    const unsubscribe = subscribeNativeShortcuts((route) => {
      const lock = useAppLockStore.getState()
      if (route === '/sos' && (lock.locked || lock.enabled && lock.backgroundedAt !== null)) {
        lock.noteForeground()
        if (useAppLockStore.getState().locked) return lock.openEmergencySos()
      }
      navigate(route, { state: { shortcut: true } })
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [navigate])
  // Назад: системный жест/кнопка (POP) или переход «вернуться» после сохранения (state.dir = 'back').
  const isBack = navType === 'POP' || (location.state as { dir?: string } | null)?.dir === 'back'
  const direction = isBack ? -1 : 1
  const key = isTabPath(location.pathname) ? 'tabs' : location.pathname
  const sheetOpen = useSheetDepth() > 0

  // Обновление ставится только на вкладках — мастер и сессия не прерываются перезагрузкой.
  useEffect(() => {
    setUpdateGuard(() => !sheetOpen && isTabPath(window.location.pathname))
    return () => setUpdateGuard(() => false)
  }, [sheetOpen])
  useEffect(() => {
    maybeApplyUpdate()
  }, [location.pathname, sheetOpen])

  return (
    // Под любой открытой шторкой экран чуть уменьшается, сдвигается вглубь и скругляется, как в iOS 26 (SPEC).
    <motion.div
      className={['relative h-full overflow-hidden bg-background transition-[border-radius] duration-300', sheetOpen ? 'rounded-card' : ''].join(' ')}
      animate={{ scale: sheetOpen ? backdropScale : 1, y: sheetOpen && !m.reduced ? 6 : 0 }}
      transition={m.spring}
    >
      <AnimatePresence initial={false} custom={direction}>
        <motion.div
          key={key}
          custom={direction}
          variants={m.stack}
          initial="enter"
          animate="center"
          exit="exit"
          transition={m.spring}
          className="ambient absolute inset-0"
        >
          <RouteView routeKey={key} location={location} />
        </motion.div>
      </AnimatePresence>
    </motion.div>
  )
}

export function App() {
  const [showSplash, setShowSplash] = useState(
    () => !(typeof window !== 'undefined' && window.location.pathname === '/sos'),
  )
  const [shortcutReady, setShortcutReady] = useState(false)
  const [ready, setReady] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const session = useSyncStore((s) => s.session)
  useTheme()
  useTextScale()
  useDaypart()
  useVisualViewportCssVars()
  useAppBadge()
  useAppLockLifecycle()
  useReminderScheduler(ready && Boolean(session))
  useSyncScheduler(ready)
  useDayRollover(ready)

  useEffect(() => {
    let active = true
    void peekPendingNativeRoute().then((route) => {
      if (!active) return
      if (route) setShowSplash(false)
      if (route === '/sos' && useAppLockStore.getState().locked) {
        useAppLockStore.getState().openEmergencySos()
        void consumePendingNativeRoute()
      }
      setShortcutReady(true)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    setLoadFailed(false)
    void initStores().then(() => {
      if (!active) return
      setReady(true)
      preloadScreens()
    }).catch(() => {
      if (active) setLoadFailed(true)
    })
    return () => { active = false }
  }, [attempt])

  return (
    <SheetDepthProvider>
      {shortcutReady && showSplash && <Splash onDone={() => setShowSplash(false)} />}
      <ToastHost />
      <Confetti />
      {ready && shortcutReady ? (
        session ? (
          <AppErrorBoundary>
            <BrowserRouter>
              <CoachProvider>
                <AnimatedRoutes />
              </CoachProvider>
            </BrowserRouter>
          </AppErrorBoundary>
        ) : (
          <AuthGate />
        )
      ) : loadFailed ? <AppFailure startup onRetry={() => setAttempt((value) => value + 1)} /> : <AppLoading />}
      {shortcutReady && <AppLockGate />}
    </SheetDepthProvider>
  )
}
