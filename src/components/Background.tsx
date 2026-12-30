"use client";

export default function Background() {
  return (
    <div className="bg-ambient-layer pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      {/* base vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(1200px 800px at 70% -10%, rgba(139,92,246,0.16), transparent 60%), radial-gradient(1000px 700px at 10% 110%, rgba(34,211,238,0.12), transparent 60%)",
        }}
      />
      {/* aurora blobs — soft radial sprites, heavily blurred */}
      <div
        className="blob-a absolute left-[-12%] top-[-18%] h-[38rem] w-[38rem] rounded-full blur-3xl"
        style={{ background: "radial-gradient(circle at 40% 40%, rgba(139,92,246,0.5), rgba(109,40,217,0.18) 55%, transparent 75%)" }}
      />
      <div
        className="blob-b absolute right-[-14%] top-[18%] h-[34rem] w-[34rem] rounded-full blur-3xl"
        style={{ background: "radial-gradient(circle at 55% 45%, rgba(34,211,238,0.36), rgba(8,145,178,0.12) 55%, transparent 75%)" }}
      />
      <div
        className="blob-c absolute bottom-[-24%] left-[26%] h-[32rem] w-[32rem] rounded-full blur-3xl"
        style={{ background: "radial-gradient(circle at 50% 50%, rgba(217,70,239,0.3), rgba(112,26,117,0.12) 55%, transparent 75%)" }}
      />
      {/* faint grid, masked to the middle */}
      <div
        className="absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.55) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.55) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse 85% 62% at 50% 38%, black, transparent)",
          WebkitMaskImage: "radial-gradient(ellipse 85% 62% at 50% 38%, black, transparent)",
        }}
      />
      {/* fine film grain via SVG noise — barely-there texture */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.035] mix-blend-overlay">
        <filter id="noiseFilter">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="4" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#noiseFilter)" />
      </svg>
    </div>
  );
}