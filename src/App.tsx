import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { BookOpen, GraduationCap, ListTodo, PenLine, Target } from 'lucide-react'
import { EdgeSwipe, Icon, Sheet, TabBar, mainTabs } from './design/components'
import { Confetti } from './screens/shell/Confetti'
import { ToastHost } from './screens/shell/ToastHost'
import { backdropScale, useMotion } from './design/motion'
import { OPEN_ADD_EVENT, type AddSheetOptions } from './design/navigation'
import { SheetDepthProvider, useSheetDepth } from './design/sheetDepth'
import { maybeApplyUpdate, setUpdateGuard } from './pwa'
import { ru } from './content/ru'
import { Splash, splashSeenToday } from './screens/splash'
import { initStride } from './db/seed'
import { useHabitStore } from './state/habits'
import { useSkillStore } from './state/skills'
import { useProfileStore } from './state/profile'
import { useTaskStore } from './state/tasks'
import { useGoalStore } from './state/goals'
import { useRecoveryStore } from './state/recovery'
import { useReminderScheduler } from './state/reminders'
import { useSyncScheduler } from './state/sync'
import { useDeviceStore } from './state/device'
import { useAppBadge } from './state/badge'
import { loadCatalog } from './state/catalog'
import { currentHour } from './engine/dates'
import { daypartOf } from './engine/daypart'
import { TodayScreen } from './screens/today'
import { PathScreen } from './screens/path'
import { PlanScreen } from './screens/plan'
import { ProgressScreen } from './screens/progress'
import { ProfileScreen } from './screens/profile'

/**
 * Код-сплит: вкладки в основном бандле (мгновенные переходы без черного экрана),
 * визарды и экраны деталей — отдельными чанками с предзагрузкой.
 */
const loaders = {
  habitBuilder: () => import('./screens/builder-habit').then((m) => ({ default: m.HabitBuilderScreen })),
  skillBuilder: () => import('./screens/builder-skill').then((m) => ({ default: m.SkillBuilderScreen })),
  skill: () => import('./screens/skills/SkillScreen').then((m) => ({ default: m.SkillScreen })),
  session: () => import('./screens/session').then((m) => ({ default: m.SessionScreen })),
  onboarding: () => import('./screens/onboarding').then((m) => ({ default: m.OnboardingScreen })),
  sos: () => import('./screens/sos').then((m) => ({ default: m.SosScreen })),
  recovery: () => import('./screens/plan/RecoveryScreen').then((m) => ({ default: m.RecoveryScreen })),
}
const HabitBuilderScreen = lazy(loaders.habitBuilder)
const SkillBuilderScreen = lazy(loaders.skillBuilder)
const SkillScreen = lazy(loaders.skill)
const SessionScreen = lazy(loaders.session)
const OnboardingScreen = lazy(loaders.onboarding)
const SosScreen = lazy(loaders.sos)
const RecoveryScreen = lazy(loaders.recovery)

function preloadScreens(): void {
  const run = () => {
    Object.values(loaders).forEach((load) => void load().catch(() => undefined))
    void loadCatalog().catch(() => undefined)
  }
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 3000 })
  else setTimeout(run, 1500)
}

let initPromise: Promise<void> | null = null

/** Первый запуск: каталог в базу, persist и загрузка хранилищ. Один раз даже при двойном вызове эффекта. */
function initStores(): Promise<void> {
  initPromise ??= loadAll()
  return initPromise
}

async function loadAll(): Promise<void> {
  await initStride()
  await Promise.all([
    useHabitStore.getState().load(),
    useSkillStore.getState().load(),
    useProfileStore.getState().load(),
    useTaskStore.getState().load(),
    useGoalStore.getState().load(),
    useRecoveryStore.getState().load(),
  ])
  useDeviceStore.getState().adoptLegacyTheme()
}

const TAB_PATHS = ['/', '/today', '/path', '/plan', '/progress', '/profile']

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

function AddOption({ icon, title, hint, onClick }: { icon: LucideIcon; title: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="touch flex items-center gap-2 rounded-button bg-background px-2 py-1 text-left">
      <Icon icon={icon} className="text-accent" />
      <span className="flex flex-col">
        <span className="text-body font-medium">{title}</span>
        <span className="text-caption text-label-secondary">{hint}</span>
      </span>
    </button>
  )
}

