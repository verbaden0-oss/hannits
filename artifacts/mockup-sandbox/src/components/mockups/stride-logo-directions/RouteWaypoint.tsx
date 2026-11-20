export function RouteWaypoint() {
  const Mark = ({ size = 64, mono = false }: { size?: number; mono?: boolean }) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label="Знак Stride: маршрут с вехой"
    >
      <rect width="64" height="64" rx="19" fill={mono ? "#0E1016" : "#1B1E27"} />
      <path
        d="M15 47.5C15 41.8 20.7 39.8 25.8 41.1C31.4 42.5 33.3 38.5 30.8 34.7C27.9 30.4 24.8 27.6 27.7 23.1C30.8 18.4 37.8 20.5 39.5 16.5"
        stroke={mono ? "#FFFFFF" : "#FF375F"}
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {!mono && (
        <>
          <path
            d="M30.8 34.7C33.3 38.5 31.4 42.5 25.8 41.1"
            stroke="#30D158"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path
            d="M27.7 23.1C30.8 18.4 37.8 20.5 39.5 16.5"
            stroke="#64D2FF"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
        </>
      )}
      <circle cx="43.5" cy="14.5" r="6.5" fill="#FFFFFF" />
      <circle cx="43.5" cy="14.5" r="2.1" fill={mono ? "#0E1016" : "#1B1E27"} />
      <circle cx="15" cy="47.5" r="3" fill={mono ? "#FFFFFF" : "#FF375F"} />
    </svg>
  );

  return (
    <main className="route-board">
      <style>{`
        * { box-sizing: border-box; }
        .route-board {
          width: 100%; min-height: 760px; height: 760px; overflow: hidden;
          padding: 27px 30px 24px; position: relative;
          color: #1b1e27; background: #f2f1f7;
          font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', Inter, system-ui, sans-serif;
          display: flex; flex-direction: column; gap: 18px;
        }
        .route-board:before {
          content: ''; pointer-events: none; position: absolute; inset: 0; opacity: .22;
          background: radial-gradient(ellipse at 50% -20%, rgba(0,122,255,.14), transparent 58%);
        }
        .route-board > * { position: relative; }
        .route-top { display: flex; align-items: center; justify-content: space-between; }
        .route-kicker, .route-index, .route-label, .route-micro {
          font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif;
          text-transform: uppercase; letter-spacing: .09em;
        }
        .route-kicker { font-size: 10px; color: #62626a; font-weight: 600; }
        .route-index { font-size: 10px; color: #62626a; }
        .route-heading { display: flex; align-items: center; gap: 9px; margin-top: 4px; }
        .route-heading h1 { font-size: 35px; line-height: .98; letter-spacing: -.065em; margin: 0; font-weight: 700; }
        .route-heading sup { font: 11px -apple-system, BlinkMacSystemFont, system-ui, sans-serif; color: #62626a; margin-top: -16px; }
        .route-lede { margin: 9px 0 0; font-size: 14px; line-height: 1.45; color: #62626a; max-width: 390px; }
        .route-hero {
          min-height: 176px; border-radius: 24px; background: #1b1e27;
          display: flex; align-items: center; justify-content: space-between;
          padding: 23px 27px; color: #ffffff; position: relative; overflow: hidden;
        }
        .route-hero:after {
          content: ''; position: absolute; width: 210px; height: 210px; right: -37px; top: -92px;
          border: 1px solid rgba(255,255,255,.12); border-radius: 50%;
          box-shadow: 0 0 0 19px rgba(255,255,255,.035), 0 0 0 39px rgba(255,255,255,.025);
        }
        .route-hero-copy { z-index: 1; max-width: 230px; }
        .route-label { color: #30d158; font-size: 10px; font-weight: 600; }
        .route-hero-copy h2 { font-size: 22px; line-height: 1.1; letter-spacing: -.04em; margin: 10px 0 0; font-weight: 650; }
        .route-hero-copy p { font-size: 12px; line-height: 1.45; color: #c4c7d0; margin: 8px 0 0; }
        .route-hero-mark { margin-right: 18px; z-index: 1; filter: drop-shadow(0 10px 18px rgba(0,0,0,.18)); }
        .route-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 11px; }
        .route-sample { height: 101px; border-radius: 18px; padding: 13px 15px; display: flex; justify-content: space-between; align-items: center; }
        .route-sample.light { background: #ffffff; border: 1px solid rgba(60,60,67,.08); box-shadow: 0 4px 16px rgba(16,24,40,.04); }
        .route-sample.dark { background: #1b1e27; color: #ffffff; }
        .sample-info { display: flex; flex-direction: column; gap: 7px; }
        .route-label { font-size: 10px; color: #62626a; }
        .dark .route-label { color: #c4c7d0; }
        .sample-word { display: flex; align-items: center; gap: 6px; font-size: 18px; font-weight: 650; letter-spacing: -.04em; }
        .sample-word small { font-size: 10px; letter-spacing: 0; color: #9295a0; font-weight: 400; }
        .route-lower { display: grid; grid-template-columns: 1fr 1fr; gap: 11px; }
        .route-note { border-top: 1px solid rgba(60,60,67,.18); padding-top: 12px; }
        .route-note h3 { font-size: 10px; font-weight: 650; text-transform: uppercase; letter-spacing: .09em; color: #62626a; margin: 0 0 7px; }
        .route-note p { margin: 0; font-size: 12px; line-height: 1.45; color: #484a53; }
        .size-test { background: #e4e4eb; border-radius: 16px; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; margin-top: 2px; }
        .size-caption { font-size: 10px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: #62626a; }
        .size-items { display: flex; align-items: end; gap: 15px; }
        .size-item { display: flex; flex-direction: column; align-items: center; gap: 4px; color: #62626a; font-size: 9px; }
        .route-footer { margin-top: auto; display: flex; justify-content: space-between; border-top: 1px solid rgba(60,60,67,.18); padding-top: 9px; color: #62626a; font-size: 9px; letter-spacing: .04em; }
        @media (max-width: 460px) {
          .route-board { padding: 23px 20px 20px; gap: 15px; }
          .route-hero { padding: 20px; }
          .route-hero-mark { margin-right: 2px; }
        }
      `}</style>
      <header className="route-top">
        <span className="route-kicker">Stride · варианты логотипа</span>
        <span className="route-index">01 · маршрут</span>
      </header>
      <section>
        <div className="route-heading"><h1>Маршрут<br />с вехой</h1><sup>01</sup></div>
        <p className="route-lede">Знак движения вперёд — через выбранные шаги, а не к финишной черте.</p>
      </section>
      <section className="route-hero">
        <div className="route-hero-copy">
          <div className="route-label">Идея · непрерывный путь</div>
          <h2>У каждого шага есть направление.</h2>
          <p>Линия собирает ежедневные действия в один маршрут. Веха — передышка, а не пьедестал.</p>
        </div>
        <div className="route-hero-mark"><Mark size={102} /></div>
      </section>
      <section className="route-grid" aria-label="Логотип в светлой и тёмной теме">
        <div className="route-sample light">
          <div className="sample-info">
            <span className="route-label">Светлая тема</span>
            <div className="sample-word"><Mark size={31} />Stride</div>
          </div>
          <span className="route-micro" style={{ fontSize: 10, color: "#62626a" }}>Stride</span>
        </div>
        <div className="route-sample dark">
          <div className="sample-info">
            <span className="route-label">Тёмная тема</span>
            <div className="sample-word"><Mark size={31} />Stride</div>
          </div>
          <span className="route-micro" style={{ fontSize: 10, color: "#c4c7d0" }}>Stride</span>
        </div>
      </section>
      <section className="route-lower">
        <div className="route-note">
          <h3>Почему работает</h3>
          <p>Открытый маршрут не повторяет кольца. Три знакомых цвета сохраняют связь с привычками, навыками и рефлексией.</p>
        </div>
        <div className="route-note">
          <h3>Компромисс</h3>
          <p>В маленьком размере изгибы упрощаются; смысл пути лучше читается рядом с названием и точкой-вехой.</p>
        </div>
      </section>
      <section className="size-test">
        <span className="size-caption">Тест размера</span>
        <div className="size-items">
          <div className="size-item"><Mark size={32} /><span>32 px</span></div>
          <div className="size-item"><Mark size={24} /><span>24 px</span></div>
          <div className="size-item"><Mark size={16} /><span>16 px</span></div>
        </div>
        <div className="size-item"><Mark size={32} mono /><span>Моно</span></div>
      </section>
      <footer className="route-footer"><span>НЕ СОРЕВНОВАНИЕ</span><span>СВОЙ ТЕМП · СВОЙ ПУТЬ</span></footer>
    </main>
  );
}
