import type { WorldSlug } from "@/lib/worlds";
import { isWorldSlug } from "@/lib/worlds";

export type WorldSceneVariant = "hero" | "card" | "station" | "horizon";

interface WorldSceneFallbackProps {
  world: string;
  variant?: WorldSceneVariant;
  className?: string;
}

/**
 * Fallback layered SVG atmospheric diorama for each of the six GTA worlds.
 * Rendered only when a game's self-hosted artwork is absent or fails to load.
 */
export function WorldSceneFallback({ world, variant = "hero", className }: WorldSceneFallbackProps) {
  const slug: WorldSlug = isWorldSlug(world) ? world : "gta-v";
  const uid = `${slug}-${variant}`;
  const cls = ["world-scene", `world-scene--${slug}`, `world-scene--${variant}`, className ?? ""]
    .filter(Boolean)
    .join(" ");

  switch (slug) {
    case "gta-iii":
      return <Liberty2001Scene uid={uid} className={cls} />;
    case "gta-vice-city":
      return <ViceCity1986Scene uid={uid} className={cls} />;
    case "gta-san-andreas":
      return <SanAndreas1992Scene uid={uid} className={cls} />;
    case "gta-iv":
      return <Liberty2008Scene uid={uid} className={cls} />;
    case "gta-v":
      return <LosSantos2013Scene uid={uid} className={cls} />;
    case "gta-vi":
      return <Leonida2026Scene uid={uid} className={cls} />;
  }
}

