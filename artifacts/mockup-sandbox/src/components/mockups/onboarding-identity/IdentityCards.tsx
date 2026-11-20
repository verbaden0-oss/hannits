import { useState, type KeyboardEvent } from 'react'
import './_group.css'
import './identity.css'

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

export function IdentityCards() {
  const [identity, setIdentity] = useState('')
  const [feedback, setFeedback] = useState('')
  const isPreset = identities.includes(identity)
  const customValue = isPreset ? '' : identity

  function choose(value: string) {
    setIdentity(value)
    setFeedback('')
  }

  function onOptionKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const delta = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1
    const next = (currentIndex + delta + identities.length) % identities.length
    choose(identities[next])
    document.getElementById(`identity-choice-${next}`)?.focus()
  }

  return (
    <div className="identity-variant">
      <header className="variant-progress-wrap">
        <span className="variant-back-space" aria-hidden="true" />
        <div className="variant-progress-track" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={1} aria-label="Шаг 1 из 4">
          <span />
        </div>
        <span className="variant-step">1/4</span>
      </header>

      <main className="variant-main">
        <section className="variant-intro">
          <h1>Кем хочешь стать?</h1>
          <p>Привычки держатся на том, кем ты себя считаешь. Выбери одно — потом можно поменять.</p>
        </section>

        <section className="variant-choices" aria-label="Выбор идентичности">
          <fieldset className="variant-preset-group">
            <legend className="sr-only">Кем хочешь стать?</legend>
            <div className="variant-choice-grid" role="radiogroup" aria-label="Кем хочешь стать?">
              {identities.map((text, index) => {
                const checked = identity === text
                return (
                  <button
                    id={`identity-choice-${index}`}
                    key={text}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    onClick={() => choose(text)}
                    onKeyDown={(event) => onOptionKeyDown(event, index)}
                    className={`variant-choice ${checked ? 'selected' : ''}`}
                  >
                    <span className="variant-choice-copy">{text}</span>
                    <span className="variant-radio" aria-hidden="true">{checked && <i />}</span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <label className={`variant-custom ${customValue ? 'has-value' : ''}`}>
            <span className="variant-custom-mark" aria-hidden="true">＋</span>
            <input
              aria-label="Я человек, который…"
              value={customValue}
              onChange={(event) => choose(event.target.value)}
              placeholder="Я человек, который…"
              autoComplete="off"
            />
          </label>
        </section>
      </main>

      <footer className="variant-footer">
        {feedback && <p className="variant-feedback" role="status">{feedback}</p>}
        <button type="button" className="variant-login" onClick={() => setFeedback('Вход доступен в полном приложении Stride.')}>Уже пользуешься Stride? Войти</button>
        <button type="button" className="variant-next" disabled={!identity.trim()} onClick={() => setFeedback('Шаг 1 готов. В этом локальном предпросмотре следующий шаг не сохраняется.')}>Далее</button>
      </footer>
    </div>
  )
}