/** Каркас с таб-баром и шторкой «+». Фон уменьшается, когда шторка открыта (SPEC). */
function Shell() {
  const [addOpen, setAddOpen] = useState(false)
  const [addOptions, setAddOptions] = useState<AddSheetOptions>({})
  const navigate = useNavigate()
  const onboarded = useProfileStore((s) => s.profile.onboarded)

  // Шапки экранов открывают общую шторку «+» событием — без глобального хранилища.
  useEffect(() => {
    const open = (e: Event) => {
      setAddOptions((e as CustomEvent<AddSheetOptions>).detail ?? {})
      setAddOpen(true)
    }
    window.addEventListener(OPEN_ADD_EVENT, open)
    return () => window.removeEventListener(OPEN_ADD_EVENT, open)
  }, [])

  if (!onboarded) return <Navigate to="/onboarding" replace />

  const go = (path: string, state?: unknown) => {
    setAddOpen(false)
    navigate(path, { state })
  }

  return (
    <div className="relative h-full overflow-hidden">
      <div className="h-full">
        <Outlet />
      </div>
      <TabBar tabs={mainTabs} />
      <Sheet open={addOpen} onClose={() => setAddOpen(false)}>
        <div className="px-2 pb-3 pt-1">
          <h2 className="text-title font-bold">{ru.add.sheetTitle}</h2>
          <div className="mt-2 flex flex-col gap-1">
            <AddOption icon={ListTodo} title={ru.add.task} hint={ru.add.taskHint} onClick={() => go('/plan', { create: 'task', date: addOptions.date })} />
            <AddOption icon={Target} title={ru.add.goal} hint={ru.add.goalHint} onClick={() => go('/plan', { create: 'goal', date: addOptions.date })} />
            <AddOption icon={BookOpen} title={ru.add.fromCatalog} hint={ru.add.fromCatalogHint} onClick={() => go('/habit/new', { source: 'catalog' })} />
            <AddOption icon={PenLine} title={ru.add.custom} hint={ru.add.customHint} onClick={() => go('/habit/new', { source: 'custom' })} />
            <AddOption icon={GraduationCap} title={ru.add.skill} hint={ru.add.skillHint} onClick={() => go('/skill/new')} />
          </div>
        </div>
      </Sheet>
    </div>
  )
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
    <Suspense fallback={<div className="h-full bg-background" />}>
      <Routes location={activeLocation}>
        <Route element={<Shell />}>
          <Route index element={<Navigate to="/today" replace />} />
          <Route path="today" element={<TodayScreen />} />
          <Route path="path" element={<PathScreen />} />
          <Route path="plan" element={<PlanScreen />} />
          <Route path="skills" element={<Navigate to="/path" replace />} />
          <Route path="progress" element={<ProgressScreen />} />
          <Route path="profile" element={<ProfileScreen />} />
        </Route>
        <Route path="habit/new" element={<Stacked fallback="/today"><HabitBuilderScreen /></Stacked>} />
        <Route path="skill/new" element={<Stacked fallback="/path"><SkillBuilderScreen /></Stacked>} />
        <Route path="skill/:id" element={<Stacked fallback="/path"><SkillScreen /></Stacked>} />
        <Route path="skill/:id/session" element={<Stacked fallback="/path"><SessionScreen /></Stacked>} />
        <Route path="sos" element={<Stacked fallback="/today"><SosScreen /></Stacked>} />
        <Route path="plan/recovery" element={<Stacked fallback="/plan"><RecoveryScreen /></Stacked>} />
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
  const navType = useNavigationType()
  const m = useMotion()
  // Назад: системный жест/кнопка (POP) или переход «вернуться» после сохранения (state.dir = 'back').
  const isBack = navType === 'POP' || (location.state as { dir?: string } | null)?.dir === 'back'
  const direction = isBack ? -1 : 1
  const key = isTabPath(location.pathname) ? 'tabs' : location.pathname
  const sheetOpen = useSheetDepth() > 0

  // Обновление ставится только на вкладках — мастер и сессия не прерываются перезагрузкой.
  useEffect(() => {
    setUpdateGuard(() => isTabPath(window.location.pathname))
  }, [])
  useEffect(() => {
    maybeApplyUpdate()
  }, [location.pathname])

  return (
    // Под любой открытой шторкой экран чуть уменьшается и скругляется, как в iOS (SPEC).
    <motion.div
      className={['relative h-full overflow-hidden bg-background transition-[border-radius] duration-300', sheetOpen ? 'rounded-card' : ''].join(' ')}
      animate={{ scale: sheetOpen ? backdropScale : 1 }}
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
  const [showSplash, setShowSplash] = useState(() => !splashSeenToday())
  const [ready, setReady] = useState(false)
  useTheme()
  useDaypart()
  useAppBadge()
  useReminderScheduler(ready)
  useSyncScheduler(ready)

  useEffect(() => {
    void initStores().then(() => {
      setReady(true)
      preloadScreens()
    })
  }, [])

  return (
    <SheetDepthProvider>
      <AnimatePresence>
        {showSplash && (
          <motion.div key="splash" className="fixed inset-0 z-[60]" exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
            <Splash onDone={() => setShowSplash(false)} />
          </motion.div>
        )}
      </AnimatePresence>
      <ToastHost />
      <Confetti />
      {ready && (
        <BrowserRouter>
          <AnimatedRoutes />
        </BrowserRouter>
      )}
    </SheetDepthProvider>
  )
}
