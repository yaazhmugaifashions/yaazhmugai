/* ------------------------------------------------------------------
   Placeholder artwork — drawn in SVG so the site works with no image
   files. Replace <ProductArt/> with <img src=...> once real shoots exist.
------------------------------------------------------------------- */

function hexToRgb(h) {
  const n = parseInt(h.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return "#" + c.map(v => v.toString(16).padStart(2, "0")).join("");
}
function useSvgId(prefix) {
  const id = React.useId();
  return prefix + id.replace(/[^a-zA-Z0-9]/g, "");
}

function PatternDef({ id, kind, base, accent, scale = 1 }) {
  const s = 24 * scale;
  const a = accent, b = base;
  const light = mix(base, "#ffffff", 0.25);
  const dark = mix(base, "#000000", 0.18);
  let body;
  switch (kind) {
    case "zari":
      body = <>
        <rect width="24" height="24" fill={b} />
        <path d="M0 24 L24 0" stroke={dark} strokeWidth="1" opacity=".5" />
        <path d="M12 6 L16 12 L12 18 L8 12 Z" fill={a} opacity=".85" />
        <circle cx="0" cy="0" r="1.4" fill={a} /><circle cx="24" cy="24" r="1.4" fill={a} />
      </>; break;
    case "buta":
      body = <>
        <rect width="24" height="24" fill={b} />
        <path d="M12 5 C17 7 17 14 12 17 C9 15 9 11 12 10 C13 9 12 7 12 5Z" fill={a} opacity=".9" />
        <circle cx="3" cy="21" r="1.3" fill={a} opacity=".7" />
      </>; break;
    case "stripe":
      body = <>
        <rect width="24" height="24" fill={b} />
        <rect x="2" width="3" height="24" fill={a} opacity=".55" />
        <rect x="9" width="1" height="24" fill={a} opacity=".8" />
        <rect x="16" width="6" height="24" fill={light} opacity=".5" />
      </>; break;
    case "dots":
      body = <>
        <rect width="24" height="24" fill={b} />
        <circle cx="6" cy="6" r="2.2" fill={a} opacity=".85" />
        <circle cx="18" cy="18" r="2.2" fill={a} opacity=".85" />
      </>; break;
    case "checks":
      body = <>
        <rect width="24" height="24" fill={b} />
        <rect width="24" height="7" y="4" fill={a} opacity=".28" />
        <rect width="7" height="24" x="4" fill={a} opacity=".28" />
        <rect width="24" height="1" y="17" fill={a} opacity=".7" />
        <rect width="1" height="24" x="17" fill={a} opacity=".7" />
      </>; break;
    case "leaf":
      body = <>
        <rect width="24" height="24" fill={b} />
        <path d="M4 18 Q6 8 16 6 Q14 16 4 18Z" fill={a} opacity=".7" />
        <path d="M4 18 L14 8" stroke={b} strokeWidth=".8" />
      </>; break;
    case "wave":
      body = <>
        <rect width="24" height="24" fill={b} />
        <path d="M0 8 Q6 3 12 8 T24 8" fill="none" stroke={a} strokeWidth="1.6" opacity=".75" />
        <path d="M0 18 Q6 13 12 18 T24 18" fill="none" stroke={light} strokeWidth="1.2" opacity=".7" />
      </>; break;
    case "kolam":
    default:
      body = <>
        <rect width="24" height="24" fill={b} />
        <circle cx="6" cy="6" r="1.3" fill={a} /><circle cx="18" cy="6" r="1.3" fill={a} />
        <circle cx="6" cy="18" r="1.3" fill={a} /><circle cx="18" cy="18" r="1.3" fill={a} />
        <path d="M12 2 Q20 6 12 12 Q4 18 12 22 M2 12 Q6 4 12 12 Q18 20 22 12" fill="none" stroke={a} strokeWidth=".9" opacity=".8" />
      </>;
  }
  return (
    <pattern id={id} width={s} height={s} patternUnits="userSpaceOnUse" viewBox="0 0 24 24">
      {body}
    </pattern>
  );
}

const SKIN = "#a8705a";
const HAIR = "#1d1418";

function Figure({ sil, fill, base, accent }) {
  const deep = mix(base, "#000000", 0.32);
  const border = accent;
  const head = <>
    <circle cx="168" cy="58" r="13" fill={HAIR} />
    <circle cx="150" cy="76" r="21" fill={SKIN} />
    <path d="M129 74 Q132 50 152 52 Q170 54 171 72 Q160 62 140 66 Q133 70 129 74Z" fill={HAIR} />
    <circle cx="170" cy="60" r="3" fill="#f4efe2" /><circle cx="174" cy="55" r="2.5" fill="#f4efe2" /><circle cx="165" cy="53" r="2.5" fill="#f4efe2" />
    <rect x="143" y="94" width="14" height="18" fill={SKIN} />
  </>;
  const shadow = <ellipse cx="150" cy="378" rx="78" ry="9" fill="#000" opacity=".12" />;

  if (sil === "dupatta") {
    return <g>
      <rect x="48" y="54" width="204" height="6" rx="3" fill={deep} />
      <path d="M62 60 L238 60 Q252 210 232 360 L68 360 Q48 210 62 60Z" fill={fill} />
      <path d="M100 60 Q92 210 104 360 M150 60 Q140 210 152 360 M200 60 Q210 210 196 360" stroke={deep} strokeWidth="2" opacity=".25" fill="none" />
      <rect x="66" y="336" width="168" height="24" fill={border} opacity=".9" />
      {Array.from({ length: 12 }).map((_, i) => (
        <path key={i} d={`M${74 + i * 14} 360 l0 16`} stroke={border} strokeWidth="3" strokeLinecap="round" />
      ))}
    </g>;
  }

  let garment;
  if (sil === "kurta") {
    garment = <>
      <path d="M120 304 L180 304 L175 372 L157 372 L150 322 L143 372 L125 372 Z" fill={deep} />
      <path d="M113 116 L88 196 L101 201 L121 146 Z" fill={fill} /><path d="M187 116 L212 196 L199 201 L179 146 Z" fill={fill} />
      <circle cx="94" cy="205" r="6" fill={SKIN} /><circle cx="206" cy="205" r="6" fill={SKIN} />
      <path d="M112 115 Q150 104 188 115 L198 180 L210 306 L90 306 L102 180 Z" fill={fill} />
      <rect x="92" y="292" width="116" height="10" fill={border} opacity=".9" />
      <path d="M144 112 L150 150 L156 112" fill="none" stroke={border} strokeWidth="2.5" />
      <path d="M118 117 Q138 210 98 340 L114 344 Q150 210 132 114 Z" fill={border} opacity=".55" />
    </>;
  } else if (sil === "dress") {
    garment = <>
      <path d="M116 116 L100 160 L114 166 L124 132 Z" fill={fill} /><path d="M184 116 L200 160 L186 166 L176 132 Z" fill={fill} />
      <path d="M102 164 L96 230" stroke={SKIN} strokeWidth="9" strokeLinecap="round" />
      <path d="M198 164 L204 230" stroke={SKIN} strokeWidth="9" strokeLinecap="round" />
      <path d="M118 115 Q150 104 182 115 L178 188 L122 188 Z" fill={fill} />
      <path d="M122 186 L178 186 L222 360 Q150 378 78 360 Z" fill={fill} />
      <rect x="120" y="182" width="60" height="7" rx="3" fill={border} />
      <path d="M80 352 Q150 370 220 352" stroke={border} strokeWidth="6" fill="none" />
    </>;
  } else if (sil === "saree") {
    garment = <>
      <path d="M116 118 L96 200" stroke={SKIN} strokeWidth="10" strokeLinecap="round" />
      <path d="M184 118 L206 196" stroke={SKIN} strokeWidth="10" strokeLinecap="round" />
      <path d="M121 114 Q150 106 179 114 L177 160 L123 160 Z" fill={deep} />
      <path d="M124 186 Q150 180 176 186 Q206 280 202 372 L98 372 Q94 280 124 186Z" fill={fill} />
      <path d="M140 250 L136 372 M150 250 L150 372 M160 250 L164 372" stroke={deep} strokeWidth="1.5" opacity=".35" />
      <rect x="98" y="352" width="104" height="20" fill={border} />
      <path d="M182 112 L200 120 L132 252 L100 240 Z" fill={fill} />
      <path d="M182 112 L200 120 L132 252 L122 248 Z" fill={border} opacity=".9" />
      <rect x="123" y="160" width="54" height="26" fill={SKIN} />
    </>;
  } else if (sil === "coord") {
    garment = <>
      <path d="M108 116 L84 186 L98 192 L118 140 Z" fill={fill} /><path d="M192 116 L216 186 L202 192 L182 140 Z" fill={fill} />
      <circle cx="90" cy="196" r="6" fill={SKIN} /><circle cx="210" cy="196" r="6" fill={SKIN} />
      <path d="M112 222 L188 222 L202 372 L158 372 L150 262 L142 372 L98 372 Z" fill={fill} />
      <path d="M108 115 Q150 104 192 115 L198 218 L102 218 Z" fill={fill} />
      <rect x="102" y="210" width="96" height="8" fill={border} opacity=".85" />
      <path d="M98 364 L142 364 M158 364 L202 364" stroke={border} strokeWidth="6" />
    </>;
  } else { // top
    garment = <>
      <path d="M124 252 L176 252 L172 372 L156 372 L150 290 L144 372 L128 372 Z" fill="#2c2a3a" />
      <path d="M114 116 L94 176 L106 181 L122 140 Z" fill={fill} /><path d="M186 116 L206 176 L194 181 L178 140 Z" fill={fill} />
      <path d="M99 180 L94 236" stroke={SKIN} strokeWidth="9" strokeLinecap="round" />
      <path d="M201 180 L206 236" stroke={SKIN} strokeWidth="9" strokeLinecap="round" />
      <path d="M114 115 Q150 104 186 115 L194 180 L200 262 L100 262 Z" fill={fill} />
      <path d="M100 256 L200 256" stroke={border} strokeWidth="5" />
      <circle cx="150" cy="128" r="2.5" fill={border} /><circle cx="150" cy="142" r="2.5" fill={border} />
    </>;
  }
  return <g>{shadow}{garment}{head}</g>;
}

function ProductArt({ product, colorIndex = 0, view = "front", className = "" }) {
  const pid = useSvgId("p");
  const c = product.colors[colorIndex] || product.colors[0];
  const base = c.hex, accent = c.accent;
  const bgTop = mix(base, "#fbf6ec", 0.86);
  const bgBot = mix(base, "#fbf6ec", 0.7);
  const arch = mix(base, "#fbf6ec", 0.55);

  if (view === "detail") {
    return (
      <svg className={"art " + className} viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`${product.name} fabric detail`}>
        <defs><PatternDef id={pid} kind={product.pattern} base={base} accent={accent} scale={2.4} /></defs>
        <rect width="300" height="400" fill={`url(#${pid})`} />
        <rect y="300" width="300" height="56" fill={accent} />
        <rect y="306" width="300" height="3" fill={base} opacity=".5" />
        <rect y="347" width="300" height="3" fill={base} opacity=".5" />
        {Array.from({ length: 15 }).map((_, i) => (
          <path key={i} d={`M${i * 21 + 4} 328 l8 -8 l8 8 l-8 8z`} fill={base} opacity=".55" />
        ))}
        <rect width="300" height="400" fill="url(#grain)" opacity=".35" />
      </svg>
    );
  }

  if (view === "mood") {
    const sky = mix(base, "#000000", 0.25);
    return (
      <svg className={"art " + className} viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`${product.name} styled`}>
        <defs><PatternDef id={pid} kind={product.pattern} base={base} accent={accent} /></defs>
        <rect width="300" height="400" fill={sky} />
        <circle cx="222" cy="96" r="54" fill={accent} opacity=".85" />
        <path d="M0 300 Q80 260 150 290 T300 280 L300 400 L0 400Z" fill={mix(sky, "#000", .3)} />
        <g transform="translate(-28 18) scale(1.02)"><Figure sil={product.silhouette} fill={`url(#${pid})`} base={base} accent={accent} /></g>
      </svg>
    );
  }

  return (
    <svg className={"art " + className} viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`${product.name} in ${c.name}`}>
      <defs>
        <linearGradient id={pid + "g"} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={bgTop} /><stop offset="1" stopColor={bgBot} />
        </linearGradient>
        <PatternDef id={pid} kind={product.pattern} base={base} accent={accent} />
      </defs>
      <rect width="300" height="400" fill={`url(#${pid}g)`} />
      <path d="M60 400 L60 150 Q60 40 150 30 Q240 40 240 150 L240 400Z" fill={arch} opacity=".55" />
      <path d="M60 150 Q60 40 150 30 Q240 40 240 150" fill="none" stroke={accent} strokeWidth="1.2" strokeDasharray="2 5" opacity=".7" />
      <g transform={view === "back" ? "translate(300 0) scale(-1 1)" : undefined}>
        <Figure sil={product.silhouette} fill={`url(#${pid})`} base={base} accent={accent} />
      </g>
    </svg>
  );
}

