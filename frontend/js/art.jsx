/* ------------------------------------------------------------------
   Product pictures. <ProductArt/> shows the product's photo when one is
   added in the admin panel, and a drawn stand-in when there are none.
------------------------------------------------------------------- */

const RAIL_Y = 24; // where the hanger hooks on, in the 300 x 400 drawing

function hexToRgb(h) {
  const n = parseInt(h.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
const lum = h => { const [r, g, b] = hexToRgb(h); return (r * .299 + g * .587 + b * .114) / 255; };
/* ground behind a drawing: a quiet studio neutral with a breath of the garment's colour */
const GROUND = "#efe6d8"; // the same quiet ground behind every piece

function useSvgId(prefix) {
  const id = React.useId();
  return prefix + id.replace(/[^a-zA-Z0-9]/g, "") + "_"; // the underscore keeps suffixed ids unique
}

function PatternDef({ id, kind, base: b, accent: a, scale = 1 }) {
  const s = 22 * scale;
  const light = mix(b, "#ffffff", .28), dark = mix(b, "#000000", .16);
  let body;
  switch (kind) {
    case "zari":
      body = <>
        <path d="M12 7 L15 12 L12 17 L9 12 Z" fill={a} />
        <path d="M0 -3 L2 0 L0 3 L-2 0 Z M24 -3 L26 0 L24 3 L22 0 Z M0 21 L2 24 L0 27 L-2 24 Z M24 21 L26 24 L24 27 L22 24 Z" fill={a} opacity=".75" />
      </>; break;
    case "buta":
      body = <>
        <path d="M11 4 C17 6 18 14 12 18 C7 16 7 11 11 10 C13 9 12 6 11 4Z" fill={a} />
        <circle cx="12" cy="13.5" r="1.6" fill={b} /><circle cx="2" cy="22" r="1.2" fill={a} opacity=".8" />
      </>; break;
    case "stripe":
      body = <><rect x="3" width="3.4" height="24" fill={a} opacity=".75" /><rect x="15" width="1.2" height="24" fill={a} opacity=".9" /></>; break;
    case "dots":
      body = <><circle cx="6" cy="6" r="2.5" fill={a} /><circle cx="18" cy="18" r="2.5" fill={a} /></>; break;
    case "checks":
      body = <>
        <rect width="24" height="9" fill={a} opacity=".34" /><rect width="9" height="24" fill={a} opacity=".34" />
        <rect width="24" height="1" y="16" fill={a} opacity=".75" /><rect width="1" height="24" x="16" fill={a} opacity=".75" />
      </>; break;
    case "leaf":
      body = <>
        <path d="M3 13 Q5 3 14 2 Q12 11 3 13Z" fill={a} opacity=".85" /><path d="M3 13 L11 5" stroke={b} strokeWidth=".9" />
        <path d="M13 23 Q14 15 22 14 Q21 21 13 23Z" fill={a} opacity=".55" />
      </>; break;
    case "wave":
      body = <>
        <path d="M0 7 Q6 1 12 7 T24 7" fill="none" stroke={a} strokeWidth="1.9" opacity=".9" />
        <path d="M0 19 Q6 13 12 19 T24 19" fill="none" stroke={light} strokeWidth="1.4" />
      </>; break;
    default: // trellis
      body = <>
        <path d="M0 12 L12 0 L24 12 L12 24 Z" fill="none" stroke={a} strokeWidth="1.2" opacity=".85" />
        <circle cx="12" cy="12" r="3" fill={a} /><circle cx="12" cy="12" r="1.2" fill={dark} />
        <path d="M0 -3 l3 3 l-3 3 M24 -3 l-3 3 l3 3 M0 21 l3 3 M24 21 l-3 3" stroke={a} strokeWidth="1" fill="none" />
      </>;
  }
  return (
    <pattern id={id} width={s} height={s} patternUnits="userSpaceOnUse" viewBox="0 0 24 24">
      <rect width="24" height="24" fill={b} />{body}
    </pattern>
  );
}

/* a soft wedge of shade that widens as the cloth falls */
const fold = (x1, y1, x2, y2, w) => {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  return `M${x1} ${y1} Q${mx - w * .35} ${my} ${x2 - w} ${y2} L${x2 + w} ${y2} Q${mx + w * .35} ${my} ${x1} ${y1}Z`;
};
const flip = { transform: "translate(300 0) scale(-1 1)" };

const SHAPES = {
  dress: {
    body: "M126 66 L100 76 Q105 100 106 124 Q113 146 113 168 Q92 270 54 364 Q78 378 104 370 Q128 382 150 373 Q174 382 198 370 Q222 378 246 364 Q208 270 187 168 Q187 146 194 124 Q195 100 200 76 L174 66 Q168 90 150 108 Q132 90 126 66Z",
    sleeve: "M101 75 Q76 84 60 120 Q56 131 64 136 Q86 136 107 127 Q105 100 101 75Z",
    neck: "M126 66 Q150 78 174 66 Q168 90 150 108 Q132 90 126 66Z",
    folds: [[128, 178, 92, 376, 11], [146, 178, 140, 380, 9], [170, 178, 196, 376, 12]],
    lights: [[118, 178, 70, 370, 7], [158, 178, 168, 380, 6]],
  },
  kurta: {
    body: "M128 65 L100 75 Q106 108 106 140 Q108 172 103 212 L92 308 Q150 316 208 308 L197 212 Q192 172 194 140 Q194 108 200 75 L172 65 Q150 92 128 65Z",
    sleeve: "M101 74 Q82 82 74 110 L50 196 Q62 208 80 205 L107 138 Q106 102 101 74Z",
    neck: "M128 65 Q150 75 172 65 Q150 92 128 65Z",
    under: "M108 290 L98 376 Q118 383 138 377 L150 312 L162 377 Q182 383 202 377 L192 290Z",
    folds: [[124, 170, 112, 312, 7], [168, 160, 176, 312, 8]],
    lights: [[112, 170, 100, 310, 4], [146, 180, 144, 312, 5]],
  },
  top: {
    body: "M128 65 L99 76 Q105 106 105 138 L92 286 Q150 302 208 286 L195 138 Q195 106 201 76 L172 65 Q150 90 128 65Z",
    sleeve: "M100 75 Q78 84 68 114 L52 178 Q66 191 86 187 L106 136 Q105 102 100 75Z",
    neck: "M128 65 Q150 75 172 65 Q150 90 128 65Z",
    folds: [[122, 150, 112, 296, 8], [174, 150, 182, 296, 9]],
    lights: [[110, 150, 100, 292, 4], [162, 170, 162, 298, 5]],
  },
  coord: {
    body: "M126 66 L98 76 Q104 108 104 138 L97 214 Q150 222 203 214 L196 138 Q196 108 202 76 L174 66 L150 98Z",
    sleeve: "M99 75 Q78 84 68 112 L54 164 Q70 176 91 171 L105 132 Q104 100 99 75Z",
    neck: "M126 66 Q150 76 174 66 L150 98Z",
    under: "M106 204 L194 204 Q208 290 216 372 Q190 382 159 376 L150 258 L141 376 Q110 382 84 372 Q92 290 106 204Z",
    underFabric: true,
    folds: [[124, 130, 116, 216, 6], [176, 130, 182, 216, 7]],
    lights: [[112, 140, 104, 214, 3]],
    underFolds: [[124, 222, 108, 378, 7], [178, 222, 194, 378, 8]],
  },
  saree: {
    body: "M86 78 Q150 66 214 78 L224 352 Q150 370 76 352Z",
    back: "M100 82 L206 82 L236 372 Q160 388 92 374Z",
    folds: [[104, 84, 98, 360, 6], [132, 80, 128, 362, 7], [164, 78, 166, 364, 7], [194, 80, 202, 360, 6]],
    lights: [[118, 82, 112, 360, 4], [148, 78, 147, 364, 4], [180, 78, 185, 362, 4]],
  },
  dupatta: {
    body: "M136 76 Q176 66 202 80 L214 350 Q174 362 134 350Z",
    back: "M98 80 Q128 66 166 76 L164 288 Q126 298 86 288Z",
    folds: [[150, 80, 148, 356, 6], [180, 78, 186, 356, 7]],
    lights: [[165, 78, 166, 356, 4], [194, 80, 204, 352, 3]],
  },
};

function Hanger({ flat }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={`M150 54 V45 Q150 40 155 37 Q162 32 160 ${RAIL_Y + 1} Q157 ${RAIL_Y - 8} 149 ${RAIL_Y - 7} Q141 ${RAIL_Y - 5} 141 ${RAIL_Y + 2}`} stroke="#97897f" strokeWidth="3" />
      {flat
        ? <path d="M150 54 L80 77 M150 54 L220 77 M80 77 H220" stroke="#b98754" strokeWidth="6" />
        : <path d="M96 80 Q122 56 150 54 Q178 56 204 80" stroke="#b98754" strokeWidth="9" />}
    </g>
  );
}

function Garment({ sil, fill, base, accent, back, uid }) {
  const g = SHAPES[sil];
  const deep = mix(base, "#000000", .38);
  const trim = accent;
  const drape = sil === "saree" || sil === "dupatta";
  const clip = `url(#${uid}c)`, shade = `url(#${uid}s)`, deepFill = `url(#${uid}d)`;
  const folds = (list, o, color) => list && list.map((f, i) => <path key={i} d={fold(...f)} fill={color} opacity={o} />);
  const under = g.underFabric ? fill : deepFill;

  return (
    <g>
      <defs>
        <clipPath id={uid + "c"}><path d={g.body} /></clipPath>
        <linearGradient id={uid + "s"}><stop offset="0" stopColor="#fff" stopOpacity=".12" /><stop offset=".4" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".26" /></linearGradient>
        <linearGradient id={uid + "d"} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={mix(base, "#000000", .22)} /><stop offset="1" stopColor={mix(base, "#000000", .42)} /></linearGradient>
      </defs>
      <Hanger flat={drape} />

      {g.under && <>
        <path d={g.under} fill={under} />
        {folds(g.underFolds, .14, "#000")}
        <path d={g.under} fill={shade} />
        {g.underFabric && <path d="M106 211 Q150 220 194 211 L196 232 Q150 238 104 232Z" fill="#000" opacity=".2" />}
        {g.underFabric && <path d="M85 366 Q112 375 141 369 M159 369 Q190 375 215 366" stroke={trim} strokeWidth="4" fill="none" />}
      </>}

      {g.sleeve && [null, flip].map((t, i) => (
        <g key={i} {...(t || {})}>
          <path d={g.sleeve} fill={fill} />
          <path d={g.sleeve} fill="#000" opacity={i ? .2 : .07} />
        </g>
      ))}
      {g.sleeve && sil !== "dress" && [null, flip].map((t, i) => (
        <path key={i} {...(t || {})} fill="none" stroke={trim} strokeWidth="5"
          d={sil === "kurta" ? "M52 191 Q64 203 81 200" : sil === "top" ? "M54 173 Q68 186 87 182" : "M56 159 Q72 171 92 166"} />
      ))}
      {sil === "dress" && [null, flip].map((t, i) => <path key={i} {...(t || {})} d="M60 127 Q84 130 107 122" fill="none" stroke={trim} strokeWidth="3.5" />)}

      {g.back && <>
        <path d={g.back} fill={sil === "dupatta" ? fill : deepFill} />
        {sil === "dupatta" && <><path d={g.back} fill="#000" opacity=".2" /><path d="M87 278 Q126 288 164 278" stroke={trim} strokeWidth="12" fill="none" /></>}
        {sil === "saree" && <path d="M93 366 Q160 380 235 364" stroke={trim} strokeWidth="7" fill="none" />}
      </>}

      <path d={g.body} fill={fill} />
      <g clipPath={clip}>
        {sil === "saree" && <>
          <path d="M74 286 Q150 302 226 286 L228 372 L72 372Z" fill={trim} />
          <path d="M74 300 Q150 316 226 300 M74 306 Q150 322 226 306 M74 334 Q150 350 226 334 M74 340 Q150 356 226 340" stroke={base} strokeWidth="2" fill="none" />
          {Array.from({ length: 10 }).map((_, i) => <path key={i} d={`M${84 + i * 14.6} ${322 + Math.sin((i + .5) / 10 * Math.PI) * 8} l5 -7 l5 7 l-5 7z`} fill={base} />)}
          <path d="M86 70 L96 70 L88 372 L72 372Z M204 70 L214 70 L230 372 L212 372Z" fill={trim} />
        </>}
        {sil === "dupatta" && <>
          <path d="M130 318 Q174 330 216 318 L218 366 L130 366Z" fill={trim} />
          <path d="M130 326 Q174 338 216 326 M130 340 Q174 352 216 340" stroke={base} strokeWidth="2" fill="none" />
        </>}
        {folds(g.folds, .15, "#000")}
        {folds(g.lights, .16, "#fff")}
        {sil === "dress" && <>
          <path d="M40 262 Q150 282 260 262 L260 270 Q150 290 40 270Z" fill="#000" opacity=".16" />
          <path d="M40 261 Q150 281 260 261" stroke={trim} strokeWidth="2.5" fill="none" />
          <path d="M54 360 Q78 374 104 366 Q128 378 150 369 Q174 378 198 366 Q222 374 246 360" stroke={trim} strokeWidth="9" fill="none" />
        </>}
        {sil === "kurta" && <path d="M90 299 Q150 307 210 299" stroke={trim} strokeWidth="9" fill="none" />}
        {sil === "top" && <path d="M90 279 Q150 295 210 279" stroke={trim} strokeWidth="6" fill="none" />}
        {sil === "coord" && <path d="M158 146 h26 v26 q-13 6 -26 0z" fill="#000" opacity=".12" />}
      </g>
      <path d={g.body} fill={shade} />

      {g.neck && <path d={g.neck} fill={back ? fill : deep} stroke={back ? fill : "none"} strokeWidth="1.5" />}
      {sil === "dress" && <>
        {!back && <path d="M126 66 Q132 90 150 108 Q168 90 174 66" stroke={trim} strokeWidth="4" fill="none" />}
        <path d="M112 163 Q150 171 188 163 L187 173 Q150 181 113 173Z" fill={trim} />
        {!back && <path d="M140 172 Q134 196 126 214 M144 172 Q144 200 140 222" stroke={trim} strokeWidth="4" strokeLinecap="round" fill="none" />}
      </>}
      {(sil === "kurta" || sil === "top") && !back && <>
        <path d="M128 65 Q150 92 172 65" stroke={trim} strokeWidth="4.5" fill="none" />
        <path d={`M145 79 H155 V${sil === "top" ? 168 : 146} L150 ${sil === "top" ? 174 : 152} L145 ${sil === "top" ? 168 : 146}Z`} fill={trim} />
        {[94, 110, 126, 142, 158].slice(0, sil === "top" ? 5 : 3).map(y => <circle key={y} cx="150" cy={y} r="1.9" fill={deep} />)}
      </>}
      {sil === "coord" && !back && <>
        <path d="M150 98 V217" stroke="#000" strokeWidth="1.6" opacity=".35" />
        {[114, 138, 162, 186].map(y => <circle key={y} cx="145" cy={y} r="2.6" fill={trim} />)}
        <path d="M126 64 L150 98 L131 112 L117 70Z M174 64 L150 98 L169 112 L183 70Z" fill={fill} />
        <path d="M126 64 L150 98 L131 112 L117 70Z M174 64 L150 98 L169 112 L183 70Z" fill="none" stroke={trim} strokeWidth="2.4" strokeLinejoin="round" />
      </>}
      {back && g.neck && <path d="M127 65 Q150 76 173 65" stroke={trim} strokeWidth="5" fill="none" />}

      {sil === "kurta" && (
        <g transform={back ? flip.transform : undefined}>
          <path d="M170 62 Q188 60 201 75 Q221 190 212 336 Q194 344 174 338 Q186 190 170 62Z" fill={trim} />
          <path d="M184 64 Q205 190 196 340 M176 63 Q196 190 184 339" stroke="#000" strokeWidth="3" opacity=".13" fill="none" />
          <path d="M175 318 Q194 324 213 316 M175 326 Q194 332 213 324" stroke={base} strokeWidth="3" fill="none" />
          {[0, 1, 2, 3, 4].map(i => <path key={i} d={`M${177 + i * 8.5} ${340 - (i === 4 ? 3 : 0)} v13`} stroke={trim} strokeWidth="3" strokeLinecap="round" />)}
        </g>
      )}
      {sil === "dupatta" && <>
        {Array.from({ length: 8 }).map((_, i) => <path key={i} d={`M${138 + i * 10.4} ${354 + Math.sin((i + .5) / 8 * Math.PI) * 4} v15`} stroke={trim} strokeWidth="3.4" strokeLinecap="round" />)}
        {Array.from({ length: 5 }).map((_, i) => <path key={i} d={`M${91 + i * 10} 291 v13`} stroke={trim} strokeWidth="3.4" strokeLinecap="round" />)}
      </>}
    </g>
  );
}

/* Photos for one colour of a product, or an empty list. A colour without photos of
   its own uses the ones marked for every colour, then whatever there is. */
function photosOf(product, colorIndex = 0) {
  const all = product.images || [], c = product.colors[colorIndex];
  const own = all.filter(i => c && i.colorId === c.id);
  const shared = all.filter(i => !i.colorId);
  return (own.length ? [...own, ...shared] : shared.length ? shared : all).map(i => i.url);
}
const DRAWN_SHOTS = 3; // front, back, close-up
const shotCount = (product, colorIndex) => photosOf(product, colorIndex).length || DRAWN_SHOTS;

/* shot: which picture to show, 0 being the main one */
function ProductArt({ product, colorIndex = 0, shot = 0, className = "" }) {
  const [broken, setBroken] = useState(null);
  const photos = photosOf(product, colorIndex);
  const src = photos[shot] || photos[0];
  const color = (product.colors[colorIndex] || product.colors[0]).name;
  if (src && broken !== src) {
    return <img className={"art " + className} src={src} alt={`${product.name} in ${color}`} loading="lazy" decoding="async" onError={() => setBroken(src)} />;
  }
  return <DrawnProduct product={product} colorIndex={colorIndex} shot={shot} className={className} />;
}

function DrawnProduct({ product, colorIndex, shot, className }) {
  const uid = useSvgId("p");
  const c = product.colors[colorIndex] || product.colors[0];
  const base = c.hex, accent = c.accent;
  const sil = product.silhouette, g = SHAPES[sil];
  const back = shot === 1, close = shot === 2;
  // full pieces sit centred with air around them; short tops are drawn a little larger
  const t = close ? "translate(-195 -86) scale(2.3)" : sil === "top" ? "translate(-3 42) scale(1.02)" : "translate(19 23) scale(.873)";
  return (
    <svg className={"art " + className} viewBox="0 0 300 400" preserveAspectRatio="xMidYMin slice" role="img" aria-label={`${product.name} in ${c.name}${back ? ", back" : close ? ", close-up" : ""}`}>
      <defs><PatternDef id={uid} kind={product.pattern} base={base} accent={accent} /></defs>
      <rect x="-60" y="-60" width="420" height="520" fill={GROUND} />
      <g transform={t}>
        <g transform="translate(9 8)" fill={mix(GROUND, "#3a2a20", .12)}>
          <path d={g.body} />{g.back && <path d={g.back} />}{g.under && <path d={g.under} />}
          {g.sleeve && <><path d={g.sleeve} /><path d={g.sleeve} {...flip} /></>}
        </g>
        {!close && <circle cx="150" cy={RAIL_Y + 1} r="5" fill="#7c5638" />}
        <Garment sil={sil} fill={`url(#${uid})`} base={base} accent={accent} back={back} uid={uid} />
      </g>
    </svg>
  );
}
