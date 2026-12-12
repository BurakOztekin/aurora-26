/** Sayfanın sonunda, karlı zeminin iki yanında kardan adamlar (yalnızca dekor; kırmızı yok). */
function Snowman({ flip = false, scarf = '#2f855a', stripe = '#fbbf24' }: { flip?: boolean; scarf?: string; stripe?: string }) {
  return (
    <svg viewBox="0 0 120 150" className={`h-full w-auto ${flip ? '-scale-x-100' : ''}`} aria-hidden="true" focusable="false">
      {/* gölge */}
      <ellipse cx="60" cy="144" rx="44" ry="6" fill="#0b1220" opacity="0.5" />
      {/* gövde */}
      <circle cx="60" cy="112" r="32" fill="#eef4fb" />
      <circle cx="60" cy="68" r="23" fill="#f5f8fc" />
      <circle cx="60" cy="34" r="17" fill="#f8fafc" />
      {/* gölgelendirme */}
      <path d="M38 126 a32 32 0 0 0 50 4" fill="none" stroke="#cbd5e1" strokeWidth="4" opacity="0.6" />
      {/* kollar */}
      <g stroke="#7c5a3a" strokeWidth="3" strokeLinecap="round" fill="none">
        <path d="M38 64 L14 50 M22 55 L16 44" />
        <g className="snowman-wave">
          <path d="M82 64 L104 46 M97 52 L106 56" />
        </g>
      </g>
      {/* düğmeler */}
      <circle cx="60" cy="62" r="2.6" fill="#1f2937" />
      <circle cx="60" cy="72" r="2.6" fill="#1f2937" />
      <circle cx="60" cy="104" r="3" fill="#1f2937" />
      <circle cx="60" cy="116" r="3" fill="#1f2937" />
      {/* yüz */}
      <circle cx="54" cy="30" r="2.2" fill="#1f2937" />
      <circle cx="66" cy="30" r="2.2" fill="#1f2937" />
      <path d="M60 35 L76 38 L60 39 Z" fill="#fbbf24" />
      <path d="M52 42 q8 6 16 0" fill="none" stroke="#1f2937" strokeWidth="2" strokeLinecap="round" />
      {/* atkı */}
      <path d="M40 50 q20 10 40 0 l0 7 q-20 10 -40 0 Z" fill={scarf} />
      <path d="M70 55 l6 22 l-9 1 l-3 -20 Z" fill={scarf} />
      <path d="M71 62 l6 -1 M73 69 l6 -1" stroke={stripe} strokeWidth="2.5" />
      <path d="M48 53 l0 7 M58 55 l0 7 M68 54 l0 7" stroke={stripe} strokeWidth="2.5" />
      {/* şapka */}
      <rect x="40" y="16" width="40" height="5" rx="2" fill="#1e293b" />
      <rect x="46" y="-2" width="28" height="19" rx="3" fill="#1e293b" />
      <rect x="46" y="11" width="28" height="4" fill={stripe} />
    </svg>
  );
}

export function SnowGround() {
  return (
    <div className="relative mt-6 h-[200px] sm:h-[260px]" aria-hidden="true">
      <div className="aurora aurora-sky">
        <div className="aurora-band b1" />
        <div className="aurora-band b2" />
        <div className="aurora-band b3" />
      </div>
      <div className="snow-ground" />
      <div className="absolute bottom-1 left-[2%] h-[100px] sm:left-[4%] sm:h-[130px]">
        <Snowman />
      </div>
      <div className="absolute bottom-1 right-[2%] h-[90px] sm:right-[4%] sm:h-[115px]">
        <Snowman flip scarf="#7dd3fc" stripe="#f8fafc" />
      </div>
    </div>
  );
}
