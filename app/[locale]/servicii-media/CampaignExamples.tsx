import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, MessageCircle, Play, X } from "lucide-react";
import { MEDIA_SERVICE_CHANNEL_CAPABILITIES, MEDIA_SERVICE_PACKAGES, listingReferenceForMediaPackage } from "@/lib/media-packages";
import { getMediaExamplesByCategory } from "@/lib/mediaExamples";
import s from "./media.module.css";

// Local edits of the public listing photographs, separate from published QuickExit Shorts.
export const examples = {
  Imobiliare: [
    {
      slug: "herastrau",
      name: "Un anunț, 3 unghiuri de vânzare",
      id: "385ec993-b268-4bf3-bd57-2275af200fa2",
      photos: ["Diningul apartamentului din Cartierul Francez", "Terasa cu bambus"],
      description: "Apartament în Herăstrău, Cartierul Francez. Trei unghiuri de vânzare din același anunț.",
      duration: "00:50",
      lazy: true,
      listingRoOnly: true,
    },
    {
      slug: "mamaia", name: "Hotel Mamaia", id: "b24f7eb6-37cf-4b96-a890-0ca1b76f9d46",
      photos: ["Fațada hotelului cu balcoane", "Cameră dublă"],
      description: "Exteriorul hotelului, camera dublă și detaliile de amenajare.",
      duration: "00:12",
      lazy: false,
      listingRoOnly: false,
    },
  ],
  Auto: [
    {
      slug: "audi", name: "Audi E5 Sportback", id: "0e76c9f6-742a-4782-8a87-1c28dd6175ae",
      photos: ["Audi E5 văzut din față", "Volan și bord digital"],
      description: "Farurile și profilul mașinii, detaliile jantelor, bordul și scaunele.",
      duration: "00:12",
      lazy: false,
      listingRoOnly: false,
    },
    {
      slug: "li", name: "Li Auto L9", id: "aa4f5597-83f8-47fd-915a-6d537c415076",
      photos: ["Exteriorul SUV-ului", "Scaunele din al doilea rând"],
      description: "Exteriorul mașinii, bordul și cele trei rânduri de scaune.",
      duration: "00:12",
      lazy: false,
      listingRoOnly: false,
    },
  ],
};
export type Category = keyof typeof examples;
export type Example = (typeof examples)[Category][number];

export function Categories({ category, select }: { category: Category; select: (next: Category) => void }) {
  return (
    <div role="group" aria-label="Categorie" className={s.tabs}>
      {(["Imobiliare", "Auto"] as const).map((name) => (
        <button key={name} type="button" aria-pressed={name === category} onClick={() => select(name)}>
          {name}
        </button>
      ))}
    </div>
  );
}

export function PlayIcon() {
  return <span className={s.play}><Play aria-hidden size={18} fill="currentColor" /></span>;
}

export function Player({ item, close }: { item: Example; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog ref={ref} className={s.player} aria-labelledby="clip-title" aria-describedby="clip-info"
      onCancel={close} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div>
        <div className={s.playerTitle}>
          <div>
            <strong id="clip-title">{item.name}</strong>
            <p>Demonstrație locală · 9∶16 · {item.duration}</p>
          </div>
          <button type="button" aria-label="Închide" onClick={close}><X /></button>
        </div>
        <p id="clip-info" className="sr-only">{item.description}{item.lazy ? " Voce și subtitrări în română." : " Muzică instrumentală, fără dialog."}</p>
        {failed ? (
          <p role="alert">Clipul nu s-a putut încărca. Închide fereastra și încearcă din nou.</p>
        ) : (
          <video aria-label={item.name} aria-describedby="clip-info"
            autoPlay={!item.lazy} muted controls playsInline
            preload={item.lazy ? "none" : "metadata"}
            src={`/servicii-media/${item.slug}.mp4`} poster={`/servicii-media/${item.slug}-poster.webp`}
            onError={() => setFailed(true)} />
        )}
      </div>
    </dialog>
  );
}

function Photo({ item, shot, sizes }: { item: Example; shot: 1 | 2 | "poster"; sizes: string }) {
  return (
    <Image fill src={`/servicii-media/${item.slug}-${shot}.webp`} sizes={sizes}
      alt={shot === "poster" ? "" : item.photos[shot - 1]} />
  );
}

const channels = ["facebook", "tiktok", "instagram", "youtube", "x_corporate"] as const;

