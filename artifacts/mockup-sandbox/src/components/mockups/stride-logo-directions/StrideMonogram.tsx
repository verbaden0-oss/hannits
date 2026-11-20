export function StrideMonogram() {
  const colors = {
    paper: "#F2F1F7",
    ink: "#1B1E27",
    muted: "#62626A",
    coral: "#FF375F",
    green: "#30D158",
    cyan: "#64D2FF",
    line: "rgba(60,60,67,.18)",
  };

  const mark = (size: number, monochrome = false) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      role="img"
      aria-label="Stride stepped S mark"
      style={{ display: "block", flex: "none" }}
    >
      <defs>
        <linearGradient id={`stride-s-${size}-${monochrome ? "mono" : "color"}`} x1="25" y1="22" x2="75" y2="94" gradientUnits="userSpaceOnUse">
          <stop stopColor={monochrome ? "#343A37" : colors.coral} />
          <stop offset=".52" stopColor={monochrome ? "#343A37" : colors.green} />
          <stop offset="1" stopColor={monochrome ? "#343A37" : colors.cyan} />
        </linearGradient>
      </defs>
      <path
        d="M73 22H47C34.8 22 27 28.5 27 38.2c0 9.2 7.1 13.4 22.1 16.7l6.7 1.5C70.1 59.1 75 65 75 76.4 75 87.2 67.2 94 53.5 94H27"
        stroke={`url(#stride-s-${size}-${monochrome ? "mono" : "color"})`}
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M72.5 22H61" stroke={monochrome ? "#343A37" : colors.coral} strokeWidth="15" strokeLinecap="round" />
      <path d="M27.5 94H39" stroke={monochrome ? "#343A37" : colors.cyan} strokeWidth="15" strokeLinecap="round" />
    </svg>
  );

  const wordmark = (color: string, size = 31) => (
    <span
      style={{
        color,
        fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', Inter, system-ui, sans-serif",
        fontSize: size,
        fontWeight: 650,
        letterSpacing: "-0.065em",
        lineHeight: 1,
      }}
    >
      Stride
    </span>
  );

  const labelStyle = {
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: ".13em",
    lineHeight: 1.2,
    textTransform: "uppercase" as const,
  };

  return (
    <main
      style={{
        boxSizing: "border-box",
        width: "100%",
        minHeight: "100dvh",
        padding: "25px 28px 22px",
        background: colors.paper,
        color: colors.ink,
        fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', Inter, system-ui, sans-serif",
        overflow: "hidden",
      }}
    >
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 17 }}>
        <div style={{ ...labelStyle, color: colors.muted }}>STRIDE · ВАРИАНТЫ ЛОГОТИПА</div>
        <div style={{ fontSize: 12, color: colors.muted, letterSpacing: ".01em" }}>Знак S из шагов</div>
      </header>

      <section
        style={{
          minHeight: 215,
          boxSizing: "border-box",
          borderRadius: 24,
          padding: "21px 24px 20px",
          background: "#1B1E27",
          color: "#FFFFFF",
          position: "relative",
          overflow: "hidden",
        }}
      >
          <div style={{ ...labelStyle, color: "#C4C7D0", marginBottom: 24 }}>ОСНОВНОЙ ЗНАК</div>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 76,
              height: 76,
              borderRadius: 23,
              background: "#0E1016",
              display: "grid",
              placeItems: "center",
              boxShadow: "inset 0 1px 0 rgba(255,255,255,.08)",
            }}
          >
            {mark(58)}
          </div>
          {wordmark("#FFFFFF", 36)}
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 19 }}>
          <p style={{ margin: 0, maxWidth: 278, fontSize: 12, lineHeight: 1.55, color: "#C4C7D0" }}>
            Одна линия превращается в путь вперёд.
            <br />
            Три знакомых цвета, без финишной черты.
          </p>
          <span style={{ ...labelStyle, color: "#C4C7D0", textAlign: "right" }}>ПУТЬ<br />НЕ СЧЁТ</span>
        </div>
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            width: 150,
            height: 150,
            border: "1px solid rgba(255,255,255,.07)",
            borderRadius: "50%",
            right: -80,
            top: -95,
          }}
        />
      </section>

      <section style={{ marginTop: 17 }}>
        <div style={{ ...labelStyle, color: colors.muted, marginBottom: 9 }}>СВЕТЛАЯ И ТЁМНАЯ ТЕМА</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div style={{ height: 100, boxSizing: "border-box", borderRadius: 20, padding: "12px 14px", background: "#FFFFFF", border: `1px solid ${colors.line}`, boxShadow: "0 4px 16px rgba(16,24,40,.04)" }}>
            <div style={{ ...labelStyle, color: colors.muted, marginBottom: 12 }}>СВЕТЛАЯ</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {mark(34)}
              {wordmark("#303632", 24)}
            </div>
          </div>
          <div style={{ height: 100, boxSizing: "border-box", borderRadius: 20, padding: "12px 14px", background: "#1B1E27", border: "1px solid rgba(255,255,255,.07)", color: "#FFFFFF" }}>
            <div style={{ ...labelStyle, color: "#C4C7D0", marginBottom: 12 }}>ТЁМНАЯ</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ width: 36, height: 36, borderRadius: 12, background: "#0E1016", display: "grid", placeItems: "center" }}>
                {mark(28)}
              </div>
            {wordmark("#FFFFFF", 24)}
            </div>
          </div>
        </div>
      </section>

      <section style={{ marginTop: 16 }}>
        <div style={{ ...labelStyle, color: colors.muted, marginBottom: 9 }}>ОДИН ЦВЕТ И РАЗМЕР 32 PX</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div style={{ height: 86, boxSizing: "border-box", borderRadius: 18, background: "#E4E4EB", padding: "11px 14px", display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 42, height: 42, borderRadius: 13, background: "#FFFFFF", display: "grid", placeItems: "center" }}>
              {mark(31, true)}
            </div>
            <div>
              <div style={{ ...labelStyle, color: colors.muted, marginBottom: 6 }}>МОНО</div>
              <div style={{ fontSize: 12, color: "#484A53" }}>Один цвет</div>
            </div>
          </div>
          <div style={{ height: 86, boxSizing: "border-box", borderRadius: 18, background: "#E4E4EB", padding: "10px 14px", display: "flex", alignItems: "center", gap: 13 }}>
            <div style={{ width: 44, height: 44, borderRadius: 13, background: "#FFFFFF", display: "grid", placeItems: "center" }}>
              {mark(32)}
            </div>
            <div>
              <div style={{ ...labelStyle, color: colors.muted, marginBottom: 5 }}>ТЕСТ 32 PX</div>
              <div style={{ fontSize: 12, color: "#484A53" }}>Иконка приложения</div>
            </div>
          </div>
        </div>
      </section>

      <footer style={{ marginTop: 17, paddingTop: 13, borderTop: `1px solid ${colors.line}`, display: "grid", gridTemplateColumns: "1.35fr 1fr", gap: 20 }}>
        <div>
          <div style={{ ...labelStyle, color: "#248A3D", marginBottom: 6 }}>ИДЕЯ</div>
          <p style={{ margin: 0, fontSize: 12, lineHeight: 1.45, color: "#484A53" }}>
            Три знакомых цвета соединяются в одну S-линию: привычки, навыки и рефлексия идут вместе.
          </p>
        </div>
        <div>
          <div style={{ ...labelStyle, color: "#D30F45", marginBottom: 6 }}>КОМПРОМИСС</div>
          <p style={{ margin: 0, fontSize: 12, lineHeight: 1.45, color: "#484A53" }}>
            Буква S менее буквальна, чем кольца; связь с приложением сохраняют знакомые цвета.
          </p>
        </div>
      </footer>
    </main>
  );
}
