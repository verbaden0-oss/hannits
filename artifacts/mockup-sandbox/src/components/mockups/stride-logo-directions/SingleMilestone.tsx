export function SingleMilestone() {
  const Mark = ({ size = 64, inverse = false }: { size?: number; inverse?: boolean }) => {
    const ground = inverse ? "#24312D" : "#EFEBDD";
    const route = inverse ? "#F5F1E7" : "#24312D";
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" role="img" aria-label="Stride: маршрут с вехой">
        <rect width="64" height="64" rx="18" fill={ground} />
        <path d="M13 49L24.5 38.5C27.1 36.1 29.6 35.1 34 36.5L49 20" stroke={route} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M40.5 19.5L49 20L48.5 28.5" stroke={route} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="34" cy="36.5" r="8" fill="#D9573D" stroke={ground} strokeWidth="3" />
        <circle cx="13" cy="49" r="2.7" fill="#D9573D" />
      </svg>
    );
  };

  return (
    <main className="milestone-board">
      <style>{`
        * { box-sizing: border-box; }
        .milestone-board {
          --paper: #F4F1E8; --ink: #24312D; --muted: #6B746D; --rule: #D7D5C9;
          width: 100%; min-height: 760px; padding: 27px 30px 22px; overflow: hidden;
          color: var(--ink); background: var(--paper);
          font-family: 'DM Sans', 'Avenir Next', system-ui, sans-serif;
          display: flex; flex-direction: column; gap: 17px; position: relative;
        }
        .milestone-board:before {
          content: ''; position: absolute; inset: 0; pointer-events: none; opacity: .16;
          background-image: radial-gradient(#8B8878 0.55px, transparent 0.55px);
          background-size: 7px 7px;
        }
        .milestone-board > * { position: relative; }
        .ms-top { display: flex; justify-content: space-between; align-items: center; color: var(--muted); }
        .ms-kicker, .ms-index, .ms-label, .ms-small, .ms-footer { text-transform: uppercase; letter-spacing: .12em; }
        .ms-kicker, .ms-index { font-size: 9px; font-weight: 700; }
        .ms-heading { margin-top: 3px; display: flex; align-items: flex-start; gap: 10px; }
        .ms-heading h1 { font-family: Georgia, 'Times New Roman', serif; font-size: 39px; line-height: .95; font-weight: 500; letter-spacing: -.055em; margin: 0; }
        .ms-heading sup { font: 10px 'DM Sans', system-ui, sans-serif; margin-top: 4px; color: #D9573D; font-weight: 700; }
        .ms-lede { color: #59645D; font-size: 13px; line-height: 1.5; max-width: 370px; margin: 10px 0 0; }
        .ms-hero {
          min-height: 196px; padding: 22px 25px; border-radius: 8px; background: var(--ink); color: var(--paper);
          display: flex; align-items: center; justify-content: space-between; overflow: hidden; position: relative;
        }
        .ms-hero:after { content: ''; position: absolute; width: 185px; height: 185px; border: 1px solid rgba(244,241,232,.12); border-radius: 50%; right: 27px; top: -105px; box-shadow: 0 0 0 18px rgba(244,241,232,.035), 0 0 0 38px rgba(244,241,232,.025); }
        .ms-hero-copy { max-width: 238px; z-index: 1; }
        .ms-label { font-size: 9px; font-weight: 700; color: #E48A72; }
        .ms-hero-copy h2 { margin: 12px 0 0; font: 500 24px/1.08 Georgia, 'Times New Roman', serif; letter-spacing: -.035em; }
        .ms-hero-copy p { margin: 10px 0 0; color: #C7C9BE; font-size: 11px; line-height: 1.5; }
        .ms-hero-mark { z-index: 1; margin-right: 16px; filter: drop-shadow(0 9px 15px rgba(0,0,0,.14)); }
        .ms-lockups { display: grid; grid-template-columns: 1fr 1fr; gap: 11px; }
        .ms-lockup { height: 88px; border: 1px solid var(--rule); border-radius: 7px; padding: 12px; display: flex; align-items: center; justify-content: space-between; background: rgba(255,255,255,.38); }
        .ms-lockup.inverse { background: var(--ink); color: var(--paper); border-color: var(--ink); }
        .ms-lockup-label { font-size: 8px; color: var(--muted); text-transform: uppercase; letter-spacing: .11em; margin-bottom: 7px; }
        .inverse .ms-lockup-label { color: #B9C0B7; }
        .ms-wordmark { display: flex; align-items: center; gap: 7px; font-size: 19px; font-weight: 700; letter-spacing: -.065em; }
        .ms-note-row { display: grid; grid-template-columns: 1.05fr .95fr; gap: 17px; }
        .ms-note { border-top: 1px solid var(--rule); padding-top: 10px; }
        .ms-note h3 { margin: 0 0 6px; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .12em; color: var(--muted); }
        .ms-note p { margin: 0; font-size: 11px; line-height: 1.48; color: #4F5B54; }
        .ms-size { display: flex; align-items: center; justify-content: space-between; padding: 9px 12px; background: #E9E6DA; border-radius: 7px; }
        .ms-size-title { font-size: 8px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }
        .ms-sizes { display: flex; align-items: end; gap: 13px; }
        .ms-size-item { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 8px; color: var(--muted); }
        .ms-footer { margin-top: auto; border-top: 1px solid var(--rule); padding-top: 9px; color: var(--muted); display: flex; justify-content: space-between; font-size: 8px; }
        @media (max-width: 460px) {
          .milestone-board { padding: 23px 20px 19px; gap: 14px; }
          .ms-hero { padding: 19px; }
          .ms-hero-mark { margin-right: 0; }
          .ms-heading h1 { font-size: 35px; }
        }
      `}</style>
      <header className="ms-top">
        <span className="ms-kicker">Stride / знаковые направления</span>
        <span className="ms-index">02 · одна веха</span>
      </header>
      <section>
        <div className="ms-heading"><h1>Путь.<br />Не гонка.</h1><sup>02</sup></div>
        <p className="ms-lede">Одна линия движения и одна точка, где важно заметить свой шаг.</p>
      </section>
      <section className="ms-hero">
        <div className="ms-hero-copy">
          <div className="ms-label">Идея / точка опоры</div>
          <h2>Достаточно знать следующий шаг.</h2>
          <p>Маршрут не обещает финиш. Веха отмечает момент, который уже имеет значение.</p>
        </div>
        <div className="ms-hero-mark"><Mark size={104} inverse /></div>
      </section>
      <section className="ms-lockups" aria-label="Варианты знака">
        <div className="ms-lockup">
          <div><div className="ms-lockup-label">На светлом</div><div className="ms-wordmark"><Mark size={31} />Stride</div></div>
          <span className="ms-small" style={{ fontSize: 8, color: "#6B746D" }}>основной</span>
        </div>
        <div className="ms-lockup inverse">
          <div><div className="ms-lockup-label">На тёмном</div><div className="ms-wordmark"><Mark size={31} inverse />Stride</div></div>
          <span className="ms-small" style={{ fontSize: 8, color: "#B9C0B7" }}>инверсия</span>
        </div>
      </section>
      <section className="ms-note-row">
        <div className="ms-note">
          <h3>Почему читается</h3>
          <p>Короткая ломаная задаёт направление; коралловая веха остаётся единственным цветовым сигналом.</p>
        </div>
        <div className="ms-note">
          <h3>Что теряем</h3>
          <p>Меньше намёка на многослойный рост. Зато знак остаётся ясным и в одном цвете.</p>
        </div>
      </section>
      <section className="ms-size">
        <span className="ms-size-title">Проверка читаемости</span>
        <div className="ms-sizes">
          <div className="ms-size-item"><Mark size={32} /><span>32 px</span></div>
          <div className="ms-size-item"><Mark size={24} /><span>24 px</span></div>
          <div className="ms-size-item"><Mark size={16} /><span>16 px</span></div>
        </div>
        <div className="ms-size-item"><Mark size={32} inverse /><span>тёмный</span></div>
      </section>
      <footer className="ms-footer"><span>СВОЙ ТЕМП</span><span>STRIDE · ЗНАК 02</span></footer>
    </main>
  );
}
