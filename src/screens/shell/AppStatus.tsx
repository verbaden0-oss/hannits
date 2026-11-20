import { Component, type ReactNode } from 'react'
import { ru } from '../../content/ru'
import { Button, Card } from '../../design/components'

export function AppLoading() {
  return (
    <div role="status" aria-live="polite" className="ambient flex h-full items-center justify-center px-2 text-body text-label-secondary">
      {ru.common.loading}
    </div>
  )
}

export function AppFailure({ startup = false, onRetry }: { startup?: boolean; onRetry: () => void }) {
  return (
    <main className="ambient flex h-full items-center justify-center overflow-y-auto px-2 py-3 pt-safe">
      <Card className="my-auto flex max-w-lg flex-col gap-2">
        <h1 className="text-title font-bold">{startup ? ru.common.loadError : ru.common.screenError}</h1>
        <p role="alert" className="text-body text-label-secondary">{startup ? ru.common.loadErrorHint : ru.common.screenErrorHint}</p>
        <Button onClick={onRetry}>{startup ? ru.common.retry : ru.common.reload}</Button>
      </Card>
    </main>
  )
}

/** A failed lazy chunk or render must not replace the entire app with a blank screen. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed
      ? <AppFailure onRetry={() => window.location.reload()} />
      : this.props.children
  }
}
