import React from 'react';

// Detects which workshop illustration best fits a category by ID or name
export const resolveCategoryArtKey = (category) => {
  const id = String(category?.id || '').toLowerCase();
  const name = String(category?.name || '').toLocaleLowerCase('tr-TR');

  if (id.includes('drone') || /drone|dron|iha|motor|kv/.test(name)) return 'drone';
  if (id.includes('3d') || /3d|baskı|print|filament/.test(name)) return 'print3d';
  if (id.includes('solder') || /lehim|havya/.test(name)) return 'soldering';
  if (id.includes('powertool') || id === 'cat2' || /elektrikli|matkap|power tool|taşlama|testere/.test(name)) return 'powertools';
  if (id.includes('handtool') || id === 'cat1' || /el alet|hand tool|tornavida|pense/.test(name)) return 'handtools';
  if (id.includes('electronic') || id === 'cat3' || /elektronik|mikro|arduino|circuit/.test(name)) return 'electronics';
  if (id.includes('measure') || id === 'cat5' || /ölçüm|tartı|measure|kumpas|metre/.test(name)) return 'measurement';
  if (id.includes('marine') || /deniz|duba|marine/.test(name)) return 'marine';
  if (id.includes('computer') || /bilgisayar|monitör|laptop|computer/.test(name)) return 'computer';
  if (id.includes('power') || /güç|kablo|batarya|priz|power/.test(name)) return 'power';
  if (id.includes('suppl') || /sarf|hırdavat|vida|yapıştırıcı/.test(name)) return 'supplies';
  if (id.includes('struct') || /yapısal|çubuk|profil|alüminyum/.test(name)) return 'structural';
  if (id.includes('storage') || /depolama|düzen|kutu|koli/.test(name)) return 'storage';
  if (id.includes('furn') || /mobilya|masa|lamba|sehpa/.test(name)) return 'furniture';
  if (id.includes('flag') || /bayrak|flag/.test(name)) return 'flags';
  if (id === 'cat4' || /güvenlik|safety/.test(name)) return 'safety';
  return 'default';
};

// Bespoke multi-tone shaded vector drawings for all 15+ workshop categories
export const CategoryIllustration = ({ category, size = 44, className = '' }) => {
  const key = resolveCategoryArtKey(category);

  const renderScene = () => {
    switch (key) {
      case 'drone':
        return (
          <>
            {/* Rotor discs */}
            <circle cx="13" cy="13" r="7.5" fill="#38bdf8" fillOpacity="0.2" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="3 2" />
            <circle cx="35" cy="13" r="7.5" fill="#f472b6" fillOpacity="0.2" stroke="#f472b6" strokeWidth="1.2" strokeDasharray="3 2" />
            <circle cx="13" cy="35" r="7.5" fill="#f472b6" fillOpacity="0.2" stroke="#f472b6" strokeWidth="1.2" strokeDasharray="3 2" />
            <circle cx="35" cy="35" r="7.5" fill="#38bdf8" fillOpacity="0.2" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="3 2" />
            {/* Carbon arms */}
            <path d="M13 13L35 35M35 13L13 35" stroke="#94a3b8" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M13 13L35 35M35 13L13 35" stroke="#475569" strokeWidth="1.4" strokeLinecap="round" />
            {/* Brushless copper motor bells */}
            <circle cx="13" cy="13" r="3.4" fill="#f59e0b" stroke="#78350f" strokeWidth="1" />
            <circle cx="35" cy="13" r="3.4" fill="#f59e0b" stroke="#78350f" strokeWidth="1" />
            <circle cx="13" cy="35" r="3.4" fill="#f59e0b" stroke="#78350f" strokeWidth="1" />
            <circle cx="35" cy="35" r="3.4" fill="#f59e0b" stroke="#78350f" strokeWidth="1" />
            {/* Central flight controller body */}
            <rect x="18" y="17" width="12" height="14" rx="3.5" fill="#1e293b" stroke="#ec4899" strokeWidth="1.5" />
            <circle cx="24" cy="22" r="2" fill="#22d3ee" />
            <rect x="21" y="26.5" width="6" height="2" rx="1" fill="#f59e0b" />
          </>
        );

      case 'print3d':
        return (
          <>
            {/* Gantry rail */}
            <rect x="7" y="10" width="34" height="3.5" rx="1.75" fill="#64748b" />
            {/* Extruder carriage */}
            <rect x="17" y="7" width="14" height="11" rx="2.5" fill="#7c3aed" stroke="#c4b5fd" strokeWidth="1.2" />
            <circle cx="24" cy="12.5" r="2.6" fill="#1e1b4b" stroke="#a78bfa" strokeWidth="1" />
            {/* Brass nozzle */}
            <path d="M21 18H27L25.2 22.5H22.8L21 18Z" fill="#f59e0b" />
            {/* Printed layered object */}
            <rect x="17" y="24" width="14" height="3.5" rx="1.5" fill="#fb923c" />
            <rect x="15" y="27.5" width="18" height="3.5" rx="1.5" fill="#f97316" />
            <rect x="13.5" y="31" width="21" height="4" rx="1.5" fill="#ea580c" />
            {/* Heated build plate */}
            <rect x="8" y="35.5" width="32" height="3.5" rx="1.75" fill="#334155" stroke="#94a3b8" strokeWidth="1" />
          </>
        );

      case 'soldering':
        return (
          <>
            {/* Smoke wisp */}
            <path d="M12 25C10 21 14 18 12 13C11 10.5 13 8 15 7" stroke="#38bdf8" strokeOpacity="0.65" strokeWidth="1.6" strokeLinecap="round" fill="none" />
            {/* Iron stainless barrel & glowing tip */}
            <path d="M19 29L11 37L13.5 38.5L22 31.5" fill="#cbd5e1" />
            <path d="M11 37L8.5 39.5L12.5 38.5Z" fill="#fb923c" />
            <circle cx="9.5" cy="38.5" r="2.2" fill="#f97316" fillOpacity="0.45" />
            {/* Collar */}
            <rect x="20" y="24" width="8" height="4.5" rx="1.2" transform="rotate(-45 20 24)" fill="#f59e0b" />
            {/* Ergonomic handle */}
            <rect x="24" y="21" width="17" height="7" rx="3.5" transform="rotate(-45 24 21)" fill="#ea580c" stroke="#fed7aa" strokeWidth="1" />
            <rect x="27" y="18" width="8" height="7" rx="2" transform="rotate(-45 27 18)" fill="#1e293b" />
          </>
        );

      case 'powertools':
        return (
          <>
            {/* Drill chuck & bit */}
            <rect x="6" y="16.5" width="7" height="2.4" rx="1" fill="#cbd5e1" />
            <path d="M13 14.5H18V21H13L11.5 19.5V16L13 14.5Z" fill="#475569" />
            {/* Drill main motor housing */}
            <rect x="17.5" y="11.5" width="21" height="12.5" rx="4" fill="#dc2626" stroke="#fca5a5" strokeWidth="1" />
            <rect x="21" y="14.5" width="8" height="2" rx="1" fill="#7f1d1d" />
            <rect x="21" y="18" width="8" height="2" rx="1" fill="#7f1d1d" />
            <circle cx="34" cy="17.5" r="2.5" fill="#f59e0b" />
            {/* Pistol grip & trigger */}
            <path d="M25 24H33.5L31 35H23.5L25 24Z" fill="#b91c1c" />
            <rect x="22" y="24.5" width="3" height="4" rx="1" fill="#fbbf24" />
            {/* Li-ion battery pack */}
            <rect x="20.5" y="34.5" width="14" height="6" rx="2" fill="#1e293b" stroke="#f59e0b" strokeWidth="1.2" />
          </>
        );

      case 'handtools':
        return (
          <>
            {/* Steel wrench */}
            <path d="M13 16L32 35" stroke="#94a3b8" strokeWidth="5" strokeLinecap="round" />
            <path d="M13 16L32 35" stroke="#e2e8f0" strokeWidth="2" strokeLinecap="round" />
            <circle cx="12.5" cy="14.5" r="5.5" fill="#cbd5e1" />
            <path d="M8.5 11.5L12.5 15L15 12.5L11.5 8.5Z" fill="#0f172a" />
            <circle cx="34" cy="36" r="4" fill="#94a3b8" />
            {/* Crossed cushion-grip screwdriver */}
            <path d="M26 22L38 10" stroke="#cbd5e1" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M36.5 9.5L39.5 8.5L38.5 11.5Z" fill="#94a3b8" />
            <rect x="10" y="31" width="17" height="7.5" rx="3.75" transform="rotate(-45 10 31)" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1" />
            <line x1="15" y1="33" x2="21" y2="27" stroke="#b45309" strokeWidth="1.6" strokeLinecap="round" />
          </>
        );

      case 'electronics':
        return (
          <>
            {/* PCB board */}
            <rect x="8" y="8" width="32" height="32" rx="5" fill="#0d9488" stroke="#5eead4" strokeWidth="1.2" />
            {/* Copper traces */}
            <path d="M12 14H18M30 14H36M12 34H19M29 34H36M24 8V14M24 34V40" stroke="#fde047" strokeWidth="1.3" strokeLinecap="round" />
            {/* Gold pins */}
            {[17, 21, 27, 31].map((p) => (
              <React.Fragment key={p}>
                <rect x={p - 1} y="13" width="2" height="3" fill="#fbbf24" />
                <rect x={p - 1} y="32" width="2" height="3" fill="#fbbf24" />
                <rect x="13" y={p - 1} width="3" height="2" fill="#fbbf24" />
                <rect x="32" y={p - 1} width="3" height="2" fill="#fbbf24" />
              </React.Fragment>
            ))}
            {/* Silicon MCU IC */}
            <rect x="16" y="16" width="16" height="16" rx="2.5" fill="#1e293b" stroke="#94a3b8" strokeWidth="1" />
            <circle cx="19.5" cy="19.5" r="1.3" fill="#38bdf8" />
            <path d="M21 25H27M21 28H25" stroke="#5eead4" strokeWidth="1.3" strokeLinecap="round" />
          </>
        );

      case 'measurement':
        return (
          <>
            {/* Multimeter yellow rubberized body */}
            <rect x="11" y="6.5" width="26" height="35" rx="5" fill="#eab308" stroke="#fef08a" strokeWidth="1" />
            <rect x="13.5" y="9" width="21" height="30" rx="3.5" fill="#1e293b" />
            {/* Glowing green LCD */}
            <rect x="16" y="11.5" width="16" height="8.5" rx="1.8" fill="#10b981" />
            <path d="M18.5 16.5H23M25.5 14.5L28 17.5" stroke="#064e3b" strokeWidth="1.6" strokeLinecap="round" />
            {/* Rotary selector dial */}
            <circle cx="24" cy="27.5" r="5.5" fill="#334155" stroke="#94a3b8" strokeWidth="1.2" />
            <line x1="24" y1="27.5" x2="27.5" y2="24" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
            {/* Probe jacks */}
            <circle cx="19" cy="36" r="1.6" fill="#ef4444" />
            <circle cx="24" cy="36" r="1.6" fill="#64748b" />
            <circle cx="29" cy="36" r="1.6" fill="#ef4444" />
          </>
        );

      case 'marine':
        return (
          <>
            {/* Beacon glow */}
            <circle cx="24" cy="9" r="3.5" fill="#fde047" fillOpacity="0.4" />
            <circle cx="24" cy="9" r="2" fill="#facc15" />
            {/* Buoy tower & float */}
            <path d="M21 12H27L29 24H19L21 12Z" fill="#ef4444" stroke="#fecaca" strokeWidth="1" />
            <rect x="20" y="17" width="8" height="2.8" fill="#f8fafc" />
            <ellipse cx="24" cy="26.5" rx="9.5" ry="4.5" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1" />
            {/* Layered ocean waves */}
            <path d="M6 32C10 29.5 14 34.5 18 32C22 29.5 26 34.5 30 32C34 29.5 38 34.5 42 32" stroke="#0ea5e9" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            <path d="M9 37C13 35 17 39 21 37C25 35 29 39 33 37C36 35.5 38 37.5 40 37" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" fill="none" />
          </>
        );

      case 'computer':
        return (
          <>
            {/* Monitor frame */}
            <rect x="7" y="9" width="34" height="22" rx="3.5" fill="#1e293b" stroke="#818cf8" strokeWidth="1.5" />
            <rect x="9.5" y="11.5" width="29" height="17" rx="2" fill="#0f172a" />
            {/* Colorful UI/telemetry bars */}
            <rect x="12" y="14" width="11" height="2.5" rx="1" fill="#38bdf8" />
            <rect x="12" y="18.5" width="17" height="2.5" rx="1" fill="#a78bfa" />
            <rect x="12" y="23" width="8" height="2.5" rx="1" fill="#34d399" />
            <circle cx="33" cy="20" r="3.5" fill="#f59e0b" fillOpacity="0.85" />
            {/* Stand */}
            <path d="M21 31H27L28.5 36.5H19.5L21 31Z" fill="#64748b" />
            <rect x="15" y="36.5" width="18" height="2.5" rx="1.25" fill="#94a3b8" />
          </>
        );

      case 'power':
        return (
          <>
            {/* Battery terminals */}
            <rect x="15" y="8" width="5" height="3" rx="1" fill="#ef4444" />
            <rect x="28" y="8" width="5" height="3" rx="1" fill="#64748b" />
            {/* LiPo / Power pack casing */}
            <rect x="10" y="11" width="28" height="28" rx="4.5" fill="#1e293b" stroke="#eab308" strokeWidth="1.6" />
            <rect x="13" y="14" width="22" height="5" rx="1.5" fill="#eab308" fillOpacity="0.22" />
            {/* Lightning bolt */}
            <path d="M25.5 16L18.5 26H24L22.5 35L29.5 25H24L25.5 16Z" fill="#facc15" stroke="#ca8a04" strokeWidth="0.8" strokeLinejoin="round" />
          </>
        );

      case 'supplies':
        return (
          <>
            {/* Hex nut */}
            <polygon points="17,9 24,13 24,21 17,25 10,21 10,13" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1.2" />
            <circle cx="17" cy="17" r="3.5" fill="#0f172a" />
            {/* Threaded bolt */}
            <rect x="27" y="13" width="11" height="5" rx="1.5" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1" />
            <rect x="30" y="18" width="5" height="19" rx="1.5" fill="#cbd5e1" />
            <path d="M30 22H35M30 26H35M30 30H35M30 34H35" stroke="#475569" strokeWidth="1.3" />
            {/* Small washer */}
            <circle cx="16" cy="33" r="5" fill="#84cc16" fillOpacity="0.85" />
            <circle cx="16" cy="33" r="2" fill="#0f172a" />
          </>
        );

      case 'structural':
        return (
          <>
            {/* Aluminum T-slot profile / beams */}
            <path d="M9 31L27 13L38 18L20 36L9 31Z" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1" />
            <path d="M9 31L20 36V40L9 35V31Z" fill="#64748b" />
            <path d="M20 36L38 18V22L20 40V36Z" fill="#475569" />
            {/* Second bar */}
            <rect x="9" y="11" width="22" height="5" rx="2" transform="rotate(15 9 11)" fill="#f59e0b" stroke="#fde68a" strokeWidth="1" />
          </>
        );

      case 'storage':
        return (
          <>
            {/* Parts organizer cabinet */}
            <rect x="8" y="9" width="32" height="30" rx="4" fill="#334155" stroke="#94a3b8" strokeWidth="1.4" />
            {[
              { x: 11, y: 12.5, c: '#38bdf8' },
              { x: 25, y: 12.5, c: '#f59e0b' },
              { x: 11, y: 21, c: '#34d399' },
              { x: 25, y: 21, c: '#a78bfa' },
              { x: 11, y: 29.5, c: '#fb7185' },
              { x: 25, y: 29.5, c: '#38bdf8' },
            ].map((d, idx) => (
              <g key={idx}>
                <rect x={d.x} y={d.y} width="12" height="6" rx="1.4" fill="#1e293b" stroke={d.c} strokeWidth="1" />
                <rect x={d.x + 3.5} y={d.y + 2.2} width="5" height="1.6" rx="0.8" fill={d.c} />
              </g>
            ))}
          </>
        );

      case 'furniture':
        return (
          <>
            {/* Warm light cone */}
            <path d="M25 18L14 36H37L29 18Z" fill="#fde047" fillOpacity="0.22" />
            {/* Architect lamp arm & shade */}
            <path d="M13 37L11 22L22 11" stroke="#94a3b8" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <circle cx="11" cy="22" r="2.2" fill="#f59e0b" />
            <path d="M20 11L28 9L32 17L22 19L20 11Z" fill="#8b5cf6" stroke="#ddd6fe" strokeWidth="1.2" />
            <circle cx="26.5" cy="16.5" r="2.5" fill="#fef08a" />
            {/* Base */}
            <rect x="8" y="36.5" width="14" height="3" rx="1.5" fill="#64748b" />
          </>
        );

      case 'flags':
        return (
          <>
            {/* Brass pole */}
            <rect x="11" y="8" width="2.8" height="32" rx="1.4" fill="#cbd5e1" />
            <circle cx="12.4" cy="7.5" r="2.2" fill="#f59e0b" />
            {/* Waving crimson flag */}
            <path d="M14 10C20 8 25 13 31 11C34 10 37 11 38 12V26C35 25 31 27 27 26C21 24 18 27 14 25V10Z" fill="#ef4444" stroke="#fecaca" strokeWidth="1" />
            <circle cx="23" cy="18" r="3.5" fill="#fef2f2" />
            <circle cx="24.3" cy="18" r="2.7" fill="#ef4444" />
            <circle cx="27.5" cy="18" r="1.1" fill="#fef2f2" />
          </>
        );

      case 'safety':
        return (
          <>
            {/* Safety goggles */}
            <rect x="7" y="16" width="34" height="15" rx="6" fill="#065f46" stroke="#34d399" strokeWidth="1.6" />
            <rect x="10" y="19" width="11" height="9" rx="3.5" fill="#6ee7b7" fillOpacity="0.45" />
            <rect x="27" y="19" width="11" height="9" rx="3.5" fill="#6ee7b7" fillOpacity="0.45" />
            <path d="M12 21L16 25M29 21L33 25" stroke="#ecfdf5" strokeWidth="1.5" strokeLinecap="round" />
          </>
        );

      default:
        return (
          <>
            {/* Tactile workshop gear & crate */}
            <rect x="9" y="15" width="30" height="23" rx="4" fill="#b45309" stroke="#fcd34d" strokeWidth="1.3" />
            <rect x="9" y="21" width="30" height="4" fill="#78350f" />
            <rect x="20" y="19.5" width="8" height="6" rx="1.5" fill="#fbbf24" />
            <path d="M17 15V11.5C17 10.1 18.1 9 19.5 9H28.5C29.9 9 31 10.1 31 11.5V15" stroke="#cbd5e1" strokeWidth="2.4" fill="none" />
          </>
        );
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      {renderScene()}
    </svg>
  );
};

// Illustrated navigation icons (replaces plain line symbols in header & mobile tab bar)
export const NavIllustration = ({ id, size = 20 }) => {
  switch (id) {
    case 'dashboard':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="10" height="11" rx="2.8" fill="#f59e0b" />
          <rect x="15" y="3" width="10" height="7" rx="2.5" fill="#14b8a6" />
          <rect x="15" y="12" width="10" height="13" rx="2.8" fill="#3b82f6" />
          <rect x="3" y="16" width="10" height="9" rx="2.5" fill="#a855f7" />
        </svg>
      );
    case 'assets':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <path d="M9.5 8V6C9.5 4.9 10.4 4 11.5 4H16.5C17.6 4 18.5 4.9 18.5 6V8" stroke="#94a3b8" strokeWidth="2" />
          <rect x="3" y="8" width="22" height="16" rx="3.5" fill="#ea580c" />
          <rect x="3" y="13" width="22" height="2.6" fill="#7c2d12" />
          <rect x="11.5" y="11.5" width="5" height="5" rx="1.2" fill="#fde047" />
        </svg>
      );
    case 'checkout':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="5" y="5" width="18" height="20" rx="3.2" fill="#0ea5e9" />
          <rect x="9.5" y="2.5" width="9" height="4.2" rx="1.8" fill="#fbbf24" />
          <path d="M9.5 14.5L12.5 17.5L18.5 11.5" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'teams':
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <circle cx="10.5" cy="9.5" r="4" fill="#f59e0b" />
          <circle cx="18.5" cy="10.5" r="3.3" fill="#14b8a6" />
          <path d="M4 22C4 18.4 6.9 15.5 10.5 15.5C14.1 15.5 17 18.4 17 22V23.5H4V22Z" fill="#6366f1" />
          <path d="M16 23.5V22C16 19.3 17.7 17 20 16.3C22.3 16.9 24 19 24 21.6V23.5H16Z" fill="#14b8a6" />
        </svg>
      );
    case 'history':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <circle cx="14" cy="14" r="10.5" fill="#1e293b" stroke="#38bdf8" strokeWidth="2.2" />
          <circle cx="14" cy="14" r="7.5" fill="#0ea5e9" fillOpacity="0.22" />
          <path d="M14 9V14.2L17.8 16.5" stroke="#fbbf24" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};

