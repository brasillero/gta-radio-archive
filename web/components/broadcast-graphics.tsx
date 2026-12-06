import type { Station } from "../../src/catalog";

/** Small geometric radio-tuner emblem paired with the wordmark. */
export function BrandEmblem() {
  return (
    <svg
      className="brand-emblem"
      viewBox="0 0 36 28"
      width="30"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="1" y="2" width="34" height="24" rx="4" fill="#0E1D2F" stroke="#F3C76A" strokeWidth="2" />
      <rect x="5" y="6" width="26" height="5" rx="1" fill="#194CA3" />
      <line x1="17" y1="5" x2="17" y2="12" stroke="#D1412A" strokeWidth="2" />
      <rect x="5" y="14" width="6" height="7" rx="1" fill="#F3C76A" />
      <rect x="13" y="14" width="6" height="7" rx="1" fill="#F3C76A" />
      <rect x="21" y="14" width="10" height="7" rx="1" fill="#25405F" />
    </svg>
  );
}

/**
 * Panoramic geometric horizon silhouette + highway lane lines for the home masthead.
 * One unified Ink/Cobalt/Gold graphic frieze spanning five iconic radio eras & cities:
 * bridges & towers, art-deco palms, desert mesas, suspension span, and hillside observatory.
 */
export function CityHorizon() {
  return (
    <svg
      className="city-horizon"
      viewBox="0 0 1600 220"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      {/* Distant broadcast radio arcs */}
      <g opacity="0.28" fill="none" stroke="#7AA8EB" strokeWidth="1.5">
        <path d="M 90 184 A 230 230 0 0 1 510 184" />
        <path d="M 155 184 A 165 165 0 0 1 445 184" />
        <path d="M 1040 184 A 260 260 0 0 1 1520 184" />
        <path d="M 1115 184 A 185 185 0 0 1 1445 184" />
      </g>

      {/* Midground silhouette ridge — luminous cobalt */}
      <path
        d="M0 186 L0 136 L45 136 L45 106 L72 106 L72 86 L92 86 L92 128 L128 128 L128 98 L154 98 L154 144
           L215 144 L248 120 L280 144 L340 144 L340 112 L370 112 L370 90 L396 90 L396 138
           L460 138 L495 138 L525 112 L585 112 L615 142 L660 142 L695 104 L770 104 L808 146
           L865 146 L865 98 L896 98 L896 74 L924 74 L924 116 L955 116 L955 88 L982 88 L982 138
           L1075 138 L1115 106 L1170 94 L1230 112 L1270 142
           L1330 142 L1358 114 L1390 108 L1420 118 L1445 140 L1490 140 L1490 98 L1528 98 L1528 124 L1600 124 L1600 186 Z"
        fill="#1D4B8F"
        opacity="0.72"
      />

      {/* Foreground architectural landmarks — deep ink */}
      <g fill="#0D1C2E" opacity="0.92">
        {/* 1. Liberty City bridge + skyline */}
        <rect x="24" y="118" width="28" height="68" />
        <rect x="58" y="94" width="34" height="92" />
        <rect x="98" y="128" width="24" height="58" />
        <path d="M132 186 L156 104 L166 104 L190 186 Z" />
        <path d="M262 186 L286 104 L296 104 L320 186 Z" />
        <path d="M161 110 Q 226 158 291 110" fill="none" stroke="#0D1C2E" strokeWidth="4.5" />

        {/* 2. Vice City art-deco hotel + palms */}
        <rect x="372" y="108" width="54" height="78" />
        <rect x="386" y="94" width="26" height="14" />
        <rect x="434" y="128" width="42" height="58" />
        <path d="M498 186 Q 494 152 502 126" fill="none" stroke="#0D1C2E" strokeWidth="4.5" />
        <path d="M502 126 Q 484 118 474 130 M502 126 Q 492 110 479 116 M502 126 Q 518 114 528 126 M502 126 Q 520 124 526 136" fill="none" stroke="#0D1C2E" strokeWidth="3" strokeLinecap="round" />
        <path d="M538 186 Q 542 160 536 140" fill="none" stroke="#0D1C2E" strokeWidth="3.5" />
        <path d="M536 140 Q 520 134 512 144 M536 140 Q 550 132 558 142" fill="none" stroke="#0D1C2E" strokeWidth="2.5" strokeLinecap="round" />

        {/* 3. San Andreas mesas & highway overpass */}
        <polygon points="600,186 632,130 706,130 738,186" />
        <polygon points="730,186 756,146 812,146 836,186" />
        <rect x="645" y="162" width="175" height="7" />

        {/* 4. Liberty City 2008 towering skyline */}
        <rect x="886" y="112" width="26" height="74" />
        <rect x="918" y="70" width="36" height="116" />
        <rect x="933" y="44" width="6" height="26" />
        <rect x="960" y="98" width="30" height="88" />
        <rect x="996" y="124" width="28" height="62" />

        {/* 5. Los Santos hills, observatory dome & downtown towers */}
        <path d="M1120 186 Q 1210 104 1310 186 Z" />
        <path d="M1196 128 A 18 18 0 0 1 1232 128 Z" />
        <rect x="1188" y="128" width="52" height="14" />
        <rect x="1364" y="110" width="30" height="76" />
        <rect x="1400" y="86" width="38" height="100" />
        <rect x="1444" y="118" width="32" height="68" />
        <rect x="1484" y="132" width="44" height="54" />
      </g>

      {/* Warm gold skyline windows & broadcast spire beacon */}
      <g fill="#F3C76A" opacity="0.72">
        <rect x="66" y="106" width="4" height="4" />
        <rect x="76" y="106" width="4" height="4" />
        <rect x="66" y="118" width="4" height="4" />
        <rect x="386" y="120" width="26" height="2.5" />
        <rect x="386" y="130" width="26" height="2.5" />
        <rect x="926" y="82" width="5" height="5" />
        <rect x="938" y="82" width="5" height="5" />
        <rect x="926" y="96" width="5" height="5" />
        <rect x="938" y="110" width="5" height="5" />
        <rect x="1410" y="100" width="5" height="5" />
        <rect x="1422" y="100" width="5" height="5" />
        <rect x="1410" y="114" width="5" height="5" />
      </g>
      <circle cx="936" cy="43" r="3" fill="#D1412A" />

      {/* Highway horizon deck & gold centerline dashes */}
      <rect x="0" y="184" width="1600" height="36" fill="#0B1827" />
      <line x1="0" y1="185" x2="1600" y2="185" stroke="#3E74C4" strokeWidth="2" />
      <line
        x1="0"
        y1="201"
        x2="1600"
        y2="201"
        stroke="#F3C76A"
        strokeWidth="2.5"
        strokeDasharray="24 22"
        opacity="0.8"
      />
    </svg>
  );
}