function Liberty2001Scene({ uid, className }: { uid: string; className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 1200 340"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#09110F" />
          <stop offset="48%" stopColor="#162A24" />
          <stop offset="86%" stopColor="#264238" />
          <stop offset="100%" stopColor="#101C18" />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="68%" cy="56%" r="40%">
          <stop offset="0%" stopColor="#5BE69B" stopOpacity="0.3" />
          <stop offset="52%" stopColor="#2A6B50" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#0B110F" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-lamp`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFD26A" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#F5B742" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#F5B742" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="1200" height="340" fill={`url(#${uid}-sky)`} />
      <rect width="1200" height="340" fill={`url(#${uid}-glow)`} />

      {/* Distant dark industrial fog & skyline */}
      <path
        d="M0 340 V232 h44 v-36 h34 v18 h28 v-48 h52 v32 h22 v-22 h40 v44 h38 v-62 h48 v38 h30 v-18 h46 v56 h54 v-74 h64 v42 h32 v-26 h44 v46 h52 v-84 h60 v54 h38 v-32 h48 v46 h44 v-56 h56 v36 h42 v-20 h58 v40 h46 v-66 h56 v50 h48 v-24 h64 V340 Z"
        fill="#162922"
        opacity="0.92"
      />

      {/* Steel truss bridge spanning across mid-ground */}
      <g stroke="#396052" fill="none" strokeWidth="3.2">
        <path d="M510 264 Q760 120 1010 264" strokeWidth="6" stroke="#487A68" />
        <path d="M510 264 L1020 264" strokeWidth="6.5" stroke="#284339" />
        {/* Bridge vertical towers */}
        <path d="M555 288 V156 h18 V288 M945 288 V156 h18 V288" stroke="#2D4D42" strokeWidth="5.5" fill="#13221D" />
        {/* Truss diagonals */}
        <path
          d="M573 264 L615 212 L655 264 L695 186 L735 264 L760 176 L785 264 L825 186 L865 264 L905 212 L945 264"
          stroke="#3E6B5B"
          strokeWidth="2.5"
        />
        <line x1="655" y1="198" x2="655" y2="264" strokeWidth="2.2" />
        <line x1="760" y1="174" x2="760" y2="264" strokeWidth="2.2" />
        <line x1="865" y1="198" x2="865" y2="264" strokeWidth="2.2" />
      </g>

      {/* Sodium bridge deck lights */}
      <g>
        {[595, 665, 735, 805, 875, 930].map((x) => (
          <g key={x}>
            <circle cx={x} cy="259" r="14" fill={`url(#${uid}-lamp)`} />
            <circle cx={x} cy="259" r="2.2" fill="#FFE096" />
          </g>
        ))}
      </g>

      {/* Foreground Portland docks & blocky skyline */}
      <path
        d="M0 340 V256 h38 v-44 h46 v22 h24 v-68 h58 v42 h28 v-24 h52 v64 h36 v-38 h50 v24 h40 v-52 h64 v74 h42 v-20 h36 v48 h220 v-30 h44 v-62 h52 v34 h32 v-48 h54 v40 h42 v-72 h62 v52 h36 v-28 h54 V340 Z"
        fill="#0B1210"
      />

      {/* Dockside crane silhouette on left */}
      <g stroke="#182A24" strokeWidth="3.5" fill="none">
        <path d="M278 278 L294 176 L310 278" />
        <path d="M254 188 L374 156" strokeWidth="3" />
        <line x1="358" y1="160" x2="358" y2="212" strokeWidth="1.5" stroke="#355C4E" />
      </g>

      {/* Radio mast with pulsing aviation beacon */}
      <g>
        <line x1="865" y1="182" x2="865" y2="112" stroke="#4D7869" strokeWidth="2.5" />
        <line x1="853" y1="140" x2="877" y2="140" stroke="#395E51" strokeWidth="1.8" />
        <circle className="scene-beacon" cx="865" cy="110" r="5" fill="#F55B42" />
        <circle className="scene-beacon-halo" cx="865" cy="110" r="16" fill="#F55B42" opacity="0.32" />
      </g>

      {/* Phosphor-green & sodium-amber lit building windows */}
      <g fill="#5BE69B" opacity="0.55">
        <rect x="122" y="182" width="5" height="6" />
        <rect x="134" y="182" width="5" height="6" />
        <rect x="122" y="198" width="5" height="6" />
        <rect x="146" y="208" width="5" height="6" />
        <rect x="386" y="218" width="6" height="5" />
        <rect x="400" y="218" width="6" height="5" />
        <rect x="794" y="212" width="5" height="6" />
        <rect x="808" y="224" width="5" height="6" />
        <rect x="1032" y="184" width="6" height="6" />
        <rect x="1046" y="198" width="6" height="6" />
      </g>
      <g fill="#F5B742" opacity="0.72">
        <rect x="48" y="228" width="5" height="6" />
        <rect x="62" y="238" width="5" height="6" />
        <rect x="206" y="216" width="5" height="5" />
        <rect x="308" y="232" width="5" height="5" />
        <rect x="892" y="216" width="5" height="6" />
        <rect x="1062" y="184" width="6" height="6" />
        <rect x="1126" y="230" width="5" height="5" />
      </g>

      {/* Wet river / asphalt reflection streaks */}
      <g opacity="0.28">
        <rect x="580" y="308" width="52" height="2" rx="1" fill="#F5B742" />
        <rect x="652" y="316" width="64" height="2" rx="1" fill="#F5B742" />
        <rect x="724" y="310" width="44" height="2" rx="1" fill="#5BE69B" />
        <rect x="795" y="318" width="58" height="2" rx="1" fill="#F5B742" />
        <rect x="868" y="312" width="48" height="2" rx="1" fill="#5BE69B" />
      </g>

      {/* Diagonal rain layers (GPU translate3d animation) */}
      <g className="scene-rain scene-rain--far" stroke="#8CE4B8" strokeWidth="1.2" opacity="0.34">
        {[60, 150, 240, 330, 420, 510, 600, 690, 780, 870, 960, 1050, 1140].map((x, idx) => (
          <line key={x} x1={x} y1={(idx % 3) * 38} x2={x - 22} y2={(idx % 3) * 38 + 56} />
        ))}
        {[105, 195, 285, 375, 465, 555, 645, 735, 825, 915, 1005, 1095].map((x, idx) => (
          <line key={x} x1={x} y1={140 + (idx % 3) * 34} x2={x - 22} y2={196 + (idx % 3) * 34} />
        ))}
      </g>
      <g className="scene-rain scene-rain--near" stroke="#C8F5DD" strokeWidth="1.4" opacity="0.42">
        {[90, 210, 340, 470, 590, 720, 840, 970, 1100].map((x, idx) => (
          <line key={x} x1={x} y1={20 + (idx % 4) * 42} x2={x - 28} y2={92 + (idx % 4) * 42} />
        ))}
      </g>
    </svg>
  );
}

