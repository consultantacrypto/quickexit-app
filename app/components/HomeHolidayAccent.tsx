import { HOME_HOLIDAY_ENABLED } from "@/lib/homeHoliday";

const BULB_STOPS = [0.06, 0.15, 0.24, 0.33, 0.42, 0.51, 0.6, 0.69, 0.78, 0.87, 0.96] as const;

const BULB_TONES = ["gold", "ivory", "deep"] as const;

/** Shallow sag, in the 18px string box. Ends sit higher than the middle. */
function wireY(t: number): number {
  const y0 = 6.2;
  const y1 = 11.2;
  const u = 1 - t;
  return u * u * y0 + 2 * u * t * y1 + t * t * y0;
}

function HolidaySnowflake({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 1.8v20.4M3.6 6.6l16.8 10.8M3.6 17.4 20.4 6.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="1.35" fill="currentColor" />
    </svg>
  );
}

/**
 * Decorative only. Absolutely positioned in the hero's top padding, so it
 * does not shift the headline, search, categories, or listing grid.
 */
export default function HomeHolidayAccent() {
  if (!HOME_HOLIDAY_ENABLED) return null;

  return (
    <div className="qe-holiday" aria-hidden="true">
      <HolidaySnowflake className="qe-holiday-flake qe-holiday-flake-side" />
      <div className="qe-holiday-string">
        <svg className="qe-holiday-wire" viewBox="0 0 100 18" preserveAspectRatio="none" aria-hidden="true">
          <path
            d="M0 6.2 Q 50 11.2 100 6.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.75"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
          />
        </svg>
        {BULB_STOPS.map((t, index) => {
          const tone = BULB_TONES[index % BULB_TONES.length];
          const breathe = index % 2 === 1;
          return (
            <span
              key={t}
              className={`qe-holiday-bulb qe-holiday-bulb-${tone}${breathe ? " qe-holiday-bulb-breathe" : ""}`}
              style={{ left: `${t * 100}%`, top: `${wireY(t) - 2.5}px` }}
            />
          );
        })}
      </div>
      <HolidaySnowflake className="qe-holiday-flake qe-holiday-flake-side qe-holiday-flake-side-r" />
    </div>
  );
}
