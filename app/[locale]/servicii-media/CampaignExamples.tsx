import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, MessageCircle, Play, X } from "lucide-react";
import { MEDIA_SERVICE_CHANNEL_CAPABILITIES, MEDIA_SERVICE_PACKAGES, listingReferenceForMediaPackage } from "@/lib/media-packages";
import s from "./media.module.css";

export type Example = {
  slug: string;
  name: string;
  photos: readonly string[];
  description: string;
  duration: string;
  lazy: boolean;
  kind: "listing" | "creative";
  coverAlt: string;
  id?: string;
  listingRoOnly?: boolean;
};

export const examples: { Imobiliare: Example[]; Auto: Example[] } = {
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
      kind: "listing",
      coverAlt: "Copertă: Stil de viață, Fără compromis, Prima seară",
    },
  ],
  Auto: [
    {
      slug: "x5",
      name: "Noul X5, 3 unghiuri de vânzare",
      photos: [
        "Detaliu: grila iluminată a BMW X5",
        "Prezență: BMW X5 alb, vedere trei sferturi",
        "BMW X5 alb, frontal, pe un drum de pădure",
      ],
      description: "Demo creativ. Trei unghiuri de vânzare: Prezență, Fără compromis și Prima drumeție.",
      duration: "00:16",
      lazy: true,
      kind: "creative",
      coverAlt: "Copertă: Prezență, Fără compromis, Prima drumeție",
    },
  ],
};

export type Category = keyof typeof examples;
export const EXAMPLES_COMING_SOON = "exemple noi în curând";

function emptyExamplesTitle(category: Category) {
  return `${category} — ${EXAMPLES_COMING_SOON}`;
}

function EmptyExamples({ category }: { category: Category }) {
  return (
    <div className={s.emptyExamples}>
      <p className={s.emptyTitle}>{emptyExamplesTitle(category)}</p>
      <p>Pregătim demonstrații pentru această categorie. Trimite anunțul și îți arătăm ce putem crea.</p>
      <a className={s.primary} href="#formular">Cere o ofertă <ArrowUpRight aria-hidden size={18} /></a>
    </div>
  );
}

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
            <p>{item.kind === "creative" ? "Demo creativ" : "Demonstrație locală"} · 9∶16 · {item.duration}</p>
          </div>
          <button type="button" aria-label="Închide" onClick={close}><X /></button>
        </div>
        <p id="clip-info" className="sr-only">{item.description}{item.kind === "creative" ? " Muzică cu versuri, redată fără sunet până apeși." : item.lazy ? " Voce și subtitrări în română." : " Muzică instrumentală, fără dialog."}</p>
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

function Photo({ item, shot, sizes }: { item: Example; shot: number | "poster"; sizes: string }) {
  return (
    <Image fill src={`/servicii-media/${item.slug}-${shot}.webp`} sizes={sizes}
      alt={shot === "poster" ? "" : item.photos[shot - 1]} />
  );
}

