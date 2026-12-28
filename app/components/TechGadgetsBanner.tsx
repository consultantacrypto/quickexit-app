import { Link } from "@/src/i18n/navigation";

type TechGadgetsBannerProps = {
  locale: string;
};

export default function TechGadgetsBanner({ locale }: TechGadgetsBannerProps) {
  const romanian = locale !== "en";
  return (
    <aside className="mx-auto mb-8 max-w-7xl px-4 md:px-8">
      <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border-2 border-black bg-[#F7F4EC] px-4 py-4 shadow-[4px_4px_0_0_#FFD100] sm:flex-row sm:items-center">
        <p className="text-sm font-bold text-black">
          {romanian
            ? "Cauți un robot sau un gadget verificat? Vezi catalogul Tech & Roboți recomandați."
            : "Looking for a checked robot or gadget? See the recommended Tech & Robots catalog."}
        </p>
        <Link
          href="/tech-recomandat"
          className="inline-flex items-center justify-center rounded-xl border-2 border-black bg-[#FFD100] px-4 py-2 text-[11px] font-black uppercase tracking-widest text-black"
        >
          {romanian ? "Tech recomandat" : "Recommended tech"}
        </Link>
      </div>
    </aside>
  );
}
