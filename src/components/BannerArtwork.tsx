interface BannerArtworkProps {
  bannerCss?: string;
}

/**
 * High-craft animated SVG layers rendered inside special animated banners
 * (strictly decorative & pointer-events-none so layout/text stays untouched).
 */
export function BannerArtwork({ bannerCss }: BannerArtworkProps) {
  if (bannerCss === 'banner-gojo-fx') {
    const voidBannerSrc = '/assets/aistudio/Gemini_Generated_Image_51e6f1c630d60691_6e3316ba.jpeg';
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden bg-[#020512]"
      >
        {/* Full-width widescreen Unlimited Void artwork with subtle living breath */}
        <img
          src={voidBannerSrc}
          alt=""
          draggable={false}
          className="gojo-void-banner-img absolute inset-0 w-full h-full object-cover object-center"
        />

        {/* Subtle animated cosmic sheen so the banner stays alive */}
        <div className="gojo-void-nebula absolute -inset-4 opacity-25 mix-blend-screen" />

        {/* Soft expanding energy ripples radiating from the central black hole */}
        <div className="gojo-void-wave gojo-void-wave-1 opacity-55" />
        <div className="gojo-void-wave gojo-void-wave-2 opacity-45" />
      </div>
    );
  }

  if (bannerCss === 'banner-gojo-hollow-fx') {
    const hollowBannerSrc = '/assets/aistudio/Gemini_Generated_Image_2205f99a0bb4e5c0_51183466.jpeg';
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden bg-[#04010c]"
      >
        {/* Full-width widescreen Hollow Purple artwork with subtle living breath */}
        <img
          src={hollowBannerSrc}
          alt=""
          draggable={false}
          className="hollow-banner-img absolute inset-0 w-full h-full object-cover object-center"
        />

        {/* Soft pulsing magenta-white fusion glow at the collision point */}
        <div className="hollow-collision-pulse absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 rounded-full mix-blend-screen" />

        {/* Subtle floating red/violet/blue embers */}
        <div className="hollow-sparks">
          <span className="hollow-spark" style={{ left: '24%', top: '38%', background: '#fca5a5', animationDelay: '0s' }} />
          <span className="hollow-spark" style={{ left: '42%', top: '26%', background: '#f0abfc', animationDelay: '0.6s' }} />
          <span className="hollow-spark" style={{ left: '50%', top: '52%', background: '#ffffff', animationDelay: '1.1s' }} />
          <span className="hollow-spark" style={{ left: '58%', top: '70%', background: '#e879f9', animationDelay: '0.3s' }} />
          <span className="hollow-spark" style={{ left: '74%', top: '34%', background: '#7dd3fc', animationDelay: '0.9s' }} />
        </div>

        {/* Light edge vignette for crisp profile readability */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 80% 100% at 50% 50%, transparent 55%, rgba(6, 2, 16, 0.42) 100%)',
          }}
        />
      </div>
    );
  }

  if (bannerCss === 'banner-sukuna-fx') {
    const sukunaBannerSrc = '/assets/aistudio/Gemini_Generated_Image_c859226ad901e1c7_8f86adc6.jpeg';
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden bg-[#060102]"
      >
        {/* Full-width widescreen Malevolent Shrine artwork with subtle living breath */}
        <img
          src={sukunaBannerSrc}
          alt=""
          draggable={false}
          className="sukuna-banner-img absolute inset-0 w-full h-full object-cover object-center"
        />

        {/* Subtle crimson & dark edge vignette for crisp profile readability */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 80% 100% at 50% 50%, transparent 52%, rgba(10, 2, 4, 0.45) 100%)',
          }}
        />
      </div>
    );
  }

  return null;
}

/**
 * Extra animated overlay for Moldura Seis Olhos — Gojo so it radiates
 * Limitless arcs, shimmering diamonds, and an Infinity breathing barrier.
 */
export function FrameGojoOverlay({ frameCss }: { frameCss?: string }) {
  if (frameCss !== 'frame-gojo') return null;

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -inset-[10px] rounded-full z-[4]"
    >
      <span className="gojo-frame-barrier absolute inset-0 rounded-full" />
      <svg className="gojo-frame-orbit absolute inset-0 w-full h-full" viewBox="0 0 100 100">
        <defs>
          <linearGradient id="gojoOrbArc" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="45%" stopColor="#38bdf8" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#c084fc" stopOpacity="0.9" />
          </linearGradient>
        </defs>
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke="url(#gojoOrbArc)"
          strokeWidth="2.2"
          strokeDasharray="46 38 22 42"
          strokeLinecap="round"
        />
        {/* 4 shimmering Six-Eyes star diamonds orbiting the rim */}
        <path d="M50 0 L52.6 4 L56.5 5 L52.6 6 L50 10 L47.4 6 L43.5 5 L47.4 4 Z" fill="#ffffff" />
        <path d="M50 90 L52.6 94 L56.5 95 L52.6 96 L50 100 L47.4 96 L43.5 95 L47.4 94 Z" fill="#e879f9" />
        <circle cx="5" cy="50" r="3" fill="#7dd3fc" />
        <circle cx="95" cy="50" r="3" fill="#f0abfc" />
      </svg>
    </span>
  );
}
