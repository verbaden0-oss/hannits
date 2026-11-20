import { useState, type ReactNode } from 'react'
import { BarChart3, CalendarCheck, Plus, Route, Sun, User } from 'lucide-react'
import './theme.css'

const root = '/__mockup/preview/stride-path-plan/'
const tabs = [
  { key: 'today', title: 'Сегодня', Icon: Sun, href: null },
  { key: 'path', title: 'Путь', Icon: Route, href: `${root}PathByGoal` },
  { key: 'plan', title: 'План', Icon: CalendarCheck, href: `${root}PlanByGoal` },
  { key: 'progress', title: 'Прогресс', Icon: BarChart3, href: null },
  { key: 'profile', title: 'Профиль', Icon: User, href: null },
] as const

export function Shell({ active, children }: { active: 'path' | 'plan'; children: ReactNode }) {
  const [message, setMessage] = useState('')
  return (
    <div className="sp-demo">
      <div className="sp-scroll">{children}</div>
      {message && <button className="sp-notice" role="status" onClick={() => setMessage('')}>{message}</button>}
      <nav className="sp-tabbar" aria-label="Основная навигация">
        {tabs.map(({ key, title, Icon, href }) => href ? (
          <a key={key} href={href} aria-current={key === active ? 'page' : undefined}>
            <Icon size={22} strokeWidth={key === active ? 2.2 : 1.8} /><span>{title}</span>
          </a>
        ) : (
          <button key={key} onClick={() => setMessage('В этом макете доступны «Путь» и «План»')}>
            <Icon size={22} strokeWidth={1.8} /><span>{title}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}

export function AddIcon({ onClick, label = 'Добавить' }: { onClick: () => void; label?: string }) {
  return <button className="sp-icon-button" aria-label={label} onClick={onClick}><Plus size={23} /></button>
}