function LoopFrame({ item, shot, sizes }: { item: Example; shot: number; sizes: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [motionOk, setMotionOk] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setMotionOk(!media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const video = ref.current;
    if (!video || !motionOk) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void video.play().catch(() => undefined);
      else video.pause();
    }, { threshold: 0.2 });
    observer.observe(video);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, [motionOk]);

  if (!motionOk) return <Photo item={item} shot={shot} sizes={sizes} />;

  return (
    <video ref={ref} className={s.loop} muted loop playsInline preload="metadata"
      poster={`/servicii-media/${item.slug}-${shot}.webp`}
      aria-label={item.photos[shot - 1]}>
      <source src={`/servicii-media/${item.slug}-${shot}.webm`} type="video/webm" />
      <source src={`/servicii-media/${item.slug}-${shot}.mp4`} type="video/mp4" />
    </video>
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
  category: Category; item: Example | undefined; play: (item: Example) => void;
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
                aria-label={selected && item ? `Redă demonstrația ${item.name} pentru ${label}` : `Selectează ${label}`}
                onPointerDown={() => { swiped.current = false; }}
                onClick={(event) => {
                  if (swiped.current && event.detail) return;
                  if (selected && item) play(item);
                  else setActive(index);
                }}>
                <span className={s.frame}>
                  <Image key={art} src={`/servicii-media/campanie-${art}.png`} width={2172} height={724}
                    sizes="(max-width: 700px) min(265vw, 1440px), (max-width: 1920px) 94vw, 1720px"
                    alt="" draggable={false} style={{ transform: `translateX(-${index * 20}%)` }} />
                  {selected && <>
                    <PlayIcon />
                    <span className={s.demoLabel}><b>{label}</b>{item ? `Demo · ${item.name}` : emptyExamplesTitle(category)}</span>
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
  const showListing = Boolean(item.id) && (!item.listingRoOnly || locale === "ro");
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
      {showListing && item.id ? <figure className={s.listingPreview}>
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
  current: Example | undefined;
  choose: (index: number) => void;
  play: (item: Example) => void;
  locale: "ro" | "en";
};

export function CampaignExamples({ category, select, current, choose, play, locale }: ExamplesProps) {
  const categoryExamples = examples[category];
  return (
    <>
      <section id="showcase" className={`${s.wrap} ${s.showcase}`}>
        <div id="cum-functioneaza">
          <h2>De la fotografii<br /> la primul cadru.</h2>
          <p>Folosim fotografiile tale pentru a crea videoclipuri pregătite pentru promovare pe rețelele sociale.</p>
          {categoryExamples.length > 0 ? (
            <div className={s.choices} role="group" aria-label="Exemplu de transformare">
              {categoryExamples.map((item, index) => (
                <button key={item.slug} type="button" aria-pressed={current === item} onClick={() => choose(index)}>
                  {item.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {current ? (
          <figure key={current.slug} className={s.story}>
            <div className={s.originals} data-count={current.photos.length}>
              {current.photos.map((_, index) => (
                <span key={index}>
                  {current.kind === "creative"
                    ? <LoopFrame item={current} shot={index + 1} sizes="(max-width: 760px) 30vw, 19vw" />
                    : <Photo item={current} shot={index + 1} sizes="(max-width: 760px) 30vw, 19vw" />}
                </span>
              ))}
            </div>
            <ArrowRight aria-hidden strokeWidth={1.2} />
            <button type="button" aria-label={`Redă demonstrația ${current.name}`} onClick={() => play(current)}>
              <Photo item={current} shot="poster" sizes="(max-width: 760px) 26vw, 15vw" />
              <PlayIcon />
            </button>
            <figcaption data-solo={current.kind === "creative" || undefined}>
              {current.kind === "creative" ? null : "Fotografii din anunț"}
              <span>Clip demonstrativ</span>
            </figcaption>
          </figure>
        ) : (
          <EmptyExamples category={category} />
        )}
      </section>

      <Distribution category={category} item={current} play={play} />
      {current ? <Marketplace item={current} locale={locale} /> : null}

      <section id="portofoliu" className={s.portfolio}>
        <div className={s.wrap}>
          <div className={s.headingRow}>
            <h2>Vezi ce putem crea pentru tine.</h2>
            <Categories category={category} select={select} />
          </div>
          {categoryExamples.length === 0 ? (
            <EmptyExamples category={category} />
          ) : (
            <div className={s.gallery}>
              {categoryExamples.map((item) => (
                <button data-play key={item.slug} type="button" onClick={() => play(item)}
                  aria-label={`Redă demonstrația ${item.name}`} className={s.coverCard}>
                  <span className={s.coverArt}>
                    <Image fill src={`/servicii-media/${item.slug}-poster-wide.webp`}
                      sizes="(max-width: 700px) 92vw, 92vw"
                      alt={item.coverAlt} />
                    <PlayIcon />
                  </span>
                  <span className={s.coverCaption}>
                    <strong>{item.name}</strong> {item.kind === "creative" ? "Demo creativ" : "Demonstrație locală"} · {item.duration}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
