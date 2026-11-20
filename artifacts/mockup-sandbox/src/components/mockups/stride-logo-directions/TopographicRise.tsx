export function TopographicRise() {
  const Mark = ({ size = 88, variant = "color" }: { size?: number; variant?: "color" | "mono" }) => {
    const mono = variant === "mono";
    const ink = mono ? "#F8F4E9" : "#F3EEDF";
    const accent = mono ? "#F8F4E9" : "#D1F06A";
    const line = mono ? "#F8F4E9" : "#B8C0A8";
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" role="img" aria-label="Stride — топографический знак роста">
        <rect x="2" y="2" width="96" height="96" rx="28" fill={mono ? "#262A28" : "#242A26"} />
        <path d="M8 77C19 72 22 61 31 57C40 53 48 57 54 50C61 42 57 33 68 27C76 23 84 25 92 19" stroke={line} strokeWidth="1.25" strokeLinecap="round" opacity=".58" />
        <path d="M8 85C20 81 27 69 35 66C43 63 51 67 60 59C69 51 65 41 75 36C82 32 88 34 94 30" stroke={line} strokeWidth="1.25" strokeLinecap="round" opacity=".78" />
        <path d="M9 68C17 63 20 53 29 48C37 43 44 47 49 40C54 33 51 25 59 20" stroke={line} strokeWidth="1.25" strokeLinecap="round" opacity=".42" />
        <path d="M16 90C27 86 32 80 42 78C52 75 61 79 70 71C78 64 76 56 85 52C89 50 92 50 96 48" stroke={line} strokeWidth="1.25" strokeLinecap="round" opacity=".48" />
        <path d="M19 74C27 69 30 60 38 56C45 52 52 55 58 47C63 41 62 33 70 29C75 26 80 27 85 24" stroke={accent} strokeWidth="3.3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M58 47L70 29L82 23" stroke={accent} strokeWidth="3.3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M76 23H83V30" stroke={accent} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="19" cy="74" r="3.2" fill={accent} />
      </svg>
    );
  };

  return (
    <main className="topo-board">
      <style>{`
        .topo-board, .topo-board * { box-sizing: border-box; }
        .topo-board {
          --paper: #F3F0E6; --ink: #252B27; --quiet: #71766B; --line: #D7D8C9;
          width: 100%; min-height: 760px; padding: 27px 32px 22px; overflow: hidden;
          display: flex; flex-direction: column; gap: 18px; position: relative;
          background: var(--paper); color: var(--ink);
          font-family: 'DM Sans', ui-sans-serif, system-ui, sans-serif;
        }
        .topo-board:before { content:''; position:absolute; inset:0; pointer-events:none; opacity:.18;
          background-image: radial-gradient(#7A806E .55px, transparent .55px); background-size: 6px 6px; }
        .topo-board > * { position: relative; }
        .topo-top, .topo-footer { display:flex; justify-content:space-between; align-items:center; }
        .topo-kicker, .topo-index, .topo-eyebrow, .topo-footer, .topo-caption, .topo-swatch-label {
          font-size:10px; text-transform:uppercase; letter-spacing:.12em; font-weight:650;
        }
        .topo-kicker { color:var(--quiet); }
        .topo-index { color:var(--quiet); font-variant-numeric:tabular-nums; }
        .topo-title-row { display:flex; align-items:flex-start; gap:12px; }
        .topo-title { font-family: Georgia, 'Times New Roman', serif; font-size:38px; font-weight:400; letter-spacing:-.055em; line-height:.94; margin:0; }
        .topo-number { font-size:11px; color:var(--quiet); padding-top:3px; }
        .topo-intro { font-size:13px; line-height:1.5; color:#62695F; max-width:450px; margin:10px 0 0; }
        .topo-hero { min-height:190px; border-radius:23px; background:#252B27; color:#F3F0E6; display:flex; align-items:center; justify-content:space-between; padding:25px 31px; overflow:hidden; position:relative; }
        .topo-hero:after { content:''; position:absolute; inset:0; pointer-events:none; opacity:.27;
          background: repeating-linear-gradient(163deg, transparent 0 18px, rgba(224,231,205,.13) 18.6px 19.2px, transparent 19.8px 39px);
          mask-image:linear-gradient(90deg, transparent 6%, #000 78%); }
        .topo-hero-copy { max-width:340px; z-index:1; }
        .topo-eyebrow { color:#D1F06A; }
        .topo-hero h2 { font-family:Georgia, 'Times New Roman', serif; font-weight:400; font-size:26px; line-height:1.04; letter-spacing:-.045em; max-width:300px; margin:11px 0 0; }
        .topo-hero p { font-size:12px; line-height:1.45; color:#C3C8B9; margin:9px 0 0; max-width:295px; }
        .topo-hero-mark { z-index:1; margin-right:14px; filter:drop-shadow(0 12px 18px rgba(0,0,0,.23)); }
        .topo-showcase { display:grid; grid-template-columns:1fr 1fr 1fr; gap:10px; }
        .topo-swatch { min-height:103px; border-radius:17px; display:flex; justify-content:space-between; align-items:center; padding:13px 15px; }
        .topo-swatch.light { background:#FBF9F1; border:1px solid #E1E1D5; }
        .topo-swatch.dark { background:#252B27; color:#F3F0E6; }
        .topo-swatch.mono { background:#E3E2D8; color:#272A28; }
        .topo-swatch-copy { display:flex; flex-direction:column; gap:7px; }
        .topo-swatch-label { color:#777D70; font-size:9px; }
        .dark .topo-swatch-label { color:#B5BBAE; }
        .topo-word { display:flex; align-items:center; gap:8px; font-size:17px; letter-spacing:-.055em; font-weight:700; }
        .topo-word small { color:#8B9085; font-size:9px; font-weight:500; letter-spacing:.02em; }
        .topo-info-row { display:grid; grid-template-columns:1.15fr .85fr; gap:22px; }
        .topo-note { border-top:1px solid var(--line); padding-top:10px; }
        .topo-note h3 { margin:0 0 6px; color:#6E7568; font-size:9px; text-transform:uppercase; letter-spacing:.12em; }
        .topo-note p { margin:0; color:#4D554C; font-size:11px; line-height:1.45; max-width:420px; }
        .topo-test { min-height:62px; display:flex; justify-content:space-between; align-items:center; padding:8px 13px; border-radius:15px; background:#E7E6DB; }
        .topo-caption { color:#62695F; font-size:9px; max-width:135px; line-height:1.4; }
        .topo-size-list { display:flex; align-items:flex-end; gap:16px; }
        .topo-size-item { display:flex; flex-direction:column; align-items:center; gap:2px; color:#6E7568; font-size:8px; }
        .topo-size-item b { font-weight:500; }
        .topo-footer { margin-top:auto; border-top:1px solid var(--line); padding-top:9px; color:#777D70; font-size:8px; }
        @media(max-width:600px) {
          .topo-board { padding:22px 19px 18px; gap:14px; }
          .topo-title { font-size:34px; }
          .topo-hero { min-height:170px; padding:20px; }
          .topo-hero-mark { margin-right:0; }
          .topo-hero-mark svg { width:72px; height:72px; }
          .topo-showcase { grid-template-columns:1fr; }
          .topo-swatch { min-height:82px; }
          .topo-info-row { gap:12px; }
        }
      `}</style>
      <header className="topo-top">
        <span className="topo-kicker">Stride · визуальные направления</span>
        <span className="topo-index">02 / рельеф</span>
      </header>
      <section>
        <div className="topo-title-row">
          <h1 className="topo-title">Рост — это<br />свой рельеф.</h1>
          <span className="topo-number">02</span>
        </div>
        <p className="topo-intro">Топографическая карта вместо финишной черты: каждый небольшой подъём оставляет свой след.</p>
      </section>
      <section className="topo-hero">
        <div className="topo-hero-copy">
          <span className="topo-eyebrow">Идея · контуры прогресса</span>
          <h2>Не быстрее всех.<br />Выше, чем вчера.</h2>
          <p>Несимметричные линии показывают меняющийся ландшафт привычек — без замкнутых колец и чужих темпов.</p>
        </div>
        <div className="topo-hero-mark"><Mark size={100} /></div>
      </section>
      <section className="topo-showcase" aria-label="Светлая, тёмная и монохромная версии">
        <div className="topo-swatch light">
          <div className="topo-swatch-copy"><span className="topo-swatch-label">Светлая</span><div className="topo-word"><Mark size={34} />Stride</div></div>
          <small className="topo-swatch-label">01</small>
        </div>
        <div className="topo-swatch dark">
          <div className="topo-swatch-copy"><span className="topo-swatch-label">Тёмная</span><div className="topo-word"><Mark size={34} />Stride</div></div>
          <small className="topo-swatch-label">02</small>
        </div>
        <div className="topo-swatch mono">
          <div className="topo-swatch-copy"><span className="topo-swatch-label">Монохром</span><div className="topo-word"><Mark size={34} variant="mono" />Stride</div></div>
          <small className="topo-swatch-label">03</small>
        </div>
      </section>
      <section className="topo-info-row">
        <div className="topo-note">
          <h3>Отличие от колец</h3>
          <p>Открытые, смещённые контуры напоминают линии высот на карте. Акцентная тропа поднимается по диагонали и не образует концентрических окружностей.</p>
        </div>
        <div className="topo-note">
          <h3>Характер</h3>
          <p>Спокойная уверенность и ощутимый накопительный рост — не рывок к вершине.</p>
        </div>
      </section>
      <section className="topo-test">
        <span className="topo-caption">Проверка читаемости<br />и 32 px</span>
        <div className="topo-size-list">
          <div className="topo-size-item"><Mark size={32} /><b>32 px</b></div>
          <div className="topo-size-item"><Mark size={24} /><b>24 px</b></div>
          <div className="topo-size-item"><Mark size={16} /><b>16 px</b></div>
          <div className="topo-size-item"><Mark size={32} variant="mono" /><b>моно</b></div>
        </div>
      </section>
      <footer className="topo-footer"><span>СВОЙ РЕЛЬЕФ</span><span>КАЖДЫЙ ШАГ ДОБАВЛЯЕТ ВЫСОТУ</span></footer>
    </main>
  );
}