/* Landscape art for the five Ainthinai chapters */
function LandscapeArt({ id, className = "" }) {
  const L = LANDSCAPES.find(l => l.id === id);
  const [a, b, c] = L.colors;
  const g = useSvgId("l");
  let scene;
  switch (id) {
    case "kurinji":
      scene = <>
        <circle cx="230" cy="120" r="40" fill={c} opacity=".9" />
        <path d="M0 300 L80 170 L150 250 L220 140 L300 260 L300 400 L0 400Z" fill={b} />
        <path d="M0 340 L60 260 L130 320 L210 230 L300 330 L300 400 L0 400Z" fill={a} />
        {Array.from({ length: 18 }).map((_, i) => <circle key={i} cx={10 + i * 17} cy={370 - (i % 3) * 8} r="4" fill="#b8a6ee" />)}
      </>; break;
    case "mullai":
      scene = <>
        <circle cx="80" cy="110" r="34" fill={c} />
        {[30, 90, 150, 210, 270].map((x, i) => <g key={x}>
          <rect x={x - 3} y={250 - i % 2 * 20} width="6" height="150" fill={a} />
          <ellipse cx={x} cy={230 - i % 2 * 20} rx="34" ry="62" fill={i % 2 ? a : b} />
        </g>)}
        <rect y="360" width="300" height="40" fill={a} />
        {Array.from({ length: 14 }).map((_, i) => <circle key={i} cx={12 + i * 21} cy={372} r="3.5" fill={c} />)}
      </>; break;
    case "marutham":
      scene = <>
        <circle cx="150" cy="150" r="56" fill={b} />
        {Array.from({ length: 7 }).map((_, i) => <path key={i} d={`M0 ${230 + i * 26} Q150 ${215 + i * 26} 300 ${230 + i * 26} L300 400 L0 400Z`} fill={i % 2 ? a : mix(a, "#ffffff", .25)} opacity={0.75 + i * 0.03} />)}
      </>; break;
    case "neithal":
      scene = <>
        <circle cx="210" cy="140" r="44" fill={c} />
        {Array.from({ length: 6 }).map((_, i) => <path key={i} d={`M0 ${240 + i * 28} Q37 ${226 + i * 28} 75 ${240 + i * 28} T150 ${240 + i * 28} T225 ${240 + i * 28} T300 ${240 + i * 28} L300 400 L0 400Z`} fill={i % 2 ? a : b} />)}
        <path d="M0 380 Q150 350 300 380 L300 400 L0 400Z" fill={c} />
      </>; break;
    default:
      scene = <>
        <circle cx="150" cy="170" r="70" fill={b} />
        <path d="M0 290 Q90 230 170 280 T300 260 L300 400 L0 400Z" fill={mix(a, "#ffffff", .25)} />
        <path d="M0 340 Q100 290 200 330 T300 320 L300 400 L0 400Z" fill={a} />
        <path d="M240 330 l0 -50 m0 20 l-10 -8 m10 18 l10 -10" stroke={mix(a, "#000", .4)} strokeWidth="4" strokeLinecap="round" />
      </>;
  }
  return (
    <svg className={"art " + className} viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`${L.name} — ${L.land}`}>
      <defs><linearGradient id={g} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={mix(c, "#ffffff", .3)} /><stop offset="1" stopColor={mix(b, c, .5)} /></linearGradient></defs>
      <rect width="300" height="400" fill={`url(#${g})`} />
      {scene}
    </svg>
  );
}

/* Global film-grain filter, mounted once */
function SvgDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <defs>
        <filter id="grainF"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch" /><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .5 0" /></filter>
        <pattern id="grain" width="300" height="400" patternUnits="userSpaceOnUse"><rect width="300" height="400" filter="url(#grainF)" /></pattern>
      </defs>
    </svg>
  );
}