function PlatformIcon({ channel }: { channel: typeof channels[number] }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" width="32" height="32" aria-hidden data-network={channel}>
      {channel === "tiktok" &&
        <path d="M14 2h3a5 5 0 0 0 5 5v4a9 9 0 0 1-5-1.6v6.1A6.5 6.5 0 1 1 10 9v4a2.6 2.6 0 1 0 3 2.5V2Z" />}
      {channel === "x_corporate" &&
        <path fillRule="evenodd" d="M2 2h6.2l5.2 7.1L19.6 2H22l-7.5 8.6L22.8 22h-6.2l-5.8-7.9L3.9 22H1.5l8.2-9.4ZM5.4 3.8l12.1 16.4h1.9L7.3 3.8Z" />}
      {channel === "instagram" && <>
        <g stroke="currentColor" fill="none" strokeWidth="2">
          <rect x="2" y="2" width="20" height="20" rx="6" /><circle cx="12" cy="12" r="4.6" />
        </g><circle cx="18" cy="6" r="1.3" />
      </>}
      {channel === "facebook" &&
        <path fill="#1877f2" d="M12 1a11 11 0 0 0-1.6 21.9v-7.7H7.6V12h2.8V9.6c0-2.8 1.7-4.3 4.2-4.3 1.1 0 2.4.2 2.4.2v2.7h-1.4c-1.4 0-1.8.8-1.8 1.7V12h3l-.5 3.2h-2.5v7.7A11 11 0 0 0 12 1" />}
      {channel === "youtube" &&
        <path fill="#ff0033" fillRule="evenodd" d="M12 4C1 4 1 4 1 12s0 8 11 8 11 0 11-8S23 4 12 4ZM10 8l6 4-6 4Z" />}
    </svg>
  );
}

