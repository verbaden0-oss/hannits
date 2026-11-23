import { ru } from '../../content/ru'
import { Button, Card, Toggle } from '../../design/components'
import { useTelegramNotifications } from '../../state/telegram'

function errorText(code: string): string {
  if (code === 'auth-required') return ru.telegram.authRequired
  if (code === 'bot-unavailable') return ru.telegram.botUnavailable
  if (code === 'server-unavailable') return ru.telegram.serverUnavailable
  if (code === 'bot-blocked') return ru.telegram.blocked
  if (code === 'rate-limited') return ru.telegram.rateLimited
  if (code === 'invalid-settings') return ru.telegram.invalidSettings
  if (code === 'delivery-uncertain') return ru.telegram.uncertain
  if (code === 'link-expired') return ru.telegram.expired
  if (code === 'sync-required') return ru.telegram.syncRequired
  return ru.telegram.genericError
}

export function TelegramPanel({ active }: { active: boolean }) {
  const model = useTelegramNotifications(active)
  const connected = model.status?.connected && model.status.state === 'linked'
  return (
    <section className="flex flex-col gap-1">
      <h3 className="px-1 text-caption font-semibold uppercase text-label-secondary">{ru.telegram.title}</h3>
      <Card padding={2} className="flex flex-col gap-1.5">
        <p className="text-body font-semibold">{ru.telegram.hint}</p>
        {!model.signedIn ? <p className="text-caption text-label-secondary">{ru.telegram.signedOut}</p> : (
          <>
            <p className="text-caption text-label-secondary" role="status">{model.status
              ? connected ? ru.telegram.connected : ru.telegram.disconnected
              : model.error ? ru.telegram.serverUnavailable : ru.telegram.loading}</p>
            <fieldset disabled={model.busy || !model.status || Boolean(model.link)} className="flex min-w-0 flex-col gap-1.5">
              <Toggle checked={model.settings.habits} onChange={(habits) => model.setSettings({ ...model.settings, habits })} label={ru.telegram.habits}>{ru.telegram.habits}</Toggle>
              <Toggle checked={model.settings.tasks} onChange={(tasks) => model.setSettings({ ...model.settings, tasks })} label={ru.telegram.tasks}>{ru.telegram.tasks}</Toggle>
              <Toggle checked={model.settings.daily} onChange={(daily) => model.setSettings({ ...model.settings, daily })} label={ru.telegram.daily}>{ru.telegram.daily}</Toggle>
              <Toggle checked={model.settings.commands} onChange={(commands) => model.setSettings({ ...model.settings, commands })} label={ru.telegram.commandsLabel}>{ru.telegram.commandsLabel}</Toggle>
              <p className="text-caption text-label-secondary">{ru.telegram.commandsHint}</p>
              {model.settings.daily && <label className="flex flex-col gap-0.5">
                <span className="text-caption text-label-secondary">{ru.telegram.dailyTime}</span>
                <input type="time" className="field bg-background" value={model.settings.dailyTime} onChange={(e) => model.setSettings({ ...model.settings, dailyTime: e.target.value })} />
              </label>}
              <label className="flex min-w-0 flex-col gap-0.5">
                <span className="text-caption text-label-secondary">{ru.telegram.timezone}</span>
                <input className="field min-w-0 bg-background" value={model.settings.timezone} onChange={(e) => model.setSettings({ ...model.settings, timezone: e.target.value })} autoComplete="off" spellCheck={false} />
              </label>
              <p className="text-caption text-label-secondary">{ru.telegram.timezoneHint}</p>
              <Button disabled={model.busy} onClick={() => void (connected ? model.save() : model.connect())}>{connected ? ru.telegram.save : ru.telegram.connect}</Button>
            </fieldset>
            {model.link && <div className="flex flex-col gap-1">
              <a href={model.link.link} target="_blank" rel="noopener noreferrer" className="touch flex items-center justify-center rounded-button bg-accent px-2 py-1 text-body font-semibold text-on-accent">{ru.telegram.openBot}</a>
              <p className="text-caption text-label-secondary">{ru.telegram.confirm}</p>
            </div>}
            {connected && <Button variant="secondary" disabled={model.busy} onClick={() => void model.test()}>{ru.telegram.test}</Button>}
            <Button variant="ghost" disabled={model.busy} onClick={() => void model.refresh()}>{ru.telegram.refresh}</Button>
            {model.status?.connected && <Button variant="ghost" disabled={model.busy} onClick={() => void model.disconnect()}>{ru.telegram.disconnect}</Button>}
            {(model.error || model.status?.error) && <p role="alert" className="text-caption text-warning">{errorText(model.error ?? model.status?.error ?? '')}</p>}
            {model.notice && <p role="status" className="text-caption text-success">{model.notice === 'tested' ? ru.telegram.tested : ru.telegram.saved}</p>}
            <p className="text-caption text-label-secondary">{ru.telegram.privacy}</p>
            <section className="flex min-w-0 flex-col gap-1" aria-label={ru.telegram.historyTitle}>
              <h4 className="text-body font-semibold">{ru.telegram.historyTitle}</h4>
              <p className="text-caption text-label-secondary">{ru.telegram.historyHint}</p>
              {model.historyError ? <p role="alert" className="text-caption text-warning">{ru.telegram.historyError}</p>
                : !model.history ? <p className="text-caption text-label-secondary">{ru.telegram.historyLoading}</p>
                : model.history.items.length === 0 ? <p className="text-caption text-label-secondary">{ru.telegram.historyEmpty}</p>
                : <ol className="flex min-w-0 flex-col gap-1.5">
                  {model.history.items.map((item, index) => (
                    <li key={`${item.at}-${index}`} className="flex min-w-0 flex-col gap-0.5 text-caption">
                      <p className="font-semibold">{ru.telegram.historyKinds[item.kind]}</p>
                      <p className={item.state === 'sent' ? 'text-success' : 'text-label-secondary'}>{ru.telegram.historyStates[item.state]}</p>
                      <p className="text-label-secondary">
                        <time dateTime={new Date(item.at).toISOString()}>{new Date(item.at).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })}</time>
                        {' · '}{ru.telegram.historyAttempts(item.attempts)}
                      </p>
                    </li>
                  ))}
                </ol>}
            </section>
          </>
        )}
      </Card>
    </section>
  )
}
