export function OpenImpulse() {
  const colors = {
    paper: "#f2f1f7",
    ink: "#1b1e27",
    muted: "#62626a",
    coral: "#ff375f",
    green: "#30d158",
    cyan: "#64d2ff",
  };

  function Mark({ size = 56, monochrome = false }: { size?: number; monochrome?: boolean }) {
    const coral = monochrome ? "#f5f3ec" : colors.coral;
    const green = monochrome ? "#f5f3ec" : colors.green;
    const cyan = monochrome ? "#f5f3ec" : colors.cyan;
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-label="Stride open orbit mark">
        <path d="M17.1 44.6A21.8 21.8 0 1 1 47.6 15.8" stroke={coral} strokeWidth="5.1" strokeLinecap="round" />
        <path d="M13.4 31.4A18.7 18.7 0 0 1 48.7 24" stroke={green} strokeWidth="5.1" strokeLinecap="round" />
        <path d="M21.1 48.1A18.7 18.7 0 0 0 50 34.5" stroke={cyan} strokeWidth="5.1" strokeLinecap="round" />
        <circle cx="49.1" cy="14.7" r="4.2" fill={coral} />
      </svg>
    );
  }

  const labelStyle = {
      fontSize: 10,
    fontWeight: 700 as const,
    letterSpacing: "0.16em",
    textTransform: "uppercase" as const,
  };

  return (
    <main style={{
      width: "100%", minHeight: 760, boxSizing: "border-box", padding: "27px 29px 24px",
      background: colors.paper, color: colors.ink, fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', Inter, system-ui, sans-serif",
      overflow: "hidden", position: "relative",
    }}>
      <div style={{ position: "absolute", top: -92, right: -84, width: 250, height: 250, borderRadius: "50%", border: "1px solid rgba(101,169,130,.13)", pointerEvents: "none" }} />
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 17 }}>
        <div style={{ ...labelStyle, color: colors.muted }}>STRIDE · ВАРИАНТЫ ЛОГОТИПА</div>
        <div style={{ ...labelStyle, color: colors.coral, letterSpacing: "0.1em" }}>02 · ОТКРЫТЫЙ ИМПУЛЬС</div>
      </header>
      <section style={{ marginBottom: 20 }}>
        <h1 style={{ fontWeight: 650, fontSize: 31, letterSpacing: "-0.045em", lineHeight: 1.05, margin: "0 0 8px" }}>
          Можно продолжать.
        </h1>
        <p style={{ fontSize: 14, lineHeight: 1.45, color: colors.muted, margin: 0, maxWidth: 420 }}>
          Три знакомых сигнала превращаются в открытый маршрут: прогресс не обязан быть идеальным кругом.
        </p>
      </section>

      <section style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
          <div style={{ background: "#ffffff", border: "1px solid rgba(60,60,67,.08)", borderRadius: 20, minHeight: 150, padding: "14px 15px", boxSizing: "border-box", boxShadow: "0 4px 16px rgba(16,24,40,.04)" }}>
          <div style={{ ...labelStyle, color: colors.muted, marginBottom: 17 }}>СВЕТЛАЯ ТЕМА</div>
          <div style={{ display: "flex", alignItems: "center", gap: 11, marginTop: 22 }}>
            <Mark size={50} />
            <span style={{ fontSize: 27, fontWeight: 600, letterSpacing: "-0.065em" }}>Stride</span>
          </div>
          <div style={{ marginTop: 12, color: colors.muted, fontSize: 12 }}>Привычки · навыки · свой темп</div>
        </div>
        <div style={{ background: "#1b1e27", borderRadius: 20, minHeight: 150, padding: "14px 15px", boxSizing: "border-box", color: "#ffffff" }}>
          <div style={{ ...labelStyle, color: "#c4c7d0", marginBottom: 17 }}>ТЁМНАЯ ТЕМА</div>
          <div style={{ display: "flex", alignItems: "center", gap: 11, marginTop: 22 }}>
            <Mark size={50} />
            <span style={{ fontSize: 27, fontWeight: 600, letterSpacing: "-0.065em" }}>Stride</span>
          </div>
          <div style={{ marginTop: 12, color: "#c4c7d0", fontSize: 12 }}>Поддержка, а не соревнование</div>
        </div>
      </section>

      <section style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 13 }}>
        <div style={{ minHeight: 115, borderRadius: 18, background: "#e4e4eb", padding: "13px 15px", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ ...labelStyle, color: colors.muted, marginBottom: 8 }}>ОДИН ЦВЕТ</div>
            <div style={{ fontSize: 18, fontWeight: 650, letterSpacing: "-.03em" }}>Stride</div>
            <div style={{ fontSize: 12, color: colors.muted, marginTop: 3 }}>Печать · гравировка · моно</div>
          </div>
          <div style={{ width: 68, height: 68, borderRadius: 19, background: "#1b1e27", display: "grid", placeItems: "center" }}>
            <Mark size={47} monochrome />
          </div>
        </div>
        <div style={{ minHeight: 115, borderRadius: 18, background: "#ffffff", border: "1px solid rgba(60,60,67,.08)", padding: "13px 15px", boxSizing: "border-box" }}>
          <div style={{ ...labelStyle, color: colors.muted, marginBottom: 10 }}>32 PX · ИКОНКА</div>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <div style={{ width: 64, height: 64, borderRadius: 17, background: "#0e1016", display: "grid", placeItems: "center", flexShrink: 0 }}>
              <Mark size={32} />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 650 }}>Знак остаётся ясным.</div>
              <div style={{ fontSize: 11, lineHeight: 1.4, color: colors.muted, marginTop: 3 }}>Открытые дуги и точка различимы в маленьком размере.</div>
            </div>
          </div>
        </div>
      </section>

      <section style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, borderTop: "1px solid #d9d8cf", paddingTop: 12 }}>
        <div>
        <div style={{ ...labelStyle, color: colors.green, marginBottom: 6 }}>ИДЕЯ</div>
        <p style={{ fontSize: 12, lineHeight: 1.45, color: "#484a53", margin: 0 }}>
          Привычки, навыки и рефлексия сохраняют три цвета. Незамкнутые дуги оставляют место для нового шага.
          </p>
        </div>
        <div>
        <div style={{ ...labelStyle, color: colors.coral, marginBottom: 6 }}>КОМПРОМИСС</div>
        <p style={{ fontSize: 12, lineHeight: 1.45, color: "#484a53", margin: 0 }}>
          Знак сохраняет сходство с нынешними кольцами; как три отдельные меры прогресса он читается не сразу.
          </p>
        </div>
      </section>
      <footer style={{ position: "absolute", bottom: 13, left: 29, right: 29, display: "flex", justifyContent: "space-between", color: colors.muted, fontSize: 10, letterSpacing: ".04em" }}>
        <span>ВАРИАНТ 02</span><span>СВОЙ ТЕМП</span>
      </footer>
    </main>
  );
}