function Distribution({ category, item, play }: {
  category: Category; item: Example; play: (item: Example) => void;
}) {
  const [active, setActive] = useState(2);
  const stage = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const art = category === "Auto" ? "auto" : "case";

  useEffect(() => {
    const node = stage.current;
    if (!node || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      node.classList.add(s.arrive);
      observer.disconnect();
    }, { rootMargin: "0px 0px 50px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <section id="distributie" className={s.distribution} aria-labelledby="distribution-title">
      <div className={s.wrap}>
        <div className={s.campaignTitle}>
          <div className={s.signature}><span aria-hidden />QuickExit Media</div>
          <div>
            <h2 id="distribution-title">O campanie. Cinci canale.</h2>
            <p>Același clip, cu text adaptat fiecărei platforme.</p>
          </div>
        </div>
        <div className={s.networks} role="group" aria-label="Previzualizare pe platformă">
          {channels.map((channel, index) => {
            const label = MEDIA_SERVICE_CHANNEL_CAPABILITIES[channel].label;
            return (
              <button key={channel} type="button" aria-label={label} aria-pressed={active === index}
                onClick={() => setActive(index)}>
                <PlatformIcon channel={channel} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        <div ref={stage} className={s.stage}
          onAnimationEnd={(event) => {
            if (event.target instanceof HTMLImageElement) stage.current?.classList.remove(s.arrive);
          }}
          onTouchStart={(event) => {
            swiped.current = false;
            const touch = event.touches[0];
            start.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
          }}
          onTouchCancel={() => { start.current = null; }}
          onTouchEnd={(event) => {
            const origin = start.current;
            start.current = null;
            if (!origin || event.touches.length) return;
            const { clientX, clientY } = event.changedTouches[0];
            const dx = clientX - origin.x;
            if (Math.abs(dx) < 38 || Math.abs(dx) < Math.abs(clientY - origin.y) * 1.4) return;
            swiped.current = true;
            setActive((previous) => (previous + (dx < 0 ? 1 : -1) + channels.length) % channels.length);
          }}>
          {channels.map((channel, index) => {
            const label = MEDIA_SERVICE_CHANNEL_CAPABILITIES[channel].label;
            const selected = index === active;
            // Wrap the two neighbours on each side so the mobile track loops.
            const middle = Math.floor(channels.length / 2);
            const offset = (index - active + channels.length + middle) % channels.length - middle;
            return (
              <button type="button" key={channel} className={s.panel} data-offset={offset}
                tabIndex={selected ? 0 : -1}
                aria-label={selected ? `Redă demonstrația ${item.name} pentru ${label}` : `Selectează ${label}`}
                onPointerDown={() => { swiped.current = false; }}
                onClick={(event) => {
                  if (swiped.current && event.detail) return;
                  if (selected) play(item);
                  else setActive(index);
                }}>
                <span className={s.frame}>
                  <Image src={`/servicii-media/campanie-${art}.png`} width={2172} height={724}
                    sizes="(max-width: 700px) min(265vw, 1440px), (max-width: 1920px) 94vw, 1720px"
                    alt="" draggable={false} style={{ transform: `translateX(-${index * 20}%)` }} />
                  {selected && <>
                    <PlayIcon />
                    <span className={s.demoLabel}><b>{label}</b>Demo · {item.name}</span>
                  </>}
                </span>
              </button>
            );
          })}
        </div>
        <div className={s.deliverables}>
          <span>5 sau 10 clipuri MP4</span>
          <span>25 sau 50 de publicări planificate</span>
          <span>Listare inclusă 30 sau 60 de zile</span>
        </div>
        <small>Imagini ilustrative generate cu AI · TikTok și X sunt în curs de confirmare.</small>
        <small>Publicăm în etape pe conturile QuickExit. Bugetul pentru reclame plătite nu este inclus.</small>
      </div>
    </section>
  );
}

function Marketplace({ item, locale }: { item: Example; locale: "ro" | "en" }) {
  const showListing = !item.listingRoOnly || locale === "ro";
  return (
    <section id="listare" className={`${s.wrap} ${s.listing}`}>
      <div>
        <h2>Campania ta are și o destinație.</h2>
        <p>Din videoclip, cumpărătorul ajunge la anunțul tău pe QuickExit. Acolo poate vedea detaliile și te poate contacta.</p>
        <dl>
          {(["esential", "accelerare"] as const).map((id) => {
            const listing = listingReferenceForMediaPackage(id);
            return (
              <div key={id}>
                <dt>{listing.durationDays} de zile</dt>
                <dd><b>{MEDIA_SERVICE_PACKAGES[id].name}</b>
                  <span>Valoare separată de {listing.referenceRon} RON</span>
                </dd>
              </div>
            );
          })}
        </dl>
        <p className={s.fine}>Accelerare include listare validată și beneficiile aplicabile ale Camerei de Negociere.
          Perioada începe la publicare, după acordul tău, verificarea eligibilității și moderare.</p>
      </div>
      {showListing ? <figure className={s.listingPreview}>
        <a href={`https://www.quickexit.ro/ro/anunt/${item.id}`} target="_blank" rel="noopener noreferrer">
          <span className={s.cover}>
            <Photo item={item} shot={1} sizes="(max-width: 760px) 90vw, 46vw" />
            <span>QuickExit</span>
          </span>
          <span className={s.listingMeta}>
            <span><small>Exemplu de anunț</small><strong>{item.name}</strong></span>
            <span>Vezi anunțul <ArrowUpRight size={18} aria-hidden /></span>
          </span>
        </a>
        <figcaption>Videoclip <ArrowRight /> Anunț <ArrowRight /> <MessageCircle /> Mesaj</figcaption>
      </figure> : null}
    </section>
  );
}

type ExamplesProps = {
  category: Category;
  select: (next: Category) => void;
  current: Example;
  choose: (index: number) => void;
  play: (item: Example) => void;
  locale: "ro" | "en";
};

export function CampaignExamples({ category, select, current, choose, play, locale }: ExamplesProps) {
  const published = getMediaExamplesByCategory(category === "Auto" ? "automotive" : "real_estate")
    .find((clip) => clip.platform === "youtube");

  return (
    <>
      <section id="showcase" className={`${s.wrap} ${s.showcase}`}>
        <div id="cum-functioneaza">
          <h2>De la fotografii<br /> la primul cadru.</h2>
          <p>Folosim fotografiile tale pentru a crea videoclipuri pregătite pentru promovare pe rețelele sociale.</p>
          <div className={s.choices} role="group" aria-label="Exemplu de transformare">
            {(["Imobiliare", "Auto"] as const).flatMap((group) => examples[group].map((item, index) => (
              <button key={item.slug} type="button" aria-pressed={current === item} onClick={() => { select(group); choose(index); }}>
                {item.name}
              </button>
            )))}
          </div>
        </div>
        <figure key={current.slug} className={s.story}>
          <div className={s.originals}>
            {([1, 2] as const).map((shot) => (
              <span key={shot}><Photo item={current} shot={shot} sizes="(max-width: 760px) 30vw, 19vw" /></span>
            ))}
          </div>
          <ArrowRight aria-hidden strokeWidth={1.2} />
          <button type="button" aria-label={`Redă demonstrația ${current.name}`} onClick={() => play(current)}>
            <Photo item={current} shot="poster" sizes="(max-width: 760px) 26vw, 15vw" />
            <PlayIcon />
          </button>
          <figcaption>Fotografii din anunț <span>Clip demonstrativ</span></figcaption>
        </figure>
      </section>

      <Distribution category={category} item={current} play={play} />
      <Marketplace item={current} locale={locale} />

      <section id="portofoliu" className={s.portfolio}>
        <div className={s.wrap}>
          <div className={s.headingRow}>
            <h2>Vezi ce putem crea pentru tine.</h2>
            <Categories category={category} select={select} />
          </div>
          <div className={s.gallery}>
            {examples[category].map((item) => (
              <button data-play key={item.slug} type="button" onClick={() => play(item)}
                aria-label={`Redă demonstrația ${item.name}`}>
                {category === "Imobiliare" ? (
                  <span className={s.pair}>
                    <span><Photo item={item} shot={1} sizes="(max-width: 700px) 92vw, 55vw" /></span>
                    <span><Photo item={item} shot={2} sizes="38vw" /></span>
                  </span>
                ) : <Photo item={item} shot={1} sizes="(max-width: 700px) 92vw, 45vw" />}
                <PlayIcon />
                <span><strong>{item.name}</strong> Demonstrație locală · {item.duration}</span>
              </button>
            ))}
          </div>
          {published && (
            <a className={s.textLink} href={published.videoUrl} target="_blank" rel="noopener noreferrer">
              Vezi clipul publicat pentru {published.assetName} pe YouTube <ArrowUpRight size={19} aria-hidden />
            </a>
          )}
        </div>
      </section>
    </>
  );
}
