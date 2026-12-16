import type { ReactNode } from "react";
import { HOME_HOLIDAY_ENABLED } from "@/lib/homeHoliday";

/** Intense red, the Lamborghini red Dani asked for, and a deep Christmas green. */
const RED = "#E10600";
const GREEN = "#0C8A3C";

function SantaHat() {
  return (
    <svg className="qe-holiday-hat" viewBox="0 0 40 36" aria-hidden="true">
      <path d="M8 27.5c6.2-1.2 10.4-8.6 16.6-16.2 1.7-2.1 4.2-4.4 7.2-5.2-2.2 3.2-3.4 6.4-3.6 9.2 3.2-1.4 6.2-.6 7.6.8-4.6 2.2-8.4 6.6-11.2 12.2H8Z" fill={RED} />
      <circle cx="32.2" cy="7.2" r="4.1" fill="#fff" />
      <ellipse cx="15.5" cy="29.2" rx="12.2" ry="4.3" fill="#fff" />
      <ellipse cx="15.5" cy="28.4" rx="8.4" ry="2.1" fill="#f3f3f3" />
    </svg>
  );
}

function LightString({ length }: { length: number }) {
  const count = Math.max(5, Math.min(12, Math.round(length * 1.35)));
  return (
    <span className="qe-holiday-lights" aria-hidden="true">
      <span className="qe-holiday-wire" />
      {Array.from({ length: count }, (_, index) => {
        const along = count === 1 ? 0.5 : index / (count - 1);
        const sag = Math.sin(along * Math.PI);
        const red = index % 2 === 0;
        return (
          <span
            key={index}
            className={`qe-holiday-bulb ${red ? "qe-holiday-bulb-red" : "qe-holiday-bulb-green"}${index % 2 === 1 ? " qe-holiday-bulb-breathe" : ""}`}
            style={{ left: `${along * 100}%`, top: `${sag * 0.045}em` }}
          />
        );
      })}
    </span>
  );
}

function withSantaHat(core: string, santaHat: boolean): ReactNode {
  if (!santaHat) return core;
  const index = core.indexOf("i");
  if (index === -1) return core;
  return (
    <>
      {core.slice(0, index)}
      <span className="qe-holiday-i">
        i
        <SantaHat />
      </span>
      {core.slice(index + 1)}
    </>
  );
}

/**
 * Black headline text with the winter installation.
 * When the flag is off, the string is returned unchanged.
 * The hat is only drawn on the first dotted "i" (Romanian "Vinde").
 * English "Sell" has no dotted i, so it gets the lights and no hat.
 */
export default function HolidayBlackText({
  text,
  santaHat = false,
}: {
  text: string;
  santaHat?: boolean;
}) {
  if (!HOME_HOLIDAY_ENABLED) return text;

  const lead = text.match(/^\s*/)?.[0] ?? "";
  const tail = text.match(/\s*$/)?.[0] ?? "";
  const core = text.slice(lead.length, text.length - tail.length);
  if (!core) return text;

  return (
    <>
      {lead}
      <span className="qe-holiday-word">
        {withSantaHat(core, santaHat)}
        <LightString length={core.length} />
      </span>
      {tail}
    </>
  );
}
