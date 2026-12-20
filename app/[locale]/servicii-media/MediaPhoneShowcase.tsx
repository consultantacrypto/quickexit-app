"use client";

import { MEDIA_SERVICE_PLATFORMS, MEDIA_SERVICE_SHOWCASE } from "@/lib/media-packages";

function Waveform() {
  const bars = [8, 14, 10, 18, 12, 16, 9, 15, 11, 17, 8, 13];
  return (
    <span className="flex h-5 items-end gap-[3px]" aria-hidden>
      {bars.map((height, index) => (
        <span
          key={`${height}-${index}`}
          className="w-[3px] rounded-full bg-[#FFD100]"
          style={{ height }}
        />
      ))}
    </span>
  );
}

function CoverArt({ kind }: { kind: "imobiliare" | "auto" | "vila" }) {
  if (kind === "auto") {
    return (
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_18%,#3a3a3a,transparent_42%),linear-gradient(180deg,#1b1b1b_0%,#0b0b0b_58%,#161616_100%)]">
        <div className="absolute inset-x-0 top-[18%] h-24 bg-[linear-gradient(90deg,transparent,rgba(255,209,0,0.18),transparent)]" />
        <svg viewBox="0 0 320 220" className="absolute inset-x-4 top-[22%] h-[34%] w-[calc(100%-2rem)]" aria-hidden>
          <ellipse cx="160" cy="168" rx="118" ry="16" fill="#000" opacity="0.45" />
          <path
            d="M46 132c8-28 28-52 62-60h104c34 8 54 32 62 60v22c0 10-8 18-18 18h-18c-4-14-16-24-32-24s-28 10-32 24h-28c-4-14-16-24-32-24s-28 10-32 24H64c-10 0-18-8-18-18v-22z"
            fill="#f4f1ea"
          />
          <path d="M108 78h104l18 28H90l18-28z" fill="#1a1a1a" />
          <path d="M118 84h84l10 18H108l10-18z" fill="#7dd3fc" opacity="0.55" />
          <circle cx="102" cy="154" r="16" fill="#111" />
          <circle cx="218" cy="154" r="16" fill="#111" />
          <circle cx="102" cy="154" r="7" fill="#FFD100" />
          <circle cx="218" cy="154" r="7" fill="#FFD100" />
          <rect x="58" y="124" width="22" height="8" rx="3" fill="#FFD100" />
          <rect x="240" y="124" width="22" height="8" rx="3" fill="#FFD100" />
        </svg>
      </div>
    );
  }

  if (kind === "vila") {
    return (
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#1d4e89_0%,#f2b36d_42%,#1a1a1a_43%,#0d0d0d_100%)]">
        <div className="absolute right-8 top-10 h-12 w-12 rounded-full bg-[#FFD100] opacity-90" />
        <svg viewBox="0 0 320 280" className="absolute inset-x-0 top-[22%] h-[40%] w-full" aria-hidden>
          <path d="M0 168h320v112H0z" fill="#16351f" />
          <path d="M38 168 160 78l122 90v70H38z" fill="#f4efe4" />
          <path d="M38 168 160 78l122 90" fill="none" stroke="#111" strokeWidth="8" />
          <rect x="142" y="176" width="36" height="62" fill="#111" />
          <rect x="78" y="176" width="34" height="28" fill="#7dd3fc" />
          <rect x="208" y="176" width="34" height="28" fill="#7dd3fc" />
          <rect x="78" y="214" width="34" height="24" fill="#d6d3cb" />
          <rect x="208" y="214" width="34" height="24" fill="#d6d3cb" />
        </svg>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 bg-[linear-gradient(180deg,#d9c7a4_0%,#f3ead8_38%,#cbb892_39%,#8d7a58_100%)]">
      <div className="absolute left-6 top-10 h-28 w-20 rounded-sm bg-[#9fd4ef] shadow-[inset_0_0_0_6px_#f7f1e4]" />
      <div className="absolute right-8 top-16 h-16 w-24 rounded-sm bg-[#efe6d4]" />
      <div className="absolute inset-x-8 top-[42%] h-16 rounded-md bg-[#f7f4ec] shadow-[0_10px_0_#c4b394]" />
      <div className="absolute top-[44%] left-12 h-10 w-16 rounded-sm bg-[#2b2b2b]" />
      <div className="absolute top-[44%] right-12 h-10 w-20 rounded-sm bg-[#FFD100]" />
      <div className="absolute inset-x-0 bottom-0 h-[26%] bg-[#6f5d40]" />
    </div>
  );
}

export function PhoneFrame({
  kind,
  format,
  hook,
  priceTag,
  compact = false,
}: {
  kind: "imobiliare" | "auto" | "vila";
  format: string;
  hook: string;
  priceTag: string;
  compact?: boolean;
}) {
  return (
    <div
        className={`rounded-[2.1rem] border-[5px] border-black bg-black p-2 shadow-[8px_8px_0_0_#FFD100] ${
        compact ? "w-[200px]" : "w-full"
      }`}
    >
      <div className="relative aspect-[9/16] overflow-hidden rounded-[1.6rem] bg-neutral-900">
        <CoverArt kind={kind} />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />
        <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
          <span className="rounded-full bg-black/70 px-2.5 py-1 text-[9px] font-black uppercase tracking-widest text-[#FFD100]">
            {format}
          </span>
          <span className="rounded-full bg-[#FFD100] px-2.5 py-1 text-[10px] font-black text-black">
            {priceTag}
          </span>
        </div>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full border-[3px] border-black bg-[#FFD100] text-black shadow-[4px_4px_0_0_#000]">
            <span className="ml-0.5 text-lg font-black" aria-hidden>
              ▶
            </span>
          </span>
        </div>
        {compact ? (
          <p className="absolute inset-x-3 bottom-3 text-center text-[10px] font-black uppercase tracking-widest text-[#FFD100]">
            Voce RO · 9:16
          </p>
        ) : (
          <div className="absolute inset-x-3 bottom-3 space-y-2">
            <p className="text-sm font-black uppercase italic leading-tight text-white">{hook}</p>
            <div className="flex items-center justify-between gap-2">
              <Waveform />
              <span className="text-[9px] font-black uppercase tracking-widest text-[#FFD100]">
                Voce RO
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              {MEDIA_SERVICE_PLATFORMS.slice(0, 4).map((platform) => (
                <span
                  key={platform}
                  className="rounded-full bg-white/15 px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-white"
                >
                  {platform}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function MediaPhoneShowcase() {
  return (
    <section id="showcase" aria-labelledby="showcase-heading" className="scroll-mt-28">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="text-[10px] font-black uppercase tracking-[0.22em] text-neutral-500">
            Format vertical 9:16
          </p>
          <h2
            id="showcase-heading"
            className="mt-2 text-2xl font-black uppercase italic tracking-tighter text-black md:text-3xl"
          >
            Clipuri de vânzare, nu doar AI
          </h2>
          <p className="mt-3 text-sm font-medium leading-relaxed text-neutral-600 md:text-base">
            Producție completă: voce în română, hook, preț și CTA. Apoi distribuție pe 6 canale și
            către audiența QuickExit.
          </p>
        </div>
        <p className="text-[11px] font-black uppercase tracking-widest text-neutral-500 md:hidden">
          Glisează pentru clipuri →
        </p>
      </div>

      <div className="relative mt-6">
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-[#F7F4EC] to-transparent md:hidden" />
        <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-3 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0 md:pb-0">
          {MEDIA_SERVICE_SHOWCASE.map((clip) => (
            <article
              key={clip.id}
              className="w-[72vw] max-w-[270px] shrink-0 snap-center md:w-auto md:max-w-none"
            >
              <div className="mx-auto w-full max-w-[270px] md:max-w-none">
                <PhoneFrame
                  kind={clip.id}
                  format={clip.format}
                  hook={clip.hook}
                  priceTag={clip.priceTag}
                />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
