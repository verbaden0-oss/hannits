export function TopographicEditorial() {
  const Mark = ({ size = 72, mono = false }: { size?: number; mono?: boolean }) => {
    const ink = mono ? "#F5F1E7" : "#252C27";
    const accent = mono ? "#F5F1E7" : "#C8E56A";
    const contour = mono ? "#F5F1E7" : "#AAB3A0";
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        role="img"
        aria-label="Топографический знак роста Stride"
        style={{ display: "block", flex: "none" }}
      >
        <rect x="2" y="2" width="96" height="96" rx="27" fill={ink} />
        <path d="M8 77C19 72 22 61 31 57C40 53 48 57 54 50C61 42 57 33 68 27C76 23 84 25 92 19" stroke={contour} strokeWidth="1.5" strokeLinecap="round" opacity=".55" />
        <path d="M8 85C20 81 27 69 35 66C43 63 51 67 60 59C69 51 65 41 75 36C82 32 88 34 94 30" stroke={contour} strokeWidth="1.5" strokeLinecap="round" opacity=".76" />
        <path d="M9 68C17 63 20 53 29 48C37 43 44 47 49 40C54 33 51 25 59 20" stroke={contour} strokeWidth="1.5" strokeLinecap="round" opacity=".42" />
        <path d="M16 90C27 86 32 80 42 78C52 75 61 79 70 71C78 64 76 56 85 52C89 50 92 50 96 48" stroke={contour} strokeWidth="1.5" strokeLinecap="round" opacity=".48" />
        <path d="M19 74C27 69 30 60 38 56C45 52 52 55 58 47C63 41 62 33 70 29C75 26 80 27 85 24" stroke={accent} strokeWidth="3.7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M58 47L70 29L82 23" stroke={accent} strokeWidth="3.7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M76 23H83V30" stroke={accent} strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="19" cy="74" r="3.3" fill={accent} />
      </svg>
    );
  };

  return (
    <main className="stride-editorial">
      <style>{`
        .stride-editorial, .stride-editorial * { box-sizing: border-box; }
        .stride-editorial {
          --paper:#F1EFE5; --ink:#252C27; --muted:#73796E; --rule:#C9CCBE; --lime:#C8E56A;
          width:100%; min-height:760px; padding:27px 34px 21px; overflow:hidden;
          position:relative; display:flex; flex-direction:column; gap:19px;
          color:var(--ink); background:var(--paper);
          font-family:'DM Sans', ui-sans-serif, system-ui, sans-serif;
        }
        .stride-editorial:before { content:""; position:absolute; inset:0; pointer-events:none; opacity:.13;
          background-image:radial-gradient(#6D7569 .55px,transparent .55px); background-size:7px 7px; }
        .stride-editorial > * { position:relative; }
        .se-top, .se-bottom { display:flex; justify-content:space-between; align-items:center; }
        .se-meta, .se-index, .se-label, .se-foot { text-transform:uppercase; letter-spacing:.14em; font-size:9px; font-weight:700; }
        .se-meta { color:var(--muted); } .se-index { color:var(--muted); font-variant-numeric:tabular-nums; }
        .se-heading { display:grid; grid-template-columns:1fr auto; align-items:end; gap:18px; }
        .se-heading h1 { margin:0; max-width:600px; font:400 clamp(36px,5vw,56px)/.91 Georgia, 'Times New Roman', serif; letter-spacing:-.065em; }
        .se-heading p { color:#62695F; font-size:12px; line-height:1.5; max-width:250px; margin:0 0 3px; }
        .se-feature { min-height:205px; padding:25px 30px; border-radius:22px; background:#252C27; color:var(--paper);
          display:flex; justify-content:space-between; align-items:center; position:relative; overflow:hidden; }
        .se-feature:after { content:""; position:absolute; inset:0; opacity:.24; pointer-events:none;
          background:repeating-linear-gradient(157deg,transparent 0 19px,rgba(228,235,210,.16) 19.5px 20px,transparent 20.5px 41px);
          mask-image:linear-gradient(90deg,transparent 18%,#000 100%); }
        .se-feature-copy, .se-lockup { z-index:1; }
        .se-label { color:var(--lime); }
        .se-feature h2 { margin:13px 0 0; font:400 27px/.98 Georgia, 'Times New Roman', serif; letter-spacing:-.05em; }
        .se-feature p { color:#C5C9BC; max-width:310px; font-size:11px; line-height:1.5; margin:10px 0 0; }
        .se-lockup { display:flex; align-items:center; gap:15px; margin-right:9px; }
        .se-wordmark { font:400 clamp(40px,6vw,61px)/.9 Georgia, 'Times New Roman', serif; letter-spacing:-.075em; }
        .se-wordmark i { color:var(--lime); font-style:normal; }
        .se-samples { display:grid; grid-template-columns:1.15fr .85fr; gap:12px; }
        .se-panel { border:1px solid #D6D8CC; background:#F8F6ED; border-radius:17px; padding:15px 18px; min-height:118px; }
        .se-panel.dark { border-color:#252C27; background:#252C27; color:var(--paper); }
        .se-panel-head { display:flex; justify-content:space-between; color:#747A6F; font-size:8px; font-weight:700; letter-spacing:.13em; text-transform:uppercase; }
        .dark .se-panel-head { color:#B4BBAE; }
        .se-identity { display:flex; align-items:center; gap:10px; margin-top:15px; }
        .se-identity strong { font:400 34px/.9 Georgia, 'Times New Roman', serif; letter-spacing:-.07em; }
        .se-identity em { font:italic 400 30px/.9 Georgia, 'Times New Roman', serif; letter-spacing:-.08em; opacity:.86; }
        .se-support { display:flex; justify-content:space-between; align-items:flex-end; gap:22px; }
        .se-rationale { flex:1; border-top:1px solid var(--rule); padding-top:10px; }
        .se-rationale h3 { margin:0 0 6px; color:#70766B; text-transform:uppercase; font-size:8px; letter-spacing:.14em; }
        .se-rationale p { margin:0; max-width:360px; font-size:10px; line-height:1.45; color:#4E564D; }
        .se-legibility { width:48%; min-height:103px; padding:12px 15px; border-radius:16px; background:#E4E5D9; }
        .se-legend { display:flex; justify-content:space-between; align-items:center; gap:12px; }
        .se-legend-copy { font-size:10px; line-height:1.35; font-weight:650; }
        .se-legend-copy small { display:block; color:#72786D; font-size:8px; font-weight:500; margin-top:3px; }
        .se-size-row { display:flex; align-items:flex-end; gap:14px; }
        .se-size { display:flex; flex-direction:column; align-items:center; gap:3px; color:#6B7267; font-size:7px; }
        .se-size b { font-weight:650; white-space:nowrap; }
        .se-32 { padding:5px; border:1px solid #8D967E; border-radius:8px; background:#F2F0E6; }
        .se-32 svg { width:32px; height:32px; }
        .se-bottom { margin-top:auto; padding-top:9px; border-top:1px solid var(--rule); color:#777D71; }
        @media(max-width:650px) {
          .stride-editorial { min-height:760px; padding:21px 18px 17px; gap:15px; }
          .se-heading { grid-template-columns:1fr; gap:10px; }
          .se-heading p { max-width:390px; }
          .se-feature { min-height:180px; padding:20px; }
          .se-feature h2 { font-size:23px; }
          .se-feature p { max-width:230px; font-size:10px; }
          .se-lockup { gap:8px; margin:0; } .se-lockup svg { width:62px; height:62px; }
          .se-wordmark { font-size:38px; }
          .se-samples { grid-template-columns:1fr; }
          .se-panel { min-height:95px; }
          .se-support { flex-direction:column; align-items:stretch; gap:14px; }
          .se-legibility { width:100%; }
          .se-size-row { gap:18px; }
        }
        @media(max-width:390px) {
          .se-feature { align-items:flex-start; }
          .se-feature h2 { font-size:21px; }
          .se-lockup { align-self:flex-end; flex-direction:column; }
          .se-lockup svg { width:52px; height:52px; }
          .se-wordmark { font-size:31px; }
        }
      `}</style>
      <header className="se-top">
        <span className="se-meta">Stride / визуальная система</span>
        <span className="se-index">03 — редакционная подпись</span>
      </header>

      <section className="se-heading">
        <h1>У прогресса<br />своя линия.</h1>
        <p>Топографический знак роста и редакционная подпись — собранные в одну спокойную систему.</p>
      </section>

      <section className="se-feature">
        <div className="se-feature-copy">
          <span className="se-label">Направление 03 · восходящий маршрут</span>
          <h2>Свой ритм.<br />Своя высота.</h2>
          <p>Открытые контуры встречаются с засечковой подписью: человечной, точной и не спешащей.</p>
        </div>
        <div className="se-lockup" aria-label="Stride — símbolo e assinatura">
          <Mark size={79} />
          <span className="se-wordmark">stride<i>.</i></span>
        </div>
      </section>

      <section className="se-samples" aria-label="Подпись на светлом и тёмном фоне">
        <div className="se-panel">
          <div className="se-panel-head"><span>Основная подпись</span><span>01 / бумага</span></div>
          <div className="se-identity"><Mark size={43} /><strong>stride.</strong></div>
        </div>
        <div className="se-panel dark">
          <div className="se-panel-head"><span>Инверсная версия</span><span>02 / тёмный фон</span></div>
          <div className="se-identity"><Mark size={43} mono /><em>stride.</em></div>
        </div>
      </section>

      <section className="se-support">
        <div className="se-rationale">
          <h3>Почему это работает</h3>
          <p>Засечки придают имени голос и характер; диагональ карты делает движение заметным, не превращая рост в гонку.</p>
        </div>
        <div className="se-legibility" aria-label="Teste de legibilidade do símbolo em 32, 24 e 16 pixels">
          <div className="se-legend">
          <div className="se-legend-copy">Проверка читаемости<small>Знак отдельно · натуральный размер</small></div>
            <div className="se-size-row">
              <div className="se-size se-32"><Mark size={32} /><b>32 px</b></div>
              <div className="se-size"><Mark size={24} /><b>24 px</b></div>
              <div className="se-size"><Mark size={16} /><b>16 px</b></div>
            </div>
          </div>
        </div>
      </section>

      <footer className="se-bottom">
        <span className="se-foot">Каждый шаг — новый контур</span>
        <span className="se-foot">Stride · 03 / 2025</span>
      </footer>
    </main>
  );
}
