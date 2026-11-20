import { useState } from 'react'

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

const shortNames = ['Движение', 'Чтение', 'Сон', 'Спокойствие', 'Любопытство', 'Творчество', 'Порядок', 'Деньги']
const motifs = ['↗', '⌑', '☾', '≈', '✳', '⌁', '▤', '◉']

export function IdentityCompass() {
  const [active, setActive] = useState(0)
  const [identity, setIdentity] = useState('')
  const [customOpen, setCustomOpen] = useState(false)
  const [custom, setCustom] = useState('')
  const [feedback, setFeedback] = useState('')
  const activeIdentity = identities[active]
  const isChosen = identity === activeIdentity

  function move(step: number) {
    setActive((current) => (current + step + identities.length) % identities.length)
    setFeedback('')
  }

  function chooseCurrent() {
    setIdentity(activeIdentity)
    setCustomOpen(false)
    setFeedback('Хороший выбор. Его всегда можно будет изменить.')
  }

  function updateCustom(value: string) {
    setCustom(value)
    setIdentity(value.trim() ? value : '')
    setFeedback('')
  }

  return (
    <div className="compass-shell">
      <style>{`
        .compass-shell {
          --paper:#f5f0e7; --ink:#242b27; --muted:#72766e; --line:#d9d5cb;
          --rust:#b75138; --sage:#87927d; --card:#fffdf8;
          min-height:100dvh; height:100dvh; overflow:auto; display:flex; flex-direction:column;
          color:var(--ink); background:var(--paper);
          font-family:'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif;
          -webkit-font-smoothing:antialiased;
        }
        .compass-shell * { box-sizing:border-box; }
        .compass-top {
          width:min(100%,1120px); margin:0 auto; padding:24px 34px 0; display:flex;
          align-items:center; justify-content:space-between; gap:24px;
          font-family:ui-sans-serif,system-ui,sans-serif;
        }
        .compass-brand { display:flex; align-items:center; gap:10px; font-size:12px; font-weight:750; letter-spacing:.15em; text-transform:uppercase; }
        .compass-mark { width:28px; height:28px; display:grid; place-items:center; border:1px solid var(--ink); border-radius:50%; font-family:Georgia,serif; font-size:17px; }
        .compass-step { color:var(--muted); font-size:11px; letter-spacing:.16em; text-transform:uppercase; }
        .compass-progress { width:min(100%,1120px); height:1px; margin:21px auto 0; padding:0 34px; background:linear-gradient(to right,var(--rust) 25%,var(--line) 25%); background-clip:content-box; }
        .compass-main { width:min(100%,1120px); flex:1; margin:0 auto; padding:clamp(28px,6vh,68px) 34px 25px; display:grid; grid-template-columns:minmax(230px,.76fr) minmax(0,1.24fr); gap:clamp(46px,9vw,130px); align-items:center; }
        .compass-intro { align-self:center; }
        .compass-eyebrow { margin:0 0 16px; color:var(--rust); font-family:ui-sans-serif,system-ui,sans-serif; font-size:10px; font-weight:750; letter-spacing:.18em; text-transform:uppercase; }
        .compass-intro h1 { max-width:400px; margin:0; font-size:clamp(42px,5vw,66px); font-weight:400; line-height:.99; letter-spacing:-.055em; }
        .compass-intro h1 em { color:var(--rust); font-weight:400; }
        .compass-intro p { max-width:320px; margin:22px 0 0; color:#666a62; font-family:ui-sans-serif,system-ui,sans-serif; font-size:14px; line-height:1.7; }
        .compass-stage { min-width:0; }
        .compass-card {
          position:relative; min-height:clamp(300px,43vh,420px); overflow:hidden; display:flex;
          flex-direction:column; justify-content:space-between; padding:clamp(25px,4vw,47px);
          border:1px solid #e5e0d5; border-radius:4px; background:var(--card);
          box-shadow:0 22px 55px rgba(65,57,42,.08);
        }
        .compass-card:after { content:""; position:absolute; width:270px; height:270px; right:-92px; top:-94px; border:1px solid rgba(135,146,125,.2); border-radius:50%; box-shadow:0 0 0 22px rgba(135,146,125,.045),0 0 0 50px rgba(135,146,125,.035); pointer-events:none; }
        .compass-card-kicker { position:relative; z-index:1; display:flex; justify-content:space-between; align-items:center; font-family:ui-sans-serif,system-ui,sans-serif; color:var(--muted); font-size:10px; letter-spacing:.13em; text-transform:uppercase; }
        .compass-card-kicker b { color:var(--rust); font-weight:700; }
        .compass-card-content { position:relative; z-index:1; max-width:570px; padding:35px 0 30px; }
        .compass-motif { display:block; margin-bottom:22px; color:var(--sage); font-size:38px; line-height:1; }
        .compass-statement { margin:0; font-size:clamp(31px,4vw,48px); line-height:1.12; letter-spacing:-.035em; }
        .compass-statement strong { color:var(--rust); font-weight:400; }
        .compass-card-bottom { position:relative; z-index:1; display:flex; justify-content:space-between; align-items:center; gap:20px; }
        .compass-nav { display:flex; align-items:center; gap:8px; }
        .compass-arrow { width:42px; height:42px; display:grid; place-items:center; border:1px solid var(--line); border-radius:50%; color:var(--ink); background:transparent; font:20px/1 Georgia,serif; cursor:pointer; transition:background .18s ease,transform .18s ease; }
        .compass-arrow:hover { background:#f2eee5; transform:translateY(-1px); }
        .compass-count { min-width:54px; color:var(--muted); text-align:center; font-family:ui-sans-serif,system-ui,sans-serif; font-size:11px; font-variant-numeric:tabular-nums; letter-spacing:.08em; }
        .compass-select { min-height:48px; padding:0 20px; border:0; border-radius:2px; color:#fffaf2; background:var(--ink); font-family:ui-sans-serif,system-ui,sans-serif; font-size:12px; font-weight:700; letter-spacing:.035em; cursor:pointer; transition:background .18s ease,transform .18s ease; }
        .compass-select:hover { background:var(--rust); transform:translateY(-1px); }
        .compass-select.is-selected { color:var(--ink); background:#e9eee4; }
        .compass-trail { display:flex; justify-content:center; gap:0; padding:20px 0 0; }
        .compass-dot { position:relative; width:36px; height:28px; display:grid; place-items:center; border:0; color:#98988e; background:transparent; cursor:pointer; }
        .compass-dot:before { content:""; position:absolute; width:5px; height:5px; border:1px solid #aaa99e; border-radius:50%; background:var(--paper); transition:transform .18s ease,background .18s ease; }
        .compass-dot.active:before { width:8px; height:8px; border-color:var(--rust); background:var(--rust); transform:scale(1.05); }
        .compass-dot.chosen:after { content:""; position:absolute; top:18px; width:3px; height:3px; border-radius:50%; background:var(--sage); }
        .compass-dot span { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0); }
        .compass-custom-wrap { padding-top:19px; text-align:center; }
        .compass-custom-trigger { padding:7px 0; border:0; border-bottom:1px solid var(--line); color:#666a62; background:transparent; font-family:ui-sans-serif,system-ui,sans-serif; font-size:12px; cursor:pointer; }
        .compass-custom-trigger:hover { color:var(--rust); border-color:var(--rust); }
        .compass-custom-input { width:min(100%,440px); height:48px; margin-top:11px; padding:0 15px; border:1px solid var(--line); border-radius:2px; outline:none; color:var(--ink); background:var(--card); font-family:ui-sans-serif,system-ui,sans-serif; font-size:14px; }
        .compass-custom-input:focus { border-color:var(--rust); box-shadow:0 0 0 2px rgba(183,81,56,.12); }
        .compass-footer { width:min(100%,1120px); margin:0 auto; padding:14px 34px max(20px,env(safe-area-inset-bottom)); display:grid; grid-template-columns:1fr auto 1fr; align-items:center; gap:12px; font-family:ui-sans-serif,system-ui,sans-serif; }
        .compass-login { justify-self:start; border:0; color:#666a62; background:transparent; font-size:12px; cursor:pointer; }
        .compass-login:hover { color:var(--rust); }
        .compass-feedback { margin:0; color:var(--sage); text-align:center; font-size:11px; line-height:1.4; }
        .compass-next { justify-self:end; min-width:152px; min-height:48px; padding:0 21px; border:1px solid var(--rust); color:#fffaf2; background:var(--rust); font-size:12px; font-weight:700; letter-spacing:.03em; cursor:pointer; }
        .compass-next:disabled { border-color:#d7d1c6; color:#9a978e; background:#e6e2d9; cursor:not-allowed; }
        .compass-shell button:focus-visible { outline:2px solid var(--rust); outline-offset:3px; }
        @media(max-width:760px) {
          .compass-top { padding:18px 20px 0; }
          .compass-progress { margin-top:16px; padding:0 20px; }
          .compass-main { display:flex; flex-direction:column; align-items:stretch; gap:25px; padding:34px 20px 20px; }
          .compass-intro h1 { max-width:430px; font-size:clamp(41px,11vw,58px); }
          .compass-intro p { margin-top:12px; font-size:13px; }
          .compass-eyebrow { margin-bottom:11px; }
          .compass-card { min-height:310px; padding:23px 22px; }
          .compass-card-content { padding:24px 0; }
          .compass-statement { font-size:clamp(30px,8vw,42px); }
          .compass-card-bottom { gap:10px; }
          .compass-select { min-height:46px; padding:0 13px; font-size:11px; }
          .compass-trail { padding-top:14px; }
          .compass-dot { width:30px; }
          .compass-footer { grid-template-columns:1fr auto; padding:10px 20px max(14px,env(safe-area-inset-bottom)); }
          .compass-feedback { grid-column:1/-1; grid-row:1; min-height:15px; text-align:left; }
          .compass-login { grid-column:1; grid-row:2; padding-left:0; }
          .compass-next { grid-column:2; grid-row:2; min-width:126px; }
        }
        @media(max-width:380px) {
          .compass-main { padding-right:15px; padding-left:15px; }
          .compass-footer { padding-right:15px; padding-left:15px; }
          .compass-card { min-height:285px; padding:18px; }
          .compass-card-kicker { font-size:9px; }
          .compass-card-bottom { flex-wrap:wrap; }
          .compass-select { flex:1; }
          .compass-dot { width:26px; }
        }
        @media(prefers-reduced-motion:reduce) { .compass-shell *, .compass-shell *:before, .compass-shell *:after { transition:none!important; } }
      `}</style>

      <header className="compass-top">
        <div className="compass-brand"><span className="compass-mark" aria-hidden="true">s</span> Stride</div>
        <div className="compass-step">Начало · 01 / 04</div>
      </header>
      <div className="compass-progress" aria-label="Шаг 1 из 4" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={1} />

      <main className="compass-main">
        <section className="compass-intro">
          <p className="compass-eyebrow">Твоя точка отсчёта</p>
          <h1>Сначала —<br />кем ты <em>становишься.</em></h1>
          <p>Привычки легче приживаются, когда отражают твои представления о себе. Найди фразу, которая откликается.</p>
        </section>

        <section className="compass-stage" aria-label="Идентичность — просмотр по одной">
          <article className="compass-card" aria-live="polite">
            <div className="compass-card-kicker"><span>Возможный ориентир</span><b>{String(active + 1).padStart(2, '0')} / 08</b></div>
            <div className="compass-card-content">
              <span className="compass-motif" aria-hidden="true">{motifs[active]}</span>
              <p className="compass-statement">Я человек, который <strong>{activeIdentity.replace('Я человек, который ', '')}</strong></p>
            </div>
            <div className="compass-card-bottom">
              <div className="compass-nav" aria-label="Перелистывание вариантов">
                <button className="compass-arrow" type="button" aria-label="Предыдущая идентичность" onClick={() => move(-1)}>‹</button>
                <span className="compass-count">{String(active + 1).padStart(2, '0')} — 08</span>
                <button className="compass-arrow" type="button" aria-label="Следующая идентичность" onClick={() => move(1)}>›</button>
              </div>
              <button type="button" className={`compass-select ${isChosen ? 'is-selected' : ''}`} onClick={chooseCurrent}>
                {isChosen ? 'Выбрано ✓' : 'Это про меня'}
              </button>
            </div>
          </article>

          <nav className="compass-trail" aria-label="Все идентичности">
            {identities.map((item, index) => (
              <button
                key={item}
                type="button"
                className={`compass-dot ${active === index ? 'active' : ''} ${identity === item ? 'chosen' : ''}`}
                aria-label={`${shortNames[index]}${active === index ? ', текущий вариант' : ''}`}
                aria-current={active === index ? 'step' : undefined}
                onClick={() => { setActive(index); setFeedback('') }}
              ><span>{shortNames[index]}</span></button>
            ))}
          </nav>

          <div className="compass-custom-wrap">
            <button className="compass-custom-trigger" type="button" onClick={() => { setCustomOpen((open) => !open); setFeedback('') }}>
              {customOpen ? 'Скрыть свой вариант' : 'Не нашёл свою фразу? Напиши её'}
            </button>
            {customOpen && (
              <input
                className="compass-custom-input"
                aria-label="Своя идентичность"
                value={custom}
                onChange={(event) => updateCustom(event.target.value)}
                placeholder="Я человек, который…"
                autoFocus
              />
            )}
          </div>
        </section>
      </main>

      <footer className="compass-footer">
        <button className="compass-login" type="button" onClick={() => setFeedback('Вход доступен в полном приложении Stride.')}>Уже с нами? Войти</button>
        <p className="compass-feedback" role="status">{feedback || (identity ? `Твой выбор: ${identity}` : '')}</p>
        <button className="compass-next" type="button" disabled={!identity.trim()} onClick={() => setFeedback('Шаг 1 готов. В локальном предпросмотре выбор не сохраняется.')}>Продолжить →</button>
      </footer>
    </div>
  )
}