function ViceCity1986Scene({ uid, className }: { uid: string; className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 1200 340"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#120724" />
          <stop offset="38%" stopColor="#2E104E" />
          <stop offset="68%" stopColor="#9B236E" />
          <stop offset="88%" stopColor="#FF6B7B" />
          <stop offset="100%" stopColor="#260D3B" />
        </linearGradient>
        <linearGradient id={`${uid}-sun`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF08A" />
          <stop offset="48%" stopColor="#FF7E5F" />
          <stop offset="100%" stopColor="#FF2E93" />
        </linearGradient>
        <linearGradient id={`${uid}-sea`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2B104A" />
          <stop offset="100%" stopColor="#110720" />
        </linearGradient>
        <clipPath id={`${uid}-sun-clip`}>
          <circle cx="835" cy="186" r="96" />
        </clipPath>
      </defs>

      <rect width="1200" height="340" fill={`url(#${uid}-sky)`} />

      {/* Glowing slatted retro Miami sun */}
      <g className="scene-sun" clipPath={`url(#${uid}-sun-clip)`}>
        <circle cx="835" cy="186" r="96" fill={`url(#${uid}-sun)`} />
        <rect x="730" y="196" width="210" height="5" fill="#2A0F49" opacity="0.88" />
        <rect x="730" y="210" width="210" height="7" fill="#2A0F49" opacity="0.92" />
        <rect x="730" y="226" width="210" height="9" fill="#2A0F49" opacity="0.95" />
        <rect x="730" y="244" width="210" height="12" fill="#2A0F49" />
      </g>

      {/* Ocean waterline & neon horizon reflections */}
      <rect x="0" y="264" width="1200" height="76" fill={`url(#${uid}-sea)`} />
      <line x1="0" y1="264" x2="1200" y2="264" stroke="#3AF2E4" strokeWidth="2" opacity="0.72" />
      <g opacity="0.45">
        <rect x="765" y="274" width="140" height="3" rx="1.5" fill="#FF66C4" />
        <rect x="785" y="284" width="102" height="2.5" rx="1.2" fill="#FFA45B" />
        <rect x="802" y="294" width="68" height="2" rx="1" fill="#3AF2E4" />
        <rect x="180" y="280" width="90" height="2" rx="1" fill="#3AF2E4" />
        <rect x="420" y="288" width="110" height="2" rx="1" fill="#FF66C4" />
      </g>

      {/* Art Deco oceanfront skyline with neon trim */}
      <g fill="#190B30">
        {/* Stepped Art Deco hotel left */}
        <path d="M52 264 V186 h16 v-16 h16 v-12 h28 v12 h16 v16 h16 V264 Z" />
        {/* Curved streamline hotel */}
        <path d="M168 264 V196 Q168 176 188 176 h44 Q252 176 252 196 V264 Z" />
        {/* Tall Art Deco spire */}
        <path d="M280 264 V152 h18 v-22 h14 v-24 h6 v24 h14 v22 h18 V264 Z" />
        {/* Mid beachfront condos */}
        <path d="M380 264 V204 h74 V264 Z" />
        <path d="M476 264 V174 h20 v-14 h36 v14 h20 V264 Z" />
        {/* Right-side Art Deco skyline framing the sun */}
        <path d="M978 264 V168 h22 v-18 h32 v18 h22 V264 Z" />
        <path d="M1076 264 V194 h92 V264 Z" />
      </g>

      {/* Neon cyan & magenta Art Deco trim lines */}
      <g fill="none" strokeWidth="2">
        <path d="M68 186 h60 M84 170 h28" stroke="#3AF2E4" opacity="0.9" />
        <path d="M182 188 h56 M182 200 h56" stroke="#FF66C4" opacity="0.85" />
        <line x1="315" y1="106" x2="315" y2="152" stroke="#3AF2E4" />
        <path d="M294 152 h42 M298 166 h34" stroke="#FF66C4" opacity="0.9" />
        <path d="M492 174 h44 M492 186 h44" stroke="#3AF2E4" opacity="0.85" />
        <path d="M994 168 h44 M994 182 h44" stroke="#FF66C4" opacity="0.9" />
        <path d="M1088 206 h68 M1088 218 h68" stroke="#3AF2E4" opacity="0.75" />
      </g>

      {/* Foreground swaying tropical palm silhouettes */}
      <g fill="#0F051E">
        {/* Left palm trunk */}
        <path d="M128 340 Q152 246 196 168 L205 172 Q166 250 144 340 Z" />
        <g className="scene-palm" style={{ transformOrigin: "200px 170px" }}>
          <path d="M200 170 Q154 142 114 164 Q158 158 200 174 Z" />
          <path d="M200 170 Q168 122 132 126 Q170 138 200 170 Z" />
          <path d="M200 170 Q218 118 262 124 Q224 138 200 170 Z" />
          <path d="M200 170 Q246 144 282 174 Q240 162 200 174 Z" />
          <path d="M200 170 Q232 174 256 212 Q226 188 200 176 Z" />
          <path d="M200 170 Q166 178 148 214 Q174 188 200 176 Z" />
        </g>

        {/* Right foreground palm */}
        <path d="M1054 340 Q1028 240 976 156 L967 160 Q1014 244 1038 340 Z" />
        <g className="scene-palm scene-palm--alt" style={{ transformOrigin: "972px 158px" }}>
          <path d="M972 158 Q920 130 882 154 Q928 148 972 162 Z" />
          <path d="M972 158 Q944 108 908 112 Q946 126 972 158 Z" />
          <path d="M972 158 Q1002 108 1044 118 Q1004 130 972 158 Z" />
          <path d="M972 158 Q1022 134 1060 168 Q1016 152 972 162 Z" />
          <path d="M972 158 Q998 172 1020 206 Q994 180 972 164 Z" />
        </g>
      </g>
    </svg>
  );
}

function SanAndreas1992Scene({ uid, className }: { uid: string; className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 1200 340"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#261107" />
          <stop offset="35%" stopColor="#6E2B0D" />
          <stop offset="68%" stopColor="#C9641B" />
          <stop offset="92%" stopColor="#F2B449" />
          <stop offset="100%" stopColor="#D67C24" />
        </linearGradient>
        <radialGradient id={`${uid}-sun`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF5C4" />
          <stop offset="45%" stopColor="#F8BE4B" stopOpacity="0.92" />
          <stop offset="78%" stopColor="#E67A1E" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#C9641B" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="1200" height="340" fill={`url(#${uid}-sky)`} />

      {/* Blazing California golden-hour sun & desert haze */}
      <circle className="scene-heat" cx="760" cy="196" r="150" fill={`url(#${uid}-sun)`} />
      <circle cx="760" cy="196" r="56" fill="#FFF3BD" opacity="0.92" />

      {/* Distant San Gabriel / Vinewood desert ridge */}
      <path
        d="M0 264 Q140 218 290 238 T620 222 T940 236 T1200 214 V340 H0 Z"
        fill="#5C260E"
        opacity="0.72"
      />

      {/* Distant downtown Los Santos silhouette */}
      <path
        d="M520 264 V212 h24 v-36 h30 v36 h16 v-56 h34 v56 h18 v-28 h26 v28 h14 v-44 h22 v44 h28 V264 Z"
        fill="#431B0A"
        opacity="0.88"
      />

      {/* Elevated California freeway overpass & concrete piers */}
      <g fill="#2A1208">
        <path d="M0 278 Q380 236 780 256 T1200 242 V264 Q780 276 380 256 T0 296 Z" />
        <rect x="112" y="274" width="16" height="66" />
        <rect x="292" y="256" width="16" height="84" />
        <rect x="478" y="252" width="16" height="88" />
        <rect x="670" y="256" width="16" height="84" />
        <rect x="866" y="254" width="16" height="86" />
        <rect x="1060" y="248" width="16" height="92" />
      </g>

      {/* Low neighborhood rooftops & power poles */}
      <path
        d="M0 340 V296 h86 v-16 h64 v16 h92 v-22 h78 v22 h128 v-14 h96 v14 h160 v-18 h84 v18 h140 v-20 h90 v20 h182 V340 Z"
        fill="#1E0D05"
      />
      <g stroke="#2C1308" strokeWidth="2.4" fill="none">
        <line x1="210" y1="312" x2="210" y2="178" />
        <line x1="194" y1="192" x2="226" y2="192" strokeWidth="3" />
        <line x1="200" y1="206" x2="220" y2="206" strokeWidth="2" />
        <line x1="940" y1="312" x2="940" y2="188" />
        <line x1="924" y1="202" x2="956" y2="202" strokeWidth="3" />
        <path d="M0 218 Q105 224 210 192 Q575 234 940 202 Q1070 218 1200 194" strokeWidth="1" opacity="0.55" />
      </g>

      {/* Tall slender California fan palms */}
      <g fill="#1C0B04">
        {[
          { x: 96, topY: 112, lean: -12, alt: false },
          { x: 356, topY: 132, lean: 14, alt: true },
          { x: 874, topY: 106, lean: -10, alt: false },
          { x: 1024, topY: 124, lean: 16, alt: true },
          { x: 1112, topY: 146, lean: -8, alt: false },
        ].map((palm) => {
          const cx = palm.x + palm.lean;
          const cy = palm.topY;
          return (
            <g key={palm.x}>
              <path d={`M${palm.x - 4} 340 Q${palm.x + palm.lean * 0.4} 225 ${cx - 2} ${cy} L${cx + 3} ${cy} Q${palm.x + palm.lean * 0.4 + 5} 225 ${palm.x + 5} 340 Z`} />
              <g
                className={palm.alt ? "scene-palm scene-palm--alt" : "scene-palm"}
                style={{ transformOrigin: `${cx}px ${cy}px` }}
              >
                <path d={`M${cx} ${cy} Q${cx - 34} ${cy - 18} ${cx - 56} ${cy + 4} Q${cx - 26} ${cy - 4} ${cx} ${cy + 3} Z`} />
                <path d={`M${cx} ${cy} Q${cx - 22} ${cy - 34} ${cx - 46} ${cy - 26} Q${cx - 18} ${cy - 18} ${cx} ${cy} Z`} />
                <path d={`M${cx} ${cy} Q${cx + 22} ${cy - 34} ${cx + 48} ${cy - 24} Q${cx + 18} ${cy - 16} ${cx} ${cy} Z`} />
                <path d={`M${cx} ${cy} Q${cx + 36} ${cy - 16} ${cx + 58} ${cy + 6} Q${cx + 28} ${cy - 2} ${cx} ${cy + 3} Z`} />
                <path d={`M${cx} ${cy} Q${cx + 20} ${cy + 14} ${cx + 34} ${cy + 32} Q${cx + 14} ${cy + 18} ${cx} ${cy + 5} Z`} />
                <path d={`M${cx} ${cy} Q${cx - 20} ${cy + 14} ${cx - 32} ${cy + 30} Q${cx - 12} ${cy + 16} ${cx} ${cy + 5} Z`} />
              </g>
            </g>
          );
        })}
      </g>
    </svg>
  );
}

function Liberty2008Scene({ uid, className }: { uid: string; className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 1200 340"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1A242C" />
          <stop offset="44%" stopColor="#344552" />
          <stop offset="82%" stopColor="#586C7B" />
          <stop offset="100%" stopColor="#2C3842" />
        </linearGradient>
        <linearGradient id={`${uid}-fog`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#A6BAC8" stopOpacity="0" />
          <stop offset="35%" stopColor="#B8CAD6" stopOpacity="0.28" />
          <stop offset="68%" stopColor="#C8D6E0" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#A6BAC8" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect width="1200" height="340" fill={`url(#${uid}-sky)`} />

      {/* Overcast cloud shelves */}
      <g fill="#4F6372" opacity="0.48">
        <ellipse cx="260" cy="82" rx="260" ry="38" />
        <ellipse cx="760" cy="64" rx="310" ry="44" />
        <ellipse cx="1040" cy="108" rx="220" ry="32" />
      </g>

      {/* Distant Manhattan/Algonquin-inspired setback towers */}
      <path
        d="M0 340 V236 h42 v-42 h36 v22 h26 v-74 h18 v-18 h14 v18 h18 v64 h32 v-34 h44 v46 h40 v-98 h16 v-28 h8 v-24 h6 v24 h8 v28 h16 v84 h38 v-48 h46 v56 h44 v-68 h54 v60 h62 v-32 h48 v50 h260 v-56 h48 v-34 h36 v48 h34 v-66 h52 v44 h42 v-28 h54 V340 Z"
        fill="#222D36"
      />

      {/* Monumental stone gothic-arch suspension bridge tower & stay cables */}
      <g>
        {/* Main sweeping cables */}
        <path d="M510 278 Q670 156 802 104 Q935 162 1140 278" fill="none" stroke="#5E7382" strokeWidth="2.8" opacity="0.72" />
        <path d="M510 278 L802 104 L1140 278" fill="none" stroke="#4D6170" strokeWidth="1.4" opacity="0.52" />
        {/* Fanning stay cables */}
        <g stroke="#5A6F7E" strokeWidth="1.1" opacity="0.52">
          {[560, 600, 640, 680, 720, 760, 845, 885, 925, 965, 1005, 1045, 1085].map((x) => (
            <line key={x} x1="802" y1="112" x2={x} y2="278" />
          ))}
        </g>
        {/* Bridge roadway deck */}
        <rect x="490" y="274" width="660" height="9" fill="#182128" />
        {/* Stone gothic bridge tower */}
        <path
          d="M770 340 V100 h64 V340 h-16 V178 Q818 154 802 154 Q786 154 786 178 V340 Z"
          fill="#1B252D"
          stroke="#3E505E"
          strokeWidth="1.5"
        />
        {/* Dual gothic arches inside tower */}
        <path d="M784 138 V116 Q792 108 799 116 V138 Z M805 138 V116 Q812 108 820 116 V138 Z" fill="#3B4D5A" />
        {/* Rust-amber hazard beacon */}
        <circle className="scene-beacon" cx="802" cy="96" r="3.5" fill="#E37A30" />
      </g>

      {/* Foreground brick tenements & rooftop water towers */}
      <path
        d="M0 340 V260 h52 v-32 h46 v16 h34 v-46 h58 v34 h44 v-22 h50 v52 h66 v-28 h54 v38 h82 v-18 h58 v42 h380 v-34 h64 v-40 h58 v30 h48 v-36 h58 V340 Z"
        fill="#141C22"
      />
      {/* Rooftop water tower silhouettes */}
      <g fill="#1D272F" stroke="#2D3C47" strokeWidth="1.4">
        <rect x="148" y="176" width="18" height="16" />
        <polygon points="146,176 157,166 168,176" />
        <line x1="151" y1="192" x2="149" y2="202" />
        <line x1="163" y1="192" x2="165" y2="202" />
        <rect x="1036" y="206" width="16" height="14" />
        <polygon points="1034,206 1044,198 1054,206" />
      </g>

      {/* Subtle warm apartment window pinpoints */}
      <g fill="#E6A15C" opacity="0.58">
        <rect x="64" y="246" width="4" height="5" />
        <rect x="74" y="246" width="4" height="5" />
        <rect x="150" y="218" width="4" height="5" />
        <rect x="166" y="228" width="4" height="5" />
        <rect x="292" y="196" width="4" height="5" />
        <rect x="974" y="248" width="4" height="5" />
        <rect x="1084" y="236" width="4" height="5" />
      </g>

      {/* Slow drifting Hudson river fog layers */}
      <rect className="scene-fog scene-fog--a" x="-120" y="234" width="900" height="46" rx="23" fill={`url(#${uid}-fog)`} />
      <rect className="scene-fog scene-fog--b" x="340" y="264" width="960" height="42" rx="21" fill={`url(#${uid}-fog)`} />
    </svg>
  );
}

function LosSantos2013Scene({ uid, className }: { uid: string; className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 1200 340"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0.65" y2="1">
          <stop offset="0%" stopColor="#074B9C" />
          <stop offset="38%" stopColor="#1884E2" />
          <stop offset="66%" stopColor="#58B6F2" />
          <stop offset="84%" stopColor="#FFAE78" />
          <stop offset="100%" stopColor="#F2684B" />
        </linearGradient>
        <radialGradient id={`${uid}-sun`} cx="82%" cy="56%" r="36%">
          <stop offset="0%" stopColor="#FFFBE0" stopOpacity="0.98" />
          <stop offset="34%" stopColor="#FFBC73" stopOpacity="0.68" />
          <stop offset="70%" stopColor="#FF825C" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#1884E2" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-hills-far`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#26649E" />
          <stop offset="100%" stopColor="#123D69" />
        </linearGradient>
        <linearGradient id={`${uid}-hills-near`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#124070" />
          <stop offset="100%" stopColor="#0A2340" />
        </linearGradient>
      </defs>

      <rect width="1200" height="340" fill={`url(#${uid}-sky)`} />
      <rect width="1200" height="340" fill={`url(#${uid}-sun)`} />
      <circle cx="965" cy="172" r="46" fill="#FFF7D6" opacity="0.88" />

      {/* Drifting sunlit Pacific clouds */}
      <g className="scene-cloud scene-cloud--a" fill="#FFFFFF" opacity="0.22">
        <rect x="84" y="54" width="170" height="18" rx="9" />
        <rect x="128" y="42" width="110" height="18" rx="9" />
      </g>
      <g className="scene-cloud scene-cloud--b" fill="#FFF3E0" opacity="0.24">
        <rect x="660" y="72" width="210" height="20" rx="10" />
        <rect x="720" y="58" width="124" height="18" rx="9" />
      </g>

      {/* Distant Vinewood Hills & coastal mountain ridge */}
      <path
        d="M0 246 Q170 162 360 198 T740 174 T1060 192 L1200 170 V340 H0 Z"
        fill={`url(#${uid}-hills-far)`}
        opacity="0.82"
      />

      {/* Hilltop broadcast antennas */}
      <g stroke="#8FD3FF" strokeWidth="1.8" opacity="0.72">
        <line x1="258" y1="184" x2="258" y2="132" />
        <line x1="250" y1="146" x2="266" y2="146" />
        <line x1="708" y1="178" x2="708" y2="128" />
        <circle className="scene-beacon" cx="708" cy="126" r="3" fill="#FF7347" stroke="none" />
      </g>

      {/* Sleek modern downtown Los Santos glass towers */}
      <g fill="#0E345C">
        <path d="M518 286 V154 h36 V286 Z" />
        {/* Iconic cylindrical crown tower (original geometric silhouette) */}
        <path d="M570 286 V112 Q570 94 590 94 Q610 94 610 112 V286 Z" fill="#0B2A4D" />
        <rect x="578" y="108" width="24" height="4" rx="2" fill="#5CC8FF" opacity="0.7" />
        <path d="M624 286 V142 h38 V286 Z" />
        <path d="M676 286 V172 h34 V286 Z" />
        <path d="M472 286 V186 h34 V286 Z" />
      </g>
      {/* Glass skyscraper specular highlights */}
      <g fill="#69C4FF" opacity="0.34">
        <rect x="524" y="164" width="6" height="90" />
        <rect x="578" y="124" width="6" height="128" />
        <rect x="630" y="152" width="6" height="100" />
      </g>

      {/* Foreground coastal hillside & palm boulevard */}
      <path
        d="M0 284 Q240 248 540 274 T1020 260 L1200 246 V340 H0 Z"
        fill={`url(#${uid}-hills-near)`}
      />

      {/* Stylized bright-era coastal palms */}
      <g fill="#081C33">
        {[
          { x: 146, topY: 162, lean: -14, alt: false },
          { x: 224, topY: 184, lean: 12, alt: true },
          { x: 966, topY: 150, lean: -12, alt: false },
          { x: 1054, topY: 170, lean: 14, alt: true },
        ].map((palm) => {
          const cx = palm.x + palm.lean;
          const cy = palm.topY;
          return (
            <g key={palm.x}>
              <path d={`M${palm.x - 4} 340 Q${palm.x + palm.lean * 0.4} 248 ${cx - 2} ${cy} L${cx + 3} ${cy} Q${palm.x + palm.lean * 0.4 + 5} 248 ${palm.x + 5} 340 Z`} />
              <g
                className={palm.alt ? "scene-palm scene-palm--alt" : "scene-palm"}
                style={{ transformOrigin: `${cx}px ${cy}px` }}
              >
                <path d={`M${cx} ${cy} Q${cx - 34} ${cy - 18} ${cx - 56} ${cy + 6} Q${cx - 26} ${cy - 2} ${cx} ${cy + 3} Z`} />
                <path d={`M${cx} ${cy} Q${cx - 20} ${cy - 32} ${cx - 44} ${cy - 22} Q${cx - 18} ${cy - 14} ${cx} ${cy} Z`} />
                <path d={`M${cx} ${cy} Q${cx + 22} ${cy - 32} ${cx + 46} ${cy - 20} Q${cx + 18} ${cy - 12} ${cx} ${cy} Z`} />
                <path d={`M${cx} ${cy} Q${cx + 36} ${cy - 14} ${cx + 58} ${cy + 8} Q${cx + 26} ${cy} ${cx} ${cy + 3} Z`} />
              </g>
            </g>
          );
        })}
      </g>

      {/* Glossy sunset horizon ribbon */}
      <rect x="0" y="328" width="1200" height="12" fill="#FF8C5A" opacity="0.22" />
    </svg>
  );
}

function Leonida2026Scene({ uid, className }: { uid: string; className: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 1200 340"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1E1A33" />
          <stop offset="40%" stopColor="#4A3058" />
          <stop offset="72%" stopColor="#C46F7E" />
          <stop offset="90%" stopColor="#FFB394" />
          <stop offset="100%" stopColor="#3A2645" />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="0.62" cy="0.78" r="0.4">
          <stop offset="0%" stopColor="#FFE2C4" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#FFC0A5" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-bay`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5B3A5E" />
          <stop offset="100%" stopColor="#1B1629" />
        </linearGradient>
      </defs>

      <rect width="1200" height="340" fill={`url(#${uid}-sky)`} />
      <rect width="1200" height="340" fill={`url(#${uid}-glow)`} />

      {/* Thin dusk clouds */}
      <g fill="#FFC0A5" opacity="0.22">
        <rect x="120" y="96" width="360" height="5" rx="2.5" />
        <rect x="560" y="74" width="420" height="4" rx="2" />
        <rect x="820" y="124" width="300" height="5" rx="2.5" />
      </g>

      {/* An airliner crossing the dusk, with its landing light */}
      <g fill="#1E1A33">
        <path d="M402 118 l64 -4 l10 -6 l4 1 l-6 6 l18 -1 l6 -5 l3 1 l-3 6 l-3 3 l-90 4 Z" />
        <circle cx="400" cy="120" r="2.4" fill="#FFF3E5" />
      </g>

      {/* Bay with teal and coral reflections */}
      <rect x="0" y="262" width="1200" height="78" fill={`url(#${uid}-bay)`} />
      <line x1="0" y1="262" x2="1200" y2="262" stroke="#86EAD3" strokeWidth="1.5" opacity="0.55" />
      <g opacity="0.5">
        <rect x="660" y="272" width="170" height="3" rx="1.5" fill="#FFAE8C" />
        <rect x="690" y="283" width="110" height="2.5" rx="1.2" fill="#FFC0A5" />
        <rect x="160" y="278" width="96" height="2" rx="1" fill="#86EAD3" />
        <rect x="420" y="290" width="128" height="2" rx="1" fill="#FFAE8C" />
        <rect x="960" y="286" width="90" height="2" rx="1" fill="#86EAD3" />
      </g>

      {/* Modern glass towers along the waterfront */}
      <g fill="#241E34">
        <path d="M40 262 V196 h70 V262 Z" />
        <path d="M128 262 V150 l46 -18 V262 Z" />
        <path d="M190 262 V178 h58 V262 Z" />
        <path d="M520 262 V124 h22 v-16 h20 v16 h22 V262 Z" />
        <path d="M604 262 V168 q34 -22 68 0 V262 Z" />
        <path d="M690 262 V142 h50 V262 Z" />
        <path d="M760 262 V196 h80 V262 Z" />
        <path d="M1080 262 V160 l64 -14 V262 Z" />
      </g>

      {/* Lit floors and coral rooftop lights */}
      <g fill="none" strokeWidth="2">
        <path d="M136 168 h30 M136 186 h30 M136 204 h30" stroke="#FFC0A5" opacity="0.55" />
        <path d="M528 140 h48 M528 158 h48" stroke="#86EAD3" opacity="0.6" />
        <path d="M698 160 h34 M698 178 h34 M698 196 h34" stroke="#FFAE8C" opacity="0.55" />
        <path d="M1088 178 h48 M1088 196 h48" stroke="#86EAD3" opacity="0.55" />
      </g>
      <g fill="#FF9B77">
        <circle cx="552" cy="104" r="2.5" />
        <circle cx="715" cy="138" r="2" />
        <circle cx="151" cy="128" r="2" />
      </g>

      {/* Foreground palms */}
      <g fill="#171325">
        <path d="M322 340 Q340 254 378 186 L386 190 Q352 258 338 340 Z" />
        <g className="scene-palm" style={{ transformOrigin: "382px 188px" }}>
          <path d="M382 188 Q336 162 298 186 Q340 178 382 192 Z" />
          <path d="M382 188 Q352 140 316 146 Q354 158 382 188 Z" />
          <path d="M382 188 Q402 138 444 146 Q406 158 382 188 Z" />
          <path d="M382 188 Q428 166 462 194 Q422 182 382 192 Z" />
          <path d="M382 188 Q410 194 430 230 Q404 206 382 194 Z" />
        </g>

        <path d="M968 340 Q948 250 904 176 L896 180 Q934 254 952 340 Z" />
        <g className="scene-palm scene-palm--alt" style={{ transformOrigin: "900px 178px" }}>
          <path d="M900 178 Q852 152 814 176 Q858 168 900 182 Z" />
          <path d="M900 178 Q874 130 838 134 Q874 148 900 178 Z" />
          <path d="M900 178 Q928 130 970 140 Q930 150 900 178 Z" />
          <path d="M900 178 Q948 156 984 186 Q942 172 900 182 Z" />
        </g>
      </g>
    </svg>
  );
}