/**
 * Precision illuminated FM Frequency Scale Dial integrated into the top faceplate
 * of the car-radio preset bank. Native HTML MHz markings prevent SVG text stretching,
 * while non-scaling-stroke SVG ticks and vermilion tuning needle stay razor sharp.
 */
export function FrequencyDial() {
  const majorFreqs = [88, 92, 96, 100, 104, 108];
  const tickCount = 40;
  const ticks = Array.from({ length: tickCount + 1 }, (_, i) => {
    const x = 16 + (i / tickCount) * 928;
    const isMajor = i % 8 === 0;
    const isMid = i % 4 === 0 && !isMajor;
    return { x, isMajor, isMid };
  });

  return (
    <div className="fm-dial" aria-hidden="true">
      <div className="fm-dial__badge">
        <span className="fm-dial__dot" />
        <span className="fm-dial__band">FM</span>
        <span className="fm-dial__stereo">STEREO</span>
      </div>

      <div className="fm-dial__scale-wrap">
        <div className="fm-dial__labels">
          {majorFreqs.map((freq) => (
            <span key={freq}>{freq}</span>
          ))}
        </div>
        <svg className="fm-dial__svg" viewBox="0 0 960 22" preserveAspectRatio="none" focusable="false">
          <line x1="12" y1="18" x2="948" y2="18" stroke="#365578" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          {ticks.map((tick, index) => (
            <line
              key={index}
              x1={tick.x}
              y1={tick.isMajor ? 2 : tick.isMid ? 7 : 11}
              x2={tick.x}
              y2="18"
              stroke={tick.isMajor ? "#F3C76A" : tick.isMid ? "#8EB1D9" : "#4E6E91"}
              strokeWidth={tick.isMajor ? 2 : 1.2}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        <span className="fm-dial__needle" />
      </div>

      <div className="fm-dial__meter">
        <span className="fm-dial__mhz">88–108 MHz</span>
        <span className="fm-dial__bars">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      </div>
    </div>
  );
}

/** Crisp geometric frequency ruler strip framing inner page banners. */
export function FrequencyRule() {
  const count = 48;
  return (
    <svg
      className="frequency-rule"
      viewBox="0 0 960 12"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      {Array.from({ length: count + 1 }, (_, i) => {
        const x = (i / count) * 960;
        const tall = i % 6 === 0;
        const med = i % 3 === 0 && !tall;
        return (
          <line
            key={i}
            x1={x}
            y1={tall ? 0 : med ? 4 : 7}
            x2={x}
            y2="12"
            stroke={tall ? "#F3C76A" : "#6F99CE"}
            strokeWidth={tall ? 2 : 1}
            opacity={tall ? 0.9 : 0.45}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
}

/** Geometric broadcast spectrum artwork for desktop station banners (1920px balance). */
export function StationWaveArt({ kind }: { kind: Station["kind"] }) {
  if (kind === "talk") {
    return (
      <svg className="banner-art" viewBox="0 0 360 130" aria-hidden="true" focusable="false">
        <g fill="none" stroke="#6E9EE3" strokeWidth="1.5" opacity="0.35">
          <circle cx="290" cy="65" r="24" />
          <circle cx="290" cy="65" r="44" />
          <circle cx="290" cy="65" r="64" />
          <circle cx="290" cy="65" r="84" />
        </g>
        <path
          d="M16 65 Q 52 24, 88 65 T 160 65 T 232 65"
          fill="none"
          stroke="#F3C76A"
          strokeWidth="2.5"
          opacity="0.7"
        />
        <path
          d="M16 65 Q 52 106, 88 65 T 160 65 T 232 65"
          fill="none"
          stroke="#7CA9EB"
          strokeWidth="1.8"
          opacity="0.5"
        />
        <circle cx="290" cy="65" r="9" fill="#F3C76A" />
        <circle cx="290" cy="65" r="3.5" fill="#172B42" />
      </svg>
    );
  }

  const heights = [22, 46, 72, 38, 86, 62, 102, 54, 78, 42, 92, 66, 36, 58, 82, 48, 30, 64, 44, 24];
  return (
    <svg className="banner-art" viewBox="0 0 360 130" aria-hidden="true" focusable="false">
      {/* Subtle horizontal studio grid lines */}
      <line x1="12" y1="65" x2="348" y2="65" stroke="#5D8BD0" strokeWidth="1" opacity="0.3" />
      <line x1="12" y1="30" x2="348" y2="30" stroke="#5D8BD0" strokeWidth="1" strokeDasharray="4 6" opacity="0.22" />
      <line x1="12" y1="100" x2="348" y2="100" stroke="#5D8BD0" strokeWidth="1" strokeDasharray="4 6" opacity="0.22" />
      {heights.map((h, i) => {
        const x = 20 + i * 16.5;
        const y = 65 - h / 2;
        const isAccent = i === 6 || i === 10 || i === 14;
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width="10"
            height={h}
            rx="2"
            fill={isAccent ? "#F3C76A" : "#3B70C4"}
            opacity={isAccent ? 0.85 : 0.45}
          />
        );
      })}
      <line x1="124" y1="8" x2="124" y2="122" stroke="#D1412A" strokeWidth="2.5" opacity="0.9" />
      <polygon points="118,8 130,8 124,16" fill="#D1412A" />
    </svg>
  );
}

/**
 * Geometric broadcast studio illustration for talk/custom stations that have no tracklist
 * (e.g., Chatterbox FM, Self Radio, Independence FM).
 */
export function BroadcastNoticeGraphic({ kind }: { kind: Station["kind"] }) {
  if (kind === "custom") {
    return (
      <svg className="notice-graphic" viewBox="0 0 120 76" width="120" height="76" aria-hidden="true" focusable="false">
        <rect x="4" y="8" width="112" height="60" rx="8" fill="#172B42" />
        <rect x="14" y="16" width="92" height="36" rx="4" fill="#EAF2FA" />
        <circle cx="40" cy="34" r="11" fill="#194CA3" />
        <circle cx="40" cy="34" r="4" fill="#F3C76A" />
        <circle cx="80" cy="34" r="11" fill="#194CA3" />
        <circle cx="80" cy="34" r="4" fill="#F3C76A" />
        <rect x="48" y="30" width="24" height="8" rx="2" fill="#172B42" />
        <rect x="34" y="56" width="52" height="6" rx="2" fill="#F3C76A" />
      </svg>
    );
  }
  return (
    <svg className="notice-graphic" viewBox="0 0 120 76" width="120" height="76" aria-hidden="true" focusable="false">
      <rect x="4" y="8" width="112" height="60" rx="8" fill="#172B42" />
      <g stroke="#F3C76A" strokeWidth="2.5" fill="none" strokeLinecap="round">
        <path d="M32 28c-4 6-4 14 0 20" />
        <path d="M23 22c-6 10-6 22 0 32" opacity="0.6" />
        <path d="M88 28c4 6 4 14 0 20" />
        <path d="M97 22c6 10 6 22 0 32" opacity="0.6" />
      </g>
      <rect x="51" y="18" width="18" height="26" rx="9" fill="#F3C76A" />
      <line x1="55" y1="26" x2="65" y2="26" stroke="#172B42" strokeWidth="2" />
      <line x1="55" y1="32" x2="65" y2="32" stroke="#172B42" strokeWidth="2" />
      <path d="M44 37a16 16 0 0 0 32 0" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="60" y1="53" x2="60" y2="61" stroke="#FFFFFF" strokeWidth="2.5" />
      <line x1="50" y1="61" x2="70" y2="61" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** Off-air FM static dial graphic for the 404 recovery page. */
export function OffAirDial() {
  return (
    <svg className="off-air-dial" viewBox="0 0 420 124" aria-hidden="true" focusable="false">
      <rect x="2" y="2" width="416" height="120" rx="10" fill="#172B42" stroke="#0E1D2F" strokeWidth="3" />
      <rect x="16" y="14" width="388" height="96" rx="6" fill="#0E1D2F" stroke="#2D4C70" strokeWidth="1.5" />
      {/* Top status strip cleanly separated from static wave */}
      <rect x="28" y="24" width="76" height="24" rx="4" fill="#F3C76A" />
      <text
        x="66"
        y="41"
        textAnchor="middle"
        fill="#172B42"
        fontSize="16"
        fontWeight="800"
        fontFamily="var(--font-head), sans-serif"
      >
        404 FM
      </text>
      <text
        x="116"
        y="40"
        fill="#D2E2F2"
        fontSize="13"
        fontWeight="600"
        fontFamily="var(--font-body), sans-serif"
      >
        No station on this frequency
      </text>
      <line x1="28" y1="56" x2="392" y2="56" stroke="#26405E" strokeWidth="1" />
      {/* Static waveform below divider */}
      <polyline
        points="28,74 52,74 60,62 68,85 76,68 84,80 94,74 124,74 132,60 140,86 148,66 156,82 166,74 202,74 210,65 218,82 228,74 264,74 272,61 280,86 288,68 298,74 334,74 342,64 350,84 360,74 392,74"
        fill="none"
        stroke="#5E91DB"
        strokeWidth="2.2"
        strokeLinejoin="round"
        opacity="0.82"
      />
      {/* Frequency ticks */}
      {Array.from({ length: 19 }, (_, i) => {
        const x = 32 + i * 20;
        const major = i % 3 === 0;
        return (
          <line
            key={i}
            x1={x}
            y1={major ? 92 : 97}
            x2={x}
            y2="104"
            stroke={major ? "#F3C76A" : "#4E6E91"}
            strokeWidth={major ? 2 : 1.2}
          />
        );
      })}
      {/* Off-scale vermilion needle */}
      <line x1="376" y1="16" x2="376" y2="108" stroke="#D1412A" strokeWidth="3.5" />
      <polygon points="369,16 383,16 376,25" fill="#D1412A" />
    </svg>
  );
}