// Illustrated KPI artwork for Dashboard stat cards
export const KpiIllustration = ({ kind, size = 42 }) => {
  switch (kind) {
    case 'total':
      return (
        <svg width={size} height={size} viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <rect x="6" y="18" width="16" height="18" rx="3" fill="#3b82f6" />
          <rect x="22" y="22" width="16" height="14" rx="3" fill="#0ea5e9" />
          <rect x="13" y="7" width="17" height="14" rx="3" fill="#f59e0b" />
          <rect x="19" y="11" width="5" height="2.5" rx="1" fill="#fef3c7" />
        </svg>
      );
    case 'available':
      return (
        <svg width={size} height={size} viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <path d="M22 5L36 10.5V21C36 30 29.8 36.5 22 39C14.2 36.5 8 30 8 21V10.5L22 5Z" fill="#10b981" fillOpacity="0.24" stroke="#10b981" strokeWidth="2.2" />
          <circle cx="22" cy="22" r="8.5" fill="#10b981" />
          <path d="M18 22.2L20.8 25L26.5 19.3" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'checkedOut':
      return (
        <svg width={size} height={size} viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <rect x="8" y="9" width="24" height="27" rx="4" fill="#f59e0b" fillOpacity="0.22" stroke="#f59e0b" strokeWidth="2" />
          <rect x="14" y="6" width="12" height="5" rx="2" fill="#f59e0b" />
          <circle cx="30" cy="28" r="8" fill="#ea580c" />
          <path d="M27 28H33M30.5 25.2L33.5 28L30.5 30.8" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'overdue':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <path d="M22 7L39 36H5L22 7Z" fill="#f43f5e" fillOpacity="0.22" stroke="#f43f5e" strokeWidth="2.2" strokeLinejoin="round" />
          <rect x="20.4" y="17" width="3.2" height="9.5" rx="1.6" fill="#f43f5e" />
          <circle cx="22" cy="31" r="2" fill="#fbbf24" />
        </svg>
      );
  }
};
