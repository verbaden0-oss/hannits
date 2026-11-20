import { useState } from 'react'
import '../_group.css'
import '../identity.css'

const identities = [
  'Я человек, который двигается каждый день',
  'Я человек, который читает',
  'Я человек, который высыпается',
  'Я человек, который спокоен',
  'Я человек, который учится новому',
  'Я человек, который творит',
  'Я человек, который держит дела под контролем',
  'Я человек, который бережёт деньги',
]

export function Current() {
  const [identity, setIdentity] = useState('')
  const [feedback, setFeedback] = useState('')
  const customValue = identities.includes(identity) ? '' : identity

  function choose(value: string) {
    setIdentity(value)
    setFeedback('')
  }

  return (
    <div className="identity-current">
      <div className="current-progress">
        <span className="current-progress-spacer" />
        <div className="current-progress-track" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={1} aria-label="Шаг 1 из 4">
          <span />
        </div>
        <span className="current-step">1/4</span>
      </div>
      <main className="current-scroll">
        <div className="current-inner">
          <header className="current-heading">
            <h1>Кем хочешь стать?</h1>
            <p>Привычки держатся на том, кем ты себя считаешь. Выбери одно — потом можно поменять.</p>
          </header>
          <ul className="current-options" role="radiogroup" aria-label="Кем хочешь стать?">
            {identities.map((text) => (
              <li key={text}>
                <button type="button" role="radio" aria-checked={identity === text} onClick={() => choose(text)} className="current-option">
                  <span>{text}</span>
                  {identity === text && <span className="current-selected" aria-hidden="true">✓</span>}
                </button>
              </li>
            ))}
          </ul>
          <label className="current-custom">
            <span className="sr-only">Я человек, который…</span>
            <input aria-label="Я человек, который…" value={customValue} onChange={(event) => choose(event.target.value)} placeholder="Я человек, который…" />
          </label>
          <button type="button" className="current-login" onClick={() => setFeedback('Вход доступен в полном приложении Stride.')}>Уже пользуешься Stride? Войти</button>
        </div>
      </main>
      <footer className="current-footer">
        {feedback && <p className="current-feedback" role="status">{feedback}</p>}
        <button type="button" disabled={!identity.trim()} onClick={() => setFeedback('Шаг 1 готов. В этом локальном предпросмотре следующий шаг не сохраняется.')}>Далее</button>
      </footer>
    </div>
  )
}
