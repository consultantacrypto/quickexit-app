import type { PageLocale } from "@/lib/seo";

export const CRYPTO_GUIDE_PUBLISHED_AT = "2026-12-30";
export const CRYPTO_GUIDE_PUBLISHED_AT_ISO = "2026-12-30T00:00:00.000Z";

export const CRYPTO_GUIDE_SLUGS = [
  "vinde-masina-pe-crypto",
  "cumpara-apartament-cu-bitcoin-bucuresti",
  "anunturi-cu-plata-crypto",
  "cumpara-masina-cu-crypto",
] as const;

export type CryptoGuideSlug = (typeof CRYPTO_GUIDE_SLUGS)[number];

export type CryptoGuideInline =
  | { type: "text"; value: string }
  | { type: "strong"; value: string }
  | { type: "link"; label: string; href: string };

export type CryptoGuideBlock =
  | { type: "h2"; text: string }
  | { type: "p"; parts: CryptoGuideInline[] }
  | { type: "ul"; items: CryptoGuideInline[][] }
  | { type: "ol"; items: CryptoGuideInline[][] };

export type CryptoGuideFaq = {
  question: string;
  answer: string;
};

export type CryptoGuideCopy = {
  title: string;
  description: string;
  h1: string;
  abstract: string;
  breadcrumb: string;
  blocks: CryptoGuideBlock[];
  faqs: CryptoGuideFaq[];
};

export const CRYPTO_GUIDE_LINK_LABELS: Record<
  CryptoGuideSlug,
  Record<PageLocale, string>
> = {
  "vinde-masina-pe-crypto": {
    ro: "Cum vinzi o mașină pe crypto",
    en: "How to sell a car for crypto",
  },
  "cumpara-apartament-cu-bitcoin-bucuresti": {
    ro: "Cum cauți un apartament cu Bitcoin în București",
    en: "Looking for an apartment in Bucharest with Bitcoin",
  },
  "anunturi-cu-plata-crypto": {
    ro: "Anunțuri cu plată în crypto",
    en: "Listings accepting crypto payment",
  },
  "cumpara-masina-cu-crypto": {
    ro: "Cum cumperi o mașină cu crypto",
    en: "How to buy a car with crypto",
  },
};

const GUIDES: Record<CryptoGuideSlug, Record<PageLocale, CryptoGuideCopy>> = {
  "vinde-masina-pe-crypto": {
    ro:     {
      title: "Cum vinzi o mașină pe crypto sau USDT | Quick Exit",
      description: "Pașii pentru a publica pe Quick Exit un anunț auto cu plată în crypto, integral, parțial sau negociabil, și ce verifici înainte să predai mașina.",
      h1: "Cum vinzi o mașină pe crypto în România",
      abstract: "Pe Quick Exit poți publica un anunț pentru mașina ta și poți indica dacă accepți plată în criptomonede: integral, parțial sau negociabil. Alegi dintre USDC, USDT, BTC, ETH, BNB, XRP și SOL. Plata se face direct între tine și cumpărător, iar Quick Exit nu primește și nu transferă criptomonede.",
      breadcrumb: "Vinde o mașină pe crypto",
      blocks: [
      { type: "h2", text: "Răspuns pe scurt" },
      { type: "p", parts: [{ type: "text", value: "Pe Quick Exit poți publica un anunț pentru mașina ta și poți indica dacă accepți plată în criptomonede: integral, parțial sau negociabil. Alegi dintre USDC, USDT, BTC, ETH, BNB, XRP și SOL. Plata se face direct între tine și cumpărător, iar Quick Exit nu primește și nu transferă criptomonede." }] },
      { type: "h2", text: "Ce poți trece în anunțul auto" },
      { type: "p", parts: [{ type: "text", value: "Quick Exit este un marketplace pe care vânzătorii publică active și primesc oferte. Preferința de plată în crypto este declarată de vânzător în formularul de publicare. Pentru o mașină ai patru variante la întrebarea „Accepți plata în criptomonede?”:" }] },
      { type: "ul", items: [
        [{ type: "strong", value: "Nu:" }, { type: "text", value: " anunțul nu indică plata în crypto." }],
        [{ type: "strong", value: "Integral:" }, { type: "text", value: " accepți criptomonede pentru întregul preț." }],
        [{ type: "strong", value: "Parțial:" }, { type: "text", value: " accepți o parte din preț în crypto, fără un procent fix stabilit de platformă." }],
        [{ type: "strong", value: "Negociabil:" }, { type: "text", value: " ești deschis să discuți plata în crypto cu cumpărătorul." }],
      ] },
      { type: "p", parts: [{ type: "text", value: "Dacă alegi una dintre ultimele trei variante, selectezi cel puțin o monedă. Poți vedea " }, { type: "link", label: "mașinile și motocicletele cu plată crypto", href: "https://www.quickexit.ro/ro/anunturi?category=auto&crypto=1" }, { type: "text", value: " sau toate anunțurile din " }, { type: "link", label: "categoria Auto & Moto", href: "https://www.quickexit.ro/ro/categorii/auto" }, { type: "text", value: "." }] },
      { type: "h2", text: "Cum vinzi mașina, pas cu pas" },
      { type: "ol", items: [
        [{ type: "strong", value: "Pregătește informațiile despre mașină." }, { type: "text", value: " Notează marca, modelul, anul, kilometrajul, starea tehnică și problemele cunoscute. Pregătește fotografii clare și verifică dacă documentele sunt disponibile." }],
        [{ type: "strong", value: "Stabilește prețul." }, { type: "text", value: " Poți începe cu o evaluare orientativă pe Quick Exit. Estimarea nu este o evaluare autorizată. Tu alegi prețul final și decizi dacă accepți negocierea." }],
        [{ type: "strong", value: "Publică anunțul." }, { type: "text", value: " Ai nevoie de un cont pentru a publica din pagina " }, { type: "link", label: "Pune anunț", href: "https://www.quickexit.ro/ro/pune-anunt" }, { type: "text", value: ". Alegi pachetul de listare, după ce consulți " }, { type: "link", label: "tarifele", href: "https://www.quickexit.ro/ro/tarife" }, { type: "text", value: ", și completezi preferința pentru crypto." }],
        [{ type: "strong", value: "Stabilește condițiile înainte de întâlnire." }, { type: "text", value: " Când primești o ofertă, notează în scris moneda, rețeaua blockchain, cursul sau metoda prin care calculați suma și momentul în care se face transferul." }],
        [{ type: "strong", value: "Verifică primirea plății." }, { type: "text", value: " Deschide tu portofelul sau aplicația în care primești fondurile. Verifică moneda, suma și starea tranzacției. O captură de ecran trimisă de cumpărător nu este o dovadă suficientă." }],
        [{ type: "strong", value: "Predă mașina și documentele" }, { type: "text", value: " numai după ce ai confirmat plata și ați semnat documentele de vânzare." }],
      ] },
      { type: "h2", text: "Dacă vrei să vinzi mașina pe USDT" },
      { type: "p", parts: [{ type: "text", value: "Selectează USDT în anunț, singur sau alături de alte monede. Quick Exit nu alege rețeaua și nu cere adresa portofelului, așa că rețeaua o stabiliți voi doi. Trimite cumpărătorului adresa și numele rețelei pe un canal pe care îl controlezi și cere-i să le confirme. Dacă înainte de transfer cineva îți spune că adresa s-a schimbat, verificați din nou împreună." }] },
      { type: "p", parts: [{ type: "text", value: "Publicarea unui anunț nu garantează o vânzare rapidă. Rezultatul depinde de preț, de starea mașinii și de cerere. Poți citi mai multe despre " }, { type: "link", label: "vânzarea rapidă a unui activ", href: "https://www.quickexit.ro/ro/vinde-rapid" }, { type: "text", value: " și despre " }, { type: "link", label: "prețul de exit", href: "https://www.quickexit.ro/ro/ghid/exit-price" }, { type: "text", value: "." }] },
      { type: "h2", text: "Riscuri la care să fii atent" },
      { type: "ul", items: [
        [{ type: "strong", value: "Transferuri greșite." }, { type: "text", value: " Un transfer crypto trimis la o adresă greșită sau pe altă rețea este, de regulă, foarte greu sau imposibil de recuperat." }],
        [{ type: "strong", value: "Variația cursului." }, { type: "text", value: " Valoarea criptomonedelor poate scădea între momentul în care agreați prețul și cel al plății. Stabiliți dinainte cum calculați suma." }],
        [{ type: "strong", value: "Fraude." }, { type: "text", value: " Nu comunica nimănui fraza de recuperare sau cheile private ale portofelului. Pentru securitate și raportarea incidentelor poți consulta " }, { type: "link", label: "Directoratul Național de Securitate Cibernetică", href: "https://www.dns.ro/" }, { type: "text", value: "." }],
        [{ type: "strong", value: "Lipsa unei protecții prin platformă." }, { type: "text", value: " Quick Exit nu este dealer, nu cumpără mașina și nu păstrează fondurile în escrow." }],
      ] },
      { type: "p", parts: [{ type: "text", value: "Dacă vrei să compari variante pentru păstrarea fondurilor, consultă " }, { type: "link", label: "catalogul de portofele crypto", href: "https://www.quickexit.ro/ro/wallets" }, { type: "text", value: ". Quick Exit nu vinde aceste produse." }] },
      { type: "h2", text: "Partea legală și fiscală" },
      { type: "p", parts: [{ type: "text", value: "Acest material este informativ și nu reprezintă consultanță juridică sau fiscală. Înainte de vânzare, verifică pe site-ul " }, { type: "link", label: "ANAF", href: "https://www.anaf.ro/" }, { type: "text", value: " sau cu un consultant fiscal ce obligații ți se aplică. Pentru transferul proprietății asupra vehiculului, consultă " }, { type: "link", label: "serviciul oficial de transcriere al Ministerului Afacerilor Interne", href: "https://hub.mai.gov.ro/serviciu/view?id=75" }, { type: "text", value: " și, dacă este nevoie, un avocat. Păstrează contractul, documentele mașinii și identificatorul tranzacției crypto." }] },
    ],
      faqs: [
      { question: "Unde pot vinde o mașină cu plata în USDT?", answer: "Poți publica un anunț pe Quick Exit și selecta USDT dintre monedele acceptate. Cumpărătorii care folosesc filtrul „Acceptă crypto” văd anunțurile în care vânzătorul a declarat că acceptă criptomonede." },
      { question: "Quick Exit îmi cumpără mașina pe crypto?", answer: "Nu. Quick Exit nu este dealer și nu cumpără mașina. Platforma publică anunțul și facilitează contactul, iar plata se face direct între vânzător și cumpărător." },
      { question: "Pot accepta doar o parte din preț în crypto?", answer: "Da. În formularul de publicare poți alege varianta „Parțial”. Procentul sau suma exactă o stabiliți tu și cumpărătorul." },
      { question: "Pe ce rețea primesc USDT?", answer: "Rețeaua o stabiliți direct cu cumpărătorul. Quick Exit nu cere adresa portofelului și nu alege rețeaua." },
      { question: "Ce taxe plătesc dacă vând mașina pe crypto?", answer: "Depinde de situația ta și de modul în care se desfășoară tranzacția. Verifică informațiile ANAF sau întreabă un consultant fiscal; acest ghid este informativ și nu este consultanță fiscală." }
      ],
    },
    en:     {
      title: "How to sell a car for crypto or USDT in Romania | Quick Exit",
      description: "Steps to list a car on Quick Exit with full, partial or negotiable crypto payment, and what to check before handing over the vehicle.",
      h1: "How to sell a car for cryptocurrency in Romania",
      abstract: "On Quick Exit you can publish a listing for your car and state whether you accept cryptocurrency: in full, partially or as a negotiable option. You can choose from USDC, USDT, BTC, ETH, BNB, XRP and SOL. Buyer and seller pay each other directly; Quick Exit does not receive or transfer cryptocurrency.",
      breadcrumb: "Sell a car for crypto",
      blocks: [
      { type: "h2", text: "Short answer" },
      { type: "p", parts: [{ type: "text", value: "On Quick Exit you can publish a listing for your car and state whether you accept cryptocurrency: in full, partially or as a negotiable option. You can choose from USDC, USDT, BTC, ETH, BNB, XRP and SOL. Buyer and seller pay each other directly; Quick Exit does not receive or transfer cryptocurrency." }] },
      { type: "h2", text: "What you can specify in a car listing" },
      { type: "p", parts: [{ type: "text", value: "Quick Exit is a marketplace where sellers publish assets and receive offers. The seller declares their crypto payment preference in the publishing form. There are four options: no crypto, full payment in crypto, partial payment in crypto, or negotiable. For a partial payment, the platform does not set a fixed percentage." }] },
      { type: "p", parts: [{ type: "text", value: "If you accept crypto in any of these ways, select at least one currency. You can browse " }, { type: "link", label: "cars and motorcycles accepting crypto", href: "https://www.quickexit.ro/en/anunturi?category=auto&crypto=1" }, { type: "text", value: " or all listings in the " }, { type: "link", label: "Auto & Moto category", href: "https://www.quickexit.ro/en/categorii/auto" }, { type: "text", value: "." }] },
      { type: "h2", text: "Selling your car step by step" },
      { type: "ol", items: [
        [{ type: "strong", value: "Prepare the car details." }, { type: "text", value: " Write down the make, model, year, mileage, technical condition and any known issues. Prepare clear photos and check that the documents are available." }],
        [{ type: "strong", value: "Set your price." }, { type: "text", value: " You can start with an indicative valuation on Quick Exit. It is not a certified valuation. You choose the final price and decide whether to negotiate." }],
        [{ type: "strong", value: "Publish the listing." }, { type: "text", value: " You need an account to publish through the " }, { type: "link", label: "Post a listing page", href: "https://www.quickexit.ro/en/pune-anunt" }, { type: "text", value: ". Choose a listing package after checking the " }, { type: "link", label: "pricing page", href: "https://www.quickexit.ro/en/tarife" }, { type: "text", value: ", and fill in your crypto preference." }],
        [{ type: "strong", value: "Agree on the terms before meeting." }, { type: "text", value: " When you receive an offer, record in writing the currency, the blockchain network, the exchange rate or method used to calculate the amount, and when the transfer will take place." }],
        [{ type: "strong", value: "Verify that you received the payment." }, { type: "text", value: " Open the wallet or app receiving the funds yourself. Check the currency, the amount and the transaction status. A screenshot sent by the buyer is not sufficient proof." }],
        [{ type: "strong", value: "Hand over the car and documents" }, { type: "text", value: " only after you have confirmed payment and both parties have signed the sale documents." }],
      ] },
      { type: "h2", text: "If you want to sell your car for USDT" },
      { type: "p", parts: [{ type: "text", value: "Select USDT in your listing, alone or together with other currencies. Quick Exit does not choose the network and does not ask for a wallet address, so you and the buyer agree on the network yourselves. Send the buyer the address and network name through a channel you control and ask them to confirm both. If anyone says the address has changed before the transfer, check it again together." }] },
      { type: "p", parts: [{ type: "text", value: "Publishing a listing does not guarantee a quick sale. The outcome depends on the price, the condition of the car and demand. Read more about " }, { type: "link", label: "selling an asset quickly", href: "https://www.quickexit.ro/en/vinde-rapid" }, { type: "text", value: " and about the " }, { type: "link", label: "exit price", href: "https://www.quickexit.ro/en/ghid/exit-price" }, { type: "text", value: "." }] },
      { type: "h2", text: "Risks to watch for" },
      { type: "ul", items: [
        [{ type: "strong", value: "Incorrect transfers." }, { type: "text", value: " A crypto transfer sent to the wrong address or over the wrong network is usually very difficult or impossible to recover." }],
        [{ type: "strong", value: "Price changes." }, { type: "text", value: " The value of cryptocurrencies can fall between agreeing on the price and making the payment. Decide in advance how to calculate the amount." }],
        [{ type: "strong", value: "Fraud." }, { type: "text", value: " Never share your wallet recovery phrase or private keys. For security information and reporting incidents, see the " }, { type: "link", label: "Romanian National Cybersecurity Directorate", href: "https://www.dns.ro/" }, { type: "text", value: "." }],
        [{ type: "strong", value: "No payment protection by the platform." }, { type: "text", value: " Quick Exit is not a dealer, does not buy the car and does not hold funds in escrow." }],
      ] },
      { type: "p", parts: [{ type: "text", value: "To compare options for storing funds, see the " }, { type: "link", label: "crypto wallet catalogue", href: "https://www.quickexit.ro/en/wallets" }, { type: "text", value: ". Quick Exit does not sell these products." }] },
      { type: "h2", text: "Legal and tax information" },
      { type: "p", parts: [{ type: "text", value: "This material is for information only and is not legal or tax advice. Before selling, check the " }, { type: "link", label: "ANAF website", href: "https://www.anaf.ro/" }, { type: "text", value: " or ask a tax adviser which obligations apply to you. For transferring vehicle ownership, consult the " }, { type: "link", label: "Ministry of Internal Affairs' official registration service", href: "https://hub.mai.gov.ro/serviciu/view?id=75" }, { type: "text", value: " and, if needed, a lawyer. Keep the contract, the vehicle documents and the crypto transaction identifier." }] },
    ],
      faqs: [
      { question: "Where can I sell a car for USDT?", answer: "You can publish a listing on Quick Exit and select USDT among the accepted currencies. Buyers who use the crypto payment filter see listings whose sellers have declared that they accept cryptocurrency." },
      { question: "Does Quick Exit buy my car with crypto?", answer: "No. Quick Exit is not a dealer and does not buy the car. The platform publishes the listing and facilitates contact, while the buyer pays the seller directly." },
      { question: "Can I accept only part of the price in crypto?", answer: "Yes. In the publishing form you can choose the partial payment option. You and the buyer agree on the exact percentage or amount." },
      { question: "Which network do I use to receive USDT?", answer: "You agree on the network directly with the buyer. Quick Exit does not ask for a wallet address and does not choose the network." },
      { question: "What taxes do I pay if I sell a car for crypto?", answer: "It depends on your situation and on how the transaction is carried out. Check ANAF information or ask a tax adviser; this guide is for information only and is not tax advice." }
      ],
    },
  },
  "cumpara-apartament-cu-bitcoin-bucuresti": {
    ro:     {
      title: "Apartament cu Bitcoin în București: ce verifici | Quick Exit",
      description: "Cum cauți pe Quick Exit imobiliare cu plată în Bitcoin și ce verifici împreună cu vânzătorul și notarul înainte să cumperi un apartament în București.",
      h1: "Cum cauți un apartament cu Bitcoin în București",
      abstract: "Pe Quick Exit, fiecare vânzător declară dacă acceptă criptomonede, iar Bitcoin este una dintre monedele care pot fi selectate. Poți filtra anunțurile imobiliare după „Acceptă crypto”. Nu toate proprietățile acceptă Bitcoin, iar Quick Exit nu procesează plata; condițiile se stabilesc cu vânzătorul și se clarifică în prealabil cu notarul.",
      breadcrumb: "Apartament cu Bitcoin",
      blocks: [
      { type: "h2", text: "Răspuns pe scurt" },
      { type: "p", parts: [{ type: "text", value: "Pe Quick Exit, fiecare vânzător declară dacă acceptă criptomonede, iar Bitcoin este una dintre monedele care pot fi selectate. Poți filtra anunțurile imobiliare după „Acceptă crypto”. Nu toate proprietățile acceptă Bitcoin, iar Quick Exit nu procesează plata; condițiile se stabilesc cu vânzătorul și se clarifică în prealabil cu notarul." }] },
      { type: "h2", text: "Unde găsești proprietățile" },
      { type: "p", parts: [{ type: "text", value: "Deschide " }, { type: "link", label: "anunțurile imobiliare care acceptă crypto", href: "https://www.quickexit.ro/ro/anunturi?category=imobiliare&crypto=1" }, { type: "text", value: ". Pentru a căuta după localitate, folosește " }, { type: "link", label: "căutarea pentru București cu plată crypto", href: "https://www.quickexit.ro/ro/cauta?city=Bucure%C8%99ti&crypto=1" }, { type: "text", value: ", care afișează toate categoriile de active. Lista completă de proprietăți este în " }, { type: "link", label: "categoria Imobiliare", href: "https://www.quickexit.ro/ro/categorii/imobiliare" }, { type: "text", value: "." }] },
      { type: "p", parts: [{ type: "text", value: "Oferta se schimbă. Notă datată: la 30.12.2026 nu sunt oferte. Verifică paginile de mai sus pentru situația curentă." }] },
      { type: "h2", text: "Cum citești un anunț" },
      { type: "p", parts: [{ type: "text", value: "Vânzătorul poate indica plata în crypto " }, { type: "strong", value: "integral" }, { type: "text", value: ", " }, { type: "strong", value: "parțial" }, { type: "text", value: " sau " }, { type: "strong", value: "negociabil" }, { type: "text", value: ". La plata parțială, platforma nu stabilește un procent fix. Monedele disponibile în formular sunt USDC, USDT, BTC, ETH, BNB, XRP și SOL. Faptul că un anunț acceptă crypto nu înseamnă automat că acceptă Bitcoin: citește ce monede a ales vânzătorul și confirmă direct cu el." }] },
      { type: "p", parts: [{ type: "text", value: "Declarația din anunț este o preferință a vânzătorului. Quick Exit nu verifică disponibilitatea fondurilor cumpărătorilor, nu efectuează verificări cadastrale și nu acționează ca agent imobiliar sau notar." }] },
      { type: "h2", text: "Pași recomandați cumpărătorului" },
      { type: "ol", items: [
        [{ type: "strong", value: "Alege proprietatea și confirmă moneda." }, { type: "text", value: " Întreabă vânzătorul dacă acceptă Bitcoin, pentru ce parte din preț și dacă proprietatea este încă disponibilă." }],
        [{ type: "strong", value: "Discută din timp cu un notar." }, { type: "text", value: " Spune-i înainte de orice avans că vrei să plătești integral sau parțial în Bitcoin. Întreabă dacă și în ce condiții poate instrumenta tranzacția și ce documente solicită de la ambele părți." }],
        [{ type: "strong", value: "Verifică proprietatea." }, { type: "text", value: " Consultă informațiile despre " }, { type: "link", label: "extrasul de carte funciară de pe site-ul ANCPI", href: "https://www.ancpi.ro/ghiduri/extras-de-carte-funciara/" }, { type: "text", value: ". Cere unui avocat sau notarului să verifice identitatea vânzătorului, dreptul de proprietate și eventualele sarcini." }],
        [{ type: "strong", value: "Stabilește în scris calculul sumei." }, { type: "text", value: " Notează prețul, moneda de referință, momentul cursului folosit pentru Bitcoin și cine suportă comisioanele de transfer." }],
        [{ type: "strong", value: "Confirmă adresa și rețeaua." }, { type: "text", value: " Adresa de primire vine direct de la vânzător. Confirm-o cu el printr-un al doilea canal înainte de transfer, mai ales dacă primești un mesaj că adresa s-a schimbat." }],
        [{ type: "strong", value: "Păstrează documentele." }, { type: "text", value: " Arhivează contractele, dovada transferului și documentele despre proveniența fondurilor." }],
      ] },
      { type: "h2", text: "Dacă nu găsești ce cauți" },
      { type: "p", parts: [{ type: "text", value: "Poți " }, { type: "link", label: "publica o cerere de cumpărare", href: "https://www.quickexit.ro/ro/posteaza-cerere" }, { type: "text", value: ", în care spui ce cauți, localizarea preferată și bugetul. Publicarea unei cereri are o etapă de revizuire și plată și nu garantează primirea unei propuneri." }] },
      { type: "p", parts: [{ type: "text", value: "Dacă tu vinzi un imobil, citește pagina despre " }, { type: "link", label: "vânzarea rapidă a imobilelor", href: "https://www.quickexit.ro/ro/vanzare-rapida-imobiliare" }, { type: "text", value: " sau despre " }, { type: "link", label: "vânzarea rapidă a unui activ", href: "https://www.quickexit.ro/ro/vinde-rapid" }, { type: "text", value: ". În formularul de " }, { type: "link", label: "publicare a anunțului", href: "https://www.quickexit.ro/ro/pune-anunt" }, { type: "text", value: " poți selecta BTC și modul de plată acceptat." }] },
      { type: "h2", text: "Riscuri" },
      { type: "ul", items: [
        [{ type: "strong", value: "Avansuri trimise prea devreme." }, { type: "text", value: " Nu trimite Bitcoin sau alt avans înainte de verificarea proprietății și fără să fi clarificat condițiile de returnare dacă tranzacția nu se încheie." }],
        [{ type: "strong", value: "Volatilitate." }, { type: "text", value: " Prețul Bitcoin se poate schimba între rezervare și semnarea contractului." }],
        [{ type: "strong", value: "Adrese false." }, { type: "text", value: " Fraudele pot folosi mesaje care par să vină de la vânzător. Nu dezvălui fraza de recuperare a portofelului." }],
        [{ type: "strong", value: "Absența escrow." }, { type: "text", value: " Quick Exit nu primește, nu schimbă, nu păstrează și nu transferă criptomonede și nu ține fonduri în escrow." }],
      ] },
      { type: "p", parts: [{ type: "text", value: "Pentru păstrarea fondurilor poți consulta " }, { type: "link", label: "catalogul de portofele crypto", href: "https://www.quickexit.ro/ro/wallets" }, { type: "text", value: ". Quick Exit nu vinde aceste produse." }] },
      { type: "h2", text: "Ce întrebi vânzătorul la primul contact" },
      { type: "p", parts: [{ type: "text", value: "Întreabă cine este proprietarul, dacă locuința este liberă pentru predare, ce bunuri mobiliare rămân în apartament și dacă există un calendar dorit pentru semnarea contractului. Cere ca răspunsurile importante să fie reluate în scris. Dacă vânzătorul propune convertirea Bitcoin în lei sau euro înainte de semnare, stabiliți cine face conversia și cine suportă eventualele costuri; Quick Exit nu face această conversie." }] },
      { type: "h2", text: "Partea legală și fiscală" },
      { type: "p", parts: [{ type: "text", value: "Acest material este informativ și nu reprezintă consultanță juridică sau fiscală. Modul în care poate fi plătit un imobil și impozitele aplicabile depind de tranzacție. Înainte să semnezi sau să transferi fonduri, consultă un notar sau un avocat, iar pentru obligațiile fiscale verifică " }, { type: "link", label: "ANAF", href: "https://www.anaf.ro/" }, { type: "text", value: " ori întreabă un consultant fiscal." }] },
    ],
      faqs: [
      { question: "Pot plăti un apartament cu Bitcoin prin Quick Exit?", answer: "Nu, plata nu se face prin Quick Exit. Vânzătorul poate declara în anunț că acceptă BTC, integral, parțial sau negociabil, iar plata se face direct între cumpărător și vânzător." },
      { question: "Toate apartamentele din București de pe Quick Exit acceptă Bitcoin?", answer: "Nu. Fiecare vânzător decide dacă acceptă criptomonede și care sunt acestea. Verifică monedele din anunț și confirmă cu vânzătorul." },
      { question: "Pot plăti doar o parte din apartament cu Bitcoin?", answer: "Da, dacă vânzătorul a ales plata parțială sau acceptă această variantă la negociere. Partea plătită în crypto se stabilește între voi." },
      { question: "Quick Exit verifică actele imobilului?", answer: "Nu. Quick Exit nu efectuează verificări cadastrale. Pentru acte și cartea funciară apelează la un avocat sau la un notar." },
      { question: "Când ar trebui să vorbesc cu notarul?", answer: "Este prudent să vorbești cu un notar înainte de a trimite orice avans, ca să afli condițiile și documentele necesare pentru tranzacția ta." }
      ],
    },
    en:     {
      title: "Buying a Bucharest apartment with Bitcoin | Quick Exit",
      description: "How to find real estate accepting Bitcoin on Quick Exit and what to check with the seller and a notary before buying an apartment in Bucharest.",
      h1: "How to look for an apartment in Bucharest with Bitcoin",
      abstract: "On Quick Exit, each seller declares whether they accept cryptocurrency, and Bitcoin is one of the currencies they can select. You can filter real estate listings by crypto payment. Not every property accepts Bitcoin, and Quick Exit does not process payments; agree on the terms with the seller and clarify them beforehand with a notary.",
      breadcrumb: "Apartment with Bitcoin",
      blocks: [
      { type: "h2", text: "Short answer" },
      { type: "p", parts: [{ type: "text", value: "On Quick Exit, each seller declares whether they accept cryptocurrency, and Bitcoin is one of the currencies they can select. You can filter real estate listings by crypto payment. Not every property accepts Bitcoin, and Quick Exit does not process payments; agree on the terms with the seller and clarify them beforehand with a notary." }] },
      { type: "h2", text: "Where to find properties" },
      { type: "p", parts: [{ type: "text", value: "Open the " }, { type: "link", label: "real estate listings accepting crypto", href: "https://www.quickexit.ro/en/anunturi?category=imobiliare&crypto=1" }, { type: "text", value: ". To search by location, use the " }, { type: "link", label: "Bucharest search with crypto payment", href: "https://www.quickexit.ro/en/cauta?city=Bucure%C8%99ti&crypto=1" }, { type: "text", value: ", which shows all asset categories. The complete list of properties is in the " }, { type: "link", label: "Real Estate category", href: "https://www.quickexit.ro/en/categorii/imobiliare" }, { type: "text", value: "." }] },
      { type: "p", parts: [{ type: "text", value: "Listings change. Dated note: as of 30.12.2026 there are no offers. Check the pages above for the current situation." }] },
      { type: "h2", text: "How to read a listing" },
      { type: "p", parts: [{ type: "text", value: "The seller can indicate crypto payment " }, { type: "strong", value: "in full" }, { type: "text", value: ", " }, { type: "strong", value: "partially" }, { type: "text", value: " or as " }, { type: "strong", value: "negotiable" }, { type: "text", value: ". For partial payment, the platform does not set a fixed percentage. The currencies available in the form are USDC, USDT, BTC, ETH, BNB, XRP and SOL. A listing that accepts crypto does not automatically accept Bitcoin: check which currencies the seller chose and confirm directly with them." }] },
      { type: "p", parts: [{ type: "text", value: "The listing states the seller's preference. Quick Exit does not verify buyers' funds, does not carry out cadastral checks and does not act as a real estate agent or notary." }] },
      { type: "h2", text: "Recommended steps for buyers" },
      { type: "ol", items: [
        [{ type: "strong", value: "Choose the property and confirm the currency." }, { type: "text", value: " Ask the seller whether they accept Bitcoin, for what portion of the price, and whether the property is still available." }],
        [{ type: "strong", value: "Talk to a notary early." }, { type: "text", value: " Before paying any deposit, tell the notary that you want to pay in full or in part with Bitcoin. Ask whether and under what conditions they can handle the transaction and which documents they require from both parties." }],
        [{ type: "strong", value: "Check the property." }, { type: "text", value: " See the information about " }, { type: "link", label: "land registry extracts on the ANCPI website", href: "https://www.ancpi.ro/ghiduri/extras-de-carte-funciara/" }, { type: "text", value: ". Ask a lawyer or the notary to verify the seller's identity, ownership and any encumbrances." }],
        [{ type: "strong", value: "Set out the calculation in writing." }, { type: "text", value: " Record the price, the reference currency, the time of the exchange rate used for Bitcoin, and who pays the transfer fees." }],
        [{ type: "strong", value: "Confirm the address and network." }, { type: "text", value: " The receiving address should come directly from the seller. Confirm it with them through a second channel before transferring, especially if you receive a message saying the address has changed." }],
        [{ type: "strong", value: "Keep the documents." }, { type: "text", value: " Save the contracts, proof of transfer and documents showing the source of the funds." }],
      ] },
      { type: "h2", text: "If you cannot find what you are looking for" },
      { type: "p", parts: [{ type: "text", value: "You can " }, { type: "link", label: "publish a purchase request", href: "https://www.quickexit.ro/en/posteaza-cerere" }, { type: "text", value: " describing what you are looking for, your preferred location and your budget. Publishing a request includes a review and payment step and does not guarantee that you will receive a proposal." }] },
      { type: "p", parts: [{ type: "text", value: "If you are selling a property, read about " }, { type: "link", label: "selling real estate quickly", href: "https://www.quickexit.ro/en/vanzare-rapida-imobiliare" }, { type: "text", value: " or " }, { type: "link", label: "selling an asset quickly", href: "https://www.quickexit.ro/en/vinde-rapid" }, { type: "text", value: ". In the " }, { type: "link", label: "listing form", href: "https://www.quickexit.ro/en/pune-anunt" }, { type: "text", value: " you can select BTC and the accepted payment method." }] },
      { type: "h2", text: "Risks" },
      { type: "ul", items: [
        [{ type: "strong", value: "Deposits sent too early." }, { type: "text", value: " Do not send Bitcoin or any other deposit before checking the property and clarifying the refund conditions if the transaction does not go through." }],
        [{ type: "strong", value: "Volatility." }, { type: "text", value: " The price of Bitcoin can change between the reservation and signing the contract." }],
        [{ type: "strong", value: "Fake addresses." }, { type: "text", value: " Fraudsters may use messages that appear to come from the seller. Never disclose your wallet recovery phrase." }],
        [{ type: "strong", value: "No escrow." }, { type: "text", value: " Quick Exit does not receive, exchange, hold or transfer cryptocurrency and does not hold funds in escrow." }],
      ] },
      { type: "p", parts: [{ type: "text", value: "For storing funds, see the " }, { type: "link", label: "crypto wallet catalogue", href: "https://www.quickexit.ro/en/wallets" }, { type: "text", value: ". Quick Exit does not sell these products." }] },
      { type: "h2", text: "Legal and tax information" },
      { type: "p", parts: [{ type: "text", value: "This material is for information only and is not legal or tax advice. How a property can be paid for and which taxes apply depend on the transaction. Before signing or transferring funds, consult a notary or a lawyer. For tax obligations, check " }, { type: "link", label: "ANAF", href: "https://www.anaf.ro/" }, { type: "text", value: " or ask a tax adviser." }] },
    ],
      faqs: [
      { question: "Can I pay for an apartment with Bitcoin through Quick Exit?", answer: "No, payment is not made through Quick Exit. The seller can declare in the listing that they accept BTC in full, partially or as a negotiable option, and the buyer pays the seller directly." },
      { question: "Do all Bucharest apartments on Quick Exit accept Bitcoin?", answer: "No. Each seller decides whether to accept cryptocurrency and which currencies. Check the currencies in the listing and confirm with the seller." },
      { question: "Can I pay for only part of an apartment with Bitcoin?", answer: "Yes, if the seller chose partial payment or accepts it during negotiation. You and the seller agree on the portion paid in crypto." },
      { question: "Does Quick Exit check property documents?", answer: "No. Quick Exit does not carry out cadastral checks. For documents and the land registry, contact a lawyer or a notary." },
      { question: "When should I talk to a notary?", answer: "It is prudent to talk to a notary before sending any deposit, to find out the conditions and documents required for your transaction." }
      ],
    },
  },
  "anunturi-cu-plata-crypto": {
    ro:     {
      title: "Anunțuri cu plată crypto în România | Quick Exit",
      description: "Quick Exit permite vânzătorilor să declare plata în crypto pentru mașini, imobiliare și alte active. Vezi cum filtrezi anunțurile și cum funcționează.",
      h1: "Anunțuri cu plată în crypto pe Quick Exit",
      abstract: "Quick Exit este un marketplace din România unde vânzătorii pot declara în anunț că acceptă criptomonede, pentru mașini, imobiliare, bunuri de lux și alte active. Cumpărătorii găsesc aceste anunțuri cu filtrul „Acceptă crypto”. Plata se face direct între părți: Quick Exit nu primește, nu schimbă și nu păstrează criptomonede.",
      breadcrumb: "Anunțuri cu plată crypto",
      blocks: [
      { type: "h2", text: "Răspuns pe scurt" },
      { type: "p", parts: [{ type: "text", value: "Quick Exit este un marketplace din România unde vânzătorii pot declara în anunț că acceptă criptomonede, pentru mașini, imobiliare, bunuri de lux și alte active. Cumpărătorii găsesc aceste anunțuri cu filtrul „Acceptă crypto”. Plata se face direct între părți: Quick Exit nu primește, nu schimbă și nu păstrează criptomonede." }] },
      { type: "h2", text: "Ce este Quick Exit" },
      { type: "p", parts: [{ type: "text", value: "Quick Exit conectează vânzători care vor să vândă rapid active cu cumpărători și investitori interesați. Platforma este operată de QuickExit, LLC, o societate LLC din Delaware, Statele Unite. Poți naviga prin anunțuri fără cont; pentru publicarea unui anunț și trimiterea ofertelor ai nevoie de cont." }] },
      { type: "h2", text: "Ce înseamnă filtrul „Acceptă crypto”" },
      { type: "p", parts: [{ type: "text", value: "Accesează " }, { type: "link", label: "toate anunțurile care acceptă crypto", href: "https://www.quickexit.ro/ro/anunturi?crypto=1" }, { type: "text", value: ". Filtrul poate fi combinat cu o categorie:" }] },
      { type: "ul", items: [
        [{ type: "link", label: "Auto & Moto", href: "https://www.quickexit.ro/ro/anunturi?category=auto&crypto=1" }],
        [{ type: "link", label: "Imobiliare", href: "https://www.quickexit.ro/ro/anunturi?category=imobiliare&crypto=1" }],
        [{ type: "link", label: "Lux & Ceasuri", href: "https://www.quickexit.ro/ro/anunturi?category=lux&crypto=1" }],
        [{ type: "link", label: "Gadgets", href: "https://www.quickexit.ro/ro/anunturi?category=gadgets&crypto=1" }],
        [{ type: "link", label: "Foto & Audio", href: "https://www.quickexit.ro/ro/anunturi?category=foto&crypto=1" }],
        [{ type: "link", label: "Afaceri de vânzare", href: "https://www.quickexit.ro/ro/anunturi?category=business&crypto=1" }],
      ] },
      { type: "p", parts: [{ type: "text", value: "Dacă o categorie nu are momentan anunțuri cu plată crypto, pagina va afișa o listă goală. Poți reveni la toate anunțurile sau poți căuta după cuvinte și localitate în " }, { type: "link", label: "căutarea cu plată crypto", href: "https://www.quickexit.ro/ro/cauta?crypto=1" }, { type: "text", value: "." }] },
      { type: "h2", text: "Ce poate accepta un vânzător" },
      { type: "p", parts: [{ type: "text", value: "Un vânzător alege una dintre variantele: fără crypto, plată integrală în crypto, plată parțială sau plată negociabilă. Plata parțială înseamnă o parte din preț, fără un procent fix stabilit de platformă. Monedele din care poate alege sunt USDC, USDT, BTC, ETH, BNB, XRP și SOL." }] },
      { type: "p", parts: [{ type: "text", value: "Aceasta este o preferință declarată de vânzător. Quick Exit nu cere adresa portofelului și nu alege rețeaua blockchain. Disponibilitatea fondurilor cumpărătorilor nu este verificată de platformă." }] },
      { type: "h2", text: "Dacă vrei să cumperi" },
      { type: "ol", items: [
        [{ type: "text", value: "Filtrează anunțurile și deschide-le pe cele care te interesează." }],
        [{ type: "text", value: "Confirmă cu vânzătorul că activul este disponibil și ce monedă acceptă." }],
        [{ type: "text", value: "Verifică activul și documentele înainte de orice plată sau avans." }],
        [{ type: "text", value: "Trimite o ofertă și stabiliți în scris prețul, moneda, rețeaua și cursul." }],
        [{ type: "text", value: "Confirmă adresa de primire direct cu vânzătorul înainte de transfer." }],
      ] },
      { type: "p", parts: [{ type: "text", value: "Cumpărătorii pot și să " }, { type: "link", label: "publice o cerere de cumpărare", href: "https://www.quickexit.ro/ro/posteaza-cerere" }, { type: "text", value: ", cu activul căutat și bugetul maxim." }] },
      { type: "h2", text: "Dacă vrei să vinzi" },
      { type: "p", parts: [{ type: "text", value: "Poți începe cu o evaluare orientativă, apoi alegi pachetul de listare și publici anunțul din " }, { type: "link", label: "Pune anunț", href: "https://www.quickexit.ro/ro/pune-anunt" }, { type: "text", value: ". Taxa de publicare activează expunerea conform pachetului ales, dar nu garantează vânzarea. Consultă " }, { type: "link", label: "tarifele", href: "https://www.quickexit.ro/ro/tarife" }, { type: "text", value: ", explicațiile despre " }, { type: "link", label: "cum funcționează Quick Exit", href: "https://www.quickexit.ro/ro/cum-functioneaza" }, { type: "text", value: " și pagina " }, { type: "link", label: "Vinde rapid", href: "https://www.quickexit.ro/ro/vinde-rapid" }, { type: "text", value: "." }] },
      { type: "p", parts: [{ type: "text", value: "Ghiduri separate explică " }, { type: "link", label: "vânzarea unei mașini pe crypto sau USDT", href: "https://www.quickexit.ro/ro/ghid/vinde-masina-pe-crypto" }, { type: "text", value: ", " }, { type: "link", label: "cumpărarea unei mașini cu crypto", href: "https://www.quickexit.ro/ro/ghid/cumpara-masina-cu-crypto" }, { type: "text", value: " și " }, { type: "link", label: "căutarea unui apartament cu Bitcoin în București", href: "https://www.quickexit.ro/ro/ghid/cumpara-apartament-cu-bitcoin-bucuresti" }, { type: "text", value: "." }] },
      { type: "h2", text: "Riscuri și limite" },
      { type: "p", parts: [{ type: "text", value: "Plățile în crypto trimise către o adresă greșită sunt, de regulă, foarte greu de recuperat. Confirmă fiecare detaliu și păstrează identificatorul tranzacției. Vânzătorul ar trebui să verifice fondurile în propriul portofel înainte de a preda bunul, fără să se bazeze pe capturi de ecran. Nimeni nu are nevoie de fraza ta de recuperare pentru a-ți trimite sau a primi o plată." }] },
      { type: "p", parts: [{ type: "text", value: "Quick Exit nu garantează vânzarea și nu este broker, instituție financiară sau escrow. Citește și " }, { type: "link", label: "termenii și condițiile", href: "https://www.quickexit.ro/ro/termeni" }, { type: "text", value: ". Pentru opțiuni de păstrare a criptomonedelor, vezi " }, { type: "link", label: "catalogul de portofele crypto", href: "https://www.quickexit.ro/ro/wallets" }, { type: "text", value: "." }] },
      { type: "h2", text: "Ce înseamnă un anunț fără mențiunea crypto" },
      { type: "p", parts: [{ type: "text", value: "Lipsa unui anunț din filtrul „Acceptă crypto” înseamnă doar că vânzătorul nu a declarat plata în criptomonede. Poți întreba vânzătorul dacă este dispus să negocieze, dar nu presupune că va accepta. La fel, prezența unei monede în lista permisă de platformă nu înseamnă că fiecare vânzător o acceptă. În ambele situații, stabilește condițiile de plată în scris înainte de a trimite sau primi fonduri." }] },
      { type: "h2", text: "Partea legală și fiscală" },
      { type: "p", parts: [{ type: "text", value: "Acest material este informativ și nu reprezintă consultanță juridică sau fiscală. O tranzacție în care se plătesc bunuri cu criptomonede poate avea implicații fiscale și documentare diferite în funcție de bun și de părți. Verifică " }, { type: "link", label: "ANAF", href: "https://www.anaf.ro/" }, { type: "text", value: " sau consultă un consultant fiscal; pentru contract, consultă un avocat ori un notar." }] },
    ],
      faqs: [
      { question: "Unde găsesc anunțuri cu plată crypto pe Quick Exit?", answer: "Pe pagina cu toate anunțurile, activează filtrul „Acceptă crypto”. Îl poți combina cu o categorie, de exemplu Auto & Moto sau Imobiliare." },
      { question: "Ce criptomonede poate accepta un vânzător?", answer: "Vânzătorul poate alege USDC, USDT, BTC, ETH, BNB, XRP sau SOL. Fiecare anunț depinde de alegerea vânzătorului." },
      { question: "Quick Exit procesează plățile în crypto?", answer: "Nu. Quick Exit nu primește, nu schimbă, nu păstrează și nu transferă criptomonede. Plata se face direct între cumpărător și vânzător." },
      { question: "Pot vedea anunțurile fără să am cont?", answer: "Da. Poți naviga fără cont. Pentru publicarea unui anunț, trimiterea unei oferte și Camera de Negociere ai nevoie de cont." },
      { question: "Există un filtru separat pentru fiecare criptomonedă?", answer: "Filtrul „Acceptă crypto” afișează toate anunțurile în care vânzătorul a declarat plata în crypto. Pentru o anumită monedă, verifică fiecare anunț și confirmă cu vânzătorul." }
      ],
    },
    en:     {
      title: "Romania listings that accept crypto payment | Quick Exit",
      description: "Quick Exit lets sellers declare crypto payment for cars, real estate and other assets. See how to filter listings and how the platform works.",
      h1: "Listings accepting crypto payment on Quick Exit",
      abstract: "Quick Exit is a Romanian marketplace where sellers can declare in their listings that they accept cryptocurrency for cars, real estate, luxury goods and other assets. Buyers find these listings with the crypto payment filter. Buyer and seller pay each other directly: Quick Exit does not receive, exchange or hold cryptocurrency.",
      breadcrumb: "Listings accepting crypto",
      blocks: [
      { type: "h2", text: "Short answer" },
      { type: "p", parts: [{ type: "text", value: "Quick Exit is a Romanian marketplace where sellers can declare in their listings that they accept cryptocurrency for cars, real estate, luxury goods and other assets. Buyers find these listings with the crypto payment filter. Buyer and seller pay each other directly: Quick Exit does not receive, exchange or hold cryptocurrency." }] },
      { type: "h2", text: "What Quick Exit is" },
      { type: "p", parts: [{ type: "text", value: "Quick Exit connects sellers who want to sell assets quickly with interested buyers and investors. The platform is operated by QuickExit, LLC, a limited liability company in Delaware, United States. You can browse listings without an account; you need an account to publish a listing and send offers." }] },
      { type: "h2", text: "What the crypto payment filter does" },
      { type: "p", parts: [{ type: "text", value: "Open " }, { type: "link", label: "all listings accepting crypto", href: "https://www.quickexit.ro/en/anunturi?crypto=1" }, { type: "text", value: ". The filter can be combined with a category:" }] },
      { type: "ul", items: [
        [{ type: "link", label: "Auto & Moto", href: "https://www.quickexit.ro/en/anunturi?category=auto&crypto=1" }],
        [{ type: "link", label: "Real Estate", href: "https://www.quickexit.ro/en/anunturi?category=imobiliare&crypto=1" }],
        [{ type: "link", label: "Luxury & Watches", href: "https://www.quickexit.ro/en/anunturi?category=lux&crypto=1" }],
        [{ type: "link", label: "Gadgets", href: "https://www.quickexit.ro/en/anunturi?category=gadgets&crypto=1" }],
        [{ type: "link", label: "Photo & Audio", href: "https://www.quickexit.ro/en/anunturi?category=foto&crypto=1" }],
        [{ type: "link", label: "Businesses for Sale", href: "https://www.quickexit.ro/en/anunturi?category=business&crypto=1" }],
      ] },
      { type: "p", parts: [{ type: "text", value: "If a category currently has no listings accepting crypto, the page will show an empty list. You can go back to all listings or search by keyword and location using the " }, { type: "link", label: "crypto payment search", href: "https://www.quickexit.ro/en/cauta?crypto=1" }, { type: "text", value: "." }] },
      { type: "h2", text: "What a seller can accept" },
      { type: "p", parts: [{ type: "text", value: "A seller chooses one of these options: no crypto, full payment in crypto, partial payment or negotiable payment. Partial payment means part of the price, without a fixed percentage set by the platform. The available currencies are USDC, USDT, BTC, ETH, BNB, XRP and SOL." }] },
      { type: "p", parts: [{ type: "text", value: "This is a preference declared by the seller. Quick Exit does not ask for a wallet address and does not choose the blockchain network. The platform does not verify the availability of buyers' funds." }] },
      { type: "h2", text: "If you want to buy" },
      { type: "ol", items: [
        [{ type: "text", value: "Filter the listings and open the ones that interest you." }],
        [{ type: "text", value: "Confirm with the seller that the asset is available and which currency they accept." }],
        [{ type: "text", value: "Check the asset and its documents before making any payment or deposit." }],
        [{ type: "text", value: "Send an offer and agree in writing on the price, currency, network and exchange rate." }],
        [{ type: "text", value: "Confirm the receiving address directly with the seller before transferring." }],
      ] },
      { type: "p", parts: [{ type: "text", value: "Buyers can also " }, { type: "link", label: "publish a purchase request", href: "https://www.quickexit.ro/en/posteaza-cerere" }, { type: "text", value: " describing the asset they want and their maximum budget." }] },
      { type: "h2", text: "If you want to sell" },
      { type: "p", parts: [{ type: "text", value: "You can start with an indicative valuation, then choose a listing package and publish through " }, { type: "link", label: "Post a listing", href: "https://www.quickexit.ro/en/pune-anunt" }, { type: "text", value: ". The publishing fee activates exposure according to the chosen package but does not guarantee a sale. See " }, { type: "link", label: "pricing", href: "https://www.quickexit.ro/en/tarife" }, { type: "text", value: ", the explanation of " }, { type: "link", label: "how Quick Exit works", href: "https://www.quickexit.ro/en/cum-functioneaza" }, { type: "text", value: " and the " }, { type: "link", label: "Sell quickly page", href: "https://www.quickexit.ro/en/vinde-rapid" }, { type: "text", value: "." }] },
      { type: "p", parts: [{ type: "text", value: "Separate guides explain " }, { type: "link", label: "selling a car for crypto or USDT", href: "https://www.quickexit.ro/en/ghid/vinde-masina-pe-crypto" }, { type: "text", value: ", " }, { type: "link", label: "buying a car with crypto", href: "https://www.quickexit.ro/en/ghid/cumpara-masina-cu-crypto" }, { type: "text", value: " and " }, { type: "link", label: "looking for an apartment in Bucharest with Bitcoin", href: "https://www.quickexit.ro/en/ghid/cumpara-apartament-cu-bitcoin-bucuresti" }, { type: "text", value: "." }] },
      { type: "h2", text: "Risks and limitations" },
      { type: "p", parts: [{ type: "text", value: "Crypto payments sent to the wrong address are usually very difficult to recover. Confirm every detail and keep the transaction identifier. The seller should check the funds in their own wallet before handing over the asset, without relying on screenshots. Nobody needs your recovery phrase to send you or receive a payment." }] },
      { type: "p", parts: [{ type: "text", value: "Quick Exit does not guarantee a sale and is not a broker, financial institution or escrow service. See also the " }, { type: "link", label: "terms and conditions", href: "https://www.quickexit.ro/en/termeni" }, { type: "text", value: ". For options to store cryptocurrency, see the " }, { type: "link", label: "crypto wallet catalogue", href: "https://www.quickexit.ro/en/wallets" }, { type: "text", value: "." }] },
      { type: "h2", text: "What a listing without crypto means" },
      { type: "p", parts: [{ type: "text", value: "If a listing does not appear under the crypto payment filter, it only means that the seller has not declared crypto payment. You can ask the seller whether they are willing to negotiate, but do not assume they will agree. Likewise, a currency being allowed by the platform does not mean that every seller accepts it." }] },
      { type: "h2", text: "Legal and tax information" },
      { type: "p", parts: [{ type: "text", value: "This material is for information only and is not legal or tax advice. A transaction in which goods are paid for with cryptocurrency can have different tax and documentation implications depending on the asset and the parties. Check " }, { type: "link", label: "ANAF", href: "https://www.anaf.ro/" }, { type: "text", value: " or consult a tax adviser; for the contract, consult a lawyer or a notary." }] },
    ],
      faqs: [
      { question: "Where can I find listings accepting crypto on Quick Exit?", answer: "On the all-listings page, enable the crypto payment filter. You can combine it with a category, such as Auto & Moto or Real Estate." },
      { question: "Which cryptocurrencies can a seller accept?", answer: "The seller can choose USDC, USDT, BTC, ETH, BNB, XRP or SOL. Each listing depends on the seller's choice." },
      { question: "Does Quick Exit process crypto payments?", answer: "No. Quick Exit does not receive, exchange, hold or transfer cryptocurrency. The buyer pays the seller directly." },
      { question: "Can I see listings without an account?", answer: "Yes. You can browse without an account. You need an account to publish a listing, send an offer and use the negotiation room." },
      { question: "Is there a separate filter for each cryptocurrency?", answer: "The crypto payment filter shows all listings in which the seller declared crypto payment. For a specific currency, check each listing and confirm with the seller." }
      ],
    },
  },
  "cumpara-masina-cu-crypto": {
    ro:     {
      title: "Mașini de vânzare pe crypto în România | Quick Exit",
      description: "Cum găsești pe Quick Exit mașini și motociclete ai căror vânzători acceptă crypto și ce verifici la ofertă, documente și transfer înainte de cumpărare.",
      h1: "Cum cumperi o mașină cu crypto prin Quick Exit",
      abstract: "Quick Exit este un marketplace unde poți găsi mașini și motociclete pentru care vânzătorii au declarat că acceptă criptomonede. Aplici filtrul „Acceptă crypto” pe categoria Auto & Moto, verifici monedele din fiecare anunț și trimiți o ofertă. Plata și predarea le stabilești direct cu vânzătorul.",
      breadcrumb: "Cumpără o mașină cu crypto",
      blocks: [
      { type: "h2", text: "Răspuns pe scurt" },
      { type: "p", parts: [{ type: "text", value: "Quick Exit este un marketplace unde poți găsi mașini și motociclete pentru care vânzătorii au declarat că acceptă criptomonede. Aplici filtrul „Acceptă crypto” pe categoria Auto & Moto, verifici monedele din fiecare anunț și trimiți o ofertă. Plata și predarea le stabilești direct cu vânzătorul." }] },
      { type: "h2", text: "Cum găsești mașinile" },
      { type: "p", parts: [{ type: "text", value: "Intră la " }, { type: "link", label: "Auto & Moto — Acceptă crypto", href: "https://www.quickexit.ro/ro/anunturi?category=auto&crypto=1" }, { type: "text", value: ". Pentru a restrânge căutarea la un oraș, poți folosi căutarea după localitate, de exemplu " }, { type: "link", label: "anunțurile cu plată crypto din București", href: "https://www.quickexit.ro/ro/cauta?city=Bucure%C8%99ti&crypto=1" }, { type: "text", value: ", care include toate categoriile. Dacă vrei să compari și cu alte oferte, deschide " }, { type: "link", label: "categoria Auto & Moto", href: "https://www.quickexit.ro/ro/categorii/auto" }, { type: "text", value: "." }] },
      { type: "p", parts: [{ type: "text", value: "Quick Exit nu este dealer auto: publică anunțurile vânzătorilor și facilitează ofertele și contactul dintre părți." }] },
      { type: "h2", text: "Cum compari ofertele" },
      { type: "p", parts: [{ type: "text", value: "Multe anunțuri de pe Quick Exit sunt construite în jurul prețului de exit, adică prețul la care vânzătorul este dispus să listeze activul pentru o vânzare mai rapidă. Un astfel de preț nu garantează că mașina este într-o stare bună și nu garantează un avantaj pentru cumpărător. Compară anul, kilometrajul, istoricul de service și starea tehnică, apoi citește explicația despre " }, { type: "link", label: "prețul de exit", href: "https://www.quickexit.ro/ro/ghid/exit-price" }, { type: "text", value: "." }] },
      { type: "p", parts: [{ type: "text", value: "Verifică separat condițiile de plată:" }] },
      { type: "ul", items: [
        [{ type: "strong", value: "Integral:" }, { type: "text", value: " vânzătorul acceptă crypto pentru întregul preț." }],
        [{ type: "strong", value: "Parțial:" }, { type: "text", value: " vânzătorul acceptă doar o parte din preț în crypto." }],
        [{ type: "strong", value: "Negociabil:" }, { type: "text", value: " plata în crypto se discută cu vânzătorul." }],
      ] },
      { type: "p", parts: [{ type: "text", value: "Monedele pe care le poate selecta vânzătorul sunt USDC, USDT, BTC, ETH, BNB, XRP și SOL. Dacă un vânzător acceptă doar USDC, nu presupune că va primi și USDT sau BTC." }] },
      { type: "h2", text: "Pașii pentru cumpărare" },
      { type: "ol", items: [
        [{ type: "strong", value: "Cere confirmarea disponibilității." }, { type: "text", value: " Întreabă vânzătorul dacă mașina este încă de vânzare și dacă menține moneda menționată în anunț." }],
        [{ type: "strong", value: "Inspectează mașina." }, { type: "text", value: " Vezi mașina și, dacă ai îndoieli, cere o verificare tehnică independentă. Pentru informații despre identificarea vehiculelor poți consulta " }, { type: "link", label: "Registrul Auto Român", href: "https://www.rarom.ro/" }, { type: "text", value: "." }],
        [{ type: "strong", value: "Verifică vânzătorul și actele." }, { type: "text", value: " Compară datele din documente cu mașina și cu identitatea persoanei care vinde." }],
        [{ type: "strong", value: "Trimite oferta." }, { type: "text", value: " Ai nevoie de un cont Quick Exit pentru a trimite o ofertă. Spune clar ce sumă propui și în ce monedă vrei să plătești." }],
        [{ type: "strong", value: "Stabiliți transferul în scris." }, { type: "text", value: " Notați moneda, rețeaua blockchain, cursul sau metoda de calcul și momentul transferului." }],
        [{ type: "strong", value: "Plătește numai după confirmarea adresei." }, { type: "text", value: " Verifică adresa completă. Păstrează identificatorul tranzacției și contractul semnat." }],
      ] },
      { type: "h2", text: "Dacă nu găsești mașina potrivită" },
      { type: "p", parts: [{ type: "text", value: "Poți " }, { type: "link", label: "publica o cerere de cumpărare", href: "https://www.quickexit.ro/ro/posteaza-cerere" }, { type: "text", value: " și indica modelele acceptate, intervalul de ani, kilometrajul, localizarea și bugetul. Dacă vinzi la rândul tău o mașină, citește ghidul despre " }, { type: "link", label: "vânzarea unei mașini pe crypto sau USDT", href: "https://www.quickexit.ro/ro/ghid/vinde-masina-pe-crypto" }, { type: "text", value: " și pagina " }, { type: "link", label: "Vinde rapid", href: "https://www.quickexit.ro/ro/vinde-rapid" }, { type: "text", value: ". Pentru celelalte categorii, vezi ghidul general despre " }, { type: "link", label: "anunțurile cu plată crypto", href: "https://www.quickexit.ro/ro/ghid/anunturi-cu-plata-crypto" }, { type: "text", value: "." }] },
      { type: "h2", text: "Riscuri pentru cumpărător" },
      { type: "p", parts: [{ type: "text", value: "Nu plăti un avans unei persoane care refuză să arate mașina sau documentele. Fii atent la cereri de plată către o altă persoană decât vânzătorul și la schimbări de adresă în ultimul moment. Un transfer trimis pe o rețea greșită poate duce la pierderea fondurilor. Ține cont și de comisioanele pe care le poate percepe portofelul sau serviciul din care trimiți criptomonedele." }] },
      { type: "p", parts: [{ type: "text", value: "Quick Exit nu verifică disponibilitatea fondurilor, nu procesează plata dintre părți și nu ține bani în escrow. Dacă iei în calcul un portofel hardware, consultă " }, { type: "link", label: "catalogul de portofele crypto", href: "https://www.quickexit.ro/ro/wallets" }, { type: "text", value: "." }] },
      { type: "h2", text: "Ce păstrezi după cumpărare" },
      { type: "p", parts: [{ type: "text", value: "Păstrează împreună contractul, procesul-verbal de predare-primire, dacă ați întocmit unul, documentele vehiculului și mesajele în care ați stabilit prețul și moneda. Notează valoarea tranzacției și data. Aceste informații te pot ajuta dacă apar neclarități la înmatriculare sau dacă îți cere documentele un consultant fiscal." }] },
      { type: "h2", text: "Partea legală și fiscală" },
      { type: "p", parts: [{ type: "text", value: "Acest material este informativ și nu reprezintă consultanță juridică sau fiscală. Înainte de a plăti, verifică informațiile oficiale despre " }, { type: "link", label: "transcrierea dreptului de proprietate asupra unui vehicul", href: "https://hub.mai.gov.ro/serviciu/view?id=75" }, { type: "text", value: ". Pentru posibilele obligații fiscale legate de folosirea criptomonedelor, consultă " }, { type: "link", label: "ANAF", href: "https://www.anaf.ro/" }, { type: "text", value: " sau un consultant fiscal. Pentru contract, poți cere opinia unui avocat." }] },
    ],
      faqs: [
      { question: "Unde găsesc mașini de vânzare cu plată în crypto?", answer: "Pe Quick Exit, deschide lista de anunțuri, alege categoria Auto & Moto și activează filtrul „Acceptă crypto”." },
      { question: "Pot plăti orice mașină de pe Quick Exit cu USDT?", answer: "Nu. Doar vânzătorul decide ce monede acceptă. Verifică anunțul și confirmă direct cu el înainte de orice transfer." },
      { question: "Quick Exit îmi protejează plata până primesc mașina?", answer: "Nu. Quick Exit nu este escrow și nu procesează plata dintre cumpărător și vânzător." },
      { question: "Pot trimite o ofertă fără cont?", answer: "Nu. Poți naviga prin anunțuri fără cont, dar pentru trimiterea unei oferte ai nevoie de cont." },
      { question: "Cine stabilește rețeaua pentru transfer?", answer: "Cumpărătorul și vânzătorul. Quick Exit nu cere adresa portofelului și nu alege rețeaua." }
      ],
    },
    en:     {
      title: "Cars for sale for crypto in Romania | Quick Exit",
      description: "How to find cars and motorcycles on Quick Exit whose sellers accept crypto, and what to check about the offer, documents and transfer before buying.",
      h1: "How to buy a car with crypto through Quick Exit",
      abstract: "Quick Exit is a marketplace where you can find cars and motorcycles whose sellers have declared that they accept cryptocurrency. Apply the crypto payment filter to the Auto & Moto category, check the currencies in each listing and send an offer. Payment and handover are agreed directly with the seller.",
      breadcrumb: "Buy a car with crypto",
      blocks: [
      { type: "h2", text: "Short answer" },
      { type: "p", parts: [{ type: "text", value: "Quick Exit is a marketplace where you can find cars and motorcycles whose sellers have declared that they accept cryptocurrency. Apply the crypto payment filter to the Auto & Moto category, check the currencies in each listing and send an offer. Payment and handover are agreed directly with the seller." }] },
      { type: "h2", text: "How to find cars" },
      { type: "p", parts: [{ type: "text", value: "Open " }, { type: "link", label: "Auto & Moto listings accepting crypto", href: "https://www.quickexit.ro/en/anunturi?category=auto&crypto=1" }, { type: "text", value: ". To narrow your search to a city, you can search by location, for example " }, { type: "link", label: "crypto payment listings in Bucharest", href: "https://www.quickexit.ro/en/cauta?city=Bucure%C8%99ti&crypto=1" }, { type: "text", value: ", which includes all categories. To compare with other offers, open the " }, { type: "link", label: "Auto & Moto category", href: "https://www.quickexit.ro/en/categorii/auto" }, { type: "text", value: "." }] },
      { type: "p", parts: [{ type: "text", value: "Quick Exit is not a car dealer. It publishes sellers' listings and facilitates offers and contact between the parties." }] },
      { type: "h2", text: "How to compare offers" },
      { type: "p", parts: [{ type: "text", value: "Many Quick Exit listings are built around an exit price: the price at which the seller is willing to list the asset for a faster sale. Such a price does not guarantee that the car is in good condition or that the buyer is getting an advantage. Compare the year, mileage, service history and technical condition, then read the explanation of the " }, { type: "link", label: "exit price", href: "https://www.quickexit.ro/en/ghid/exit-price" }, { type: "text", value: "." }] },
      { type: "p", parts: [{ type: "text", value: "Check the payment terms separately:" }] },
      { type: "ul", items: [
        [{ type: "strong", value: "Full:" }, { type: "text", value: " the seller accepts crypto for the entire price." }],
        [{ type: "strong", value: "Partial:" }, { type: "text", value: " the seller accepts crypto for only part of the price." }],
        [{ type: "strong", value: "Negotiable:" }, { type: "text", value: " crypto payment is discussed with the seller." }],
      ] },
      { type: "p", parts: [{ type: "text", value: "The currencies a seller can select are USDC, USDT, BTC, ETH, BNB, XRP and SOL. If a seller accepts only USDC, do not assume they will also accept USDT or BTC." }] },
      { type: "h2", text: "Steps to buy" },
      { type: "ol", items: [
        [{ type: "strong", value: "Confirm availability." }, { type: "text", value: " Ask the seller whether the car is still for sale and whether they still accept the currency stated in the listing." }],
        [{ type: "strong", value: "Inspect the car." }, { type: "text", value: " See the car and, if you have doubts, request an independent technical inspection. For information about vehicle identification, see the " }, { type: "link", label: "Romanian Automotive Register", href: "https://www.rarom.ro/" }, { type: "text", value: "." }],
        [{ type: "strong", value: "Check the seller and the documents." }, { type: "text", value: " Compare the details in the documents with the car and with the identity of the person selling it." }],
        [{ type: "strong", value: "Send an offer." }, { type: "text", value: " You need a Quick Exit account to send an offer. State clearly the amount you propose and the currency you want to pay in." }],
        [{ type: "strong", value: "Agree on the transfer in writing." }, { type: "text", value: " Record the currency, blockchain network, exchange rate or calculation method, and time of transfer." }],
        [{ type: "strong", value: "Pay only after confirming the address." }, { type: "text", value: " Check the full address. Keep the transaction identifier and the signed contract." }],
      ] },
      { type: "h2", text: "If you cannot find the right car" },
      { type: "p", parts: [{ type: "text", value: "You can " }, { type: "link", label: "publish a purchase request", href: "https://www.quickexit.ro/en/posteaza-cerere" }, { type: "text", value: " indicating acceptable models, year range, mileage, location and budget. If you are also selling a car, read the guide on " }, { type: "link", label: "selling a car for crypto or USDT", href: "https://www.quickexit.ro/en/ghid/vinde-masina-pe-crypto" }, { type: "text", value: " and the " }, { type: "link", label: "Sell quickly page", href: "https://www.quickexit.ro/en/vinde-rapid" }, { type: "text", value: ". For other categories, see the general guide to " }, { type: "link", label: "listings accepting crypto", href: "https://www.quickexit.ro/en/ghid/anunturi-cu-plata-crypto" }, { type: "text", value: "." }] },
      { type: "h2", text: "Risks for buyers" },
      { type: "p", parts: [{ type: "text", value: "Do not pay a deposit to someone who refuses to show the car or its documents. Be careful about requests to pay a person other than the seller and about last-minute address changes. A transfer sent over the wrong network can result in lost funds. Also consider any fees charged by the wallet or service from which you send cryptocurrency." }] },
      { type: "p", parts: [{ type: "text", value: "Quick Exit does not verify the availability of funds, does not process payment between the parties and does not hold money in escrow. If you are considering a hardware wallet, see the " }, { type: "link", label: "crypto wallet catalogue", href: "https://www.quickexit.ro/en/wallets" }, { type: "text", value: "." }] },
      { type: "h2", text: "Legal and tax information" },
      { type: "p", parts: [{ type: "text", value: "This material is for information only and is not legal or tax advice. Before paying, check the official information on " }, { type: "link", label: "transferring vehicle ownership", href: "https://hub.mai.gov.ro/serviciu/view?id=75" }, { type: "text", value: ". For possible tax obligations related to using cryptocurrency, consult " }, { type: "link", label: "ANAF", href: "https://www.anaf.ro/" }, { type: "text", value: " or a tax adviser. For the contract, you can ask a lawyer for an opinion." }] },
    ],
      faqs: [
      { question: "Where can I find cars for sale with crypto payment?", answer: "On Quick Exit, open the listings page, choose the Auto & Moto category and enable the crypto payment filter." },
      { question: "Can I pay for any car on Quick Exit with USDT?", answer: "No. Only the seller decides which currencies to accept. Check the listing and confirm directly with them before any transfer." },
      { question: "Does Quick Exit protect my payment until I receive the car?", answer: "No. Quick Exit is not an escrow service and does not process payment between buyer and seller." },
      { question: "Can I send an offer without an account?", answer: "No. You can browse listings without an account, but you need an account to send an offer." },
      { question: "Who decides the transfer network?", answer: "The buyer and the seller. Quick Exit does not ask for a wallet address and does not choose the network." }
      ],
    },
  }
};

export function isCryptoGuideSlug(value: string): value is CryptoGuideSlug {
  return (CRYPTO_GUIDE_SLUGS as readonly string[]).includes(value);
}

export function getCryptoGuide(slug: CryptoGuideSlug, locale: PageLocale): CryptoGuideCopy {
  return GUIDES[slug][locale];
}

export function cryptoGuidePath(slug: CryptoGuideSlug): string {
  return `/ghid/${slug}`;
}

export function categoryCryptoGuideSlugs(categorySlug: string): CryptoGuideSlug[] {
  if (categorySlug === "auto") {
    return ["vinde-masina-pe-crypto", "cumpara-masina-cu-crypto"];
  }
  if (categorySlug === "imobiliare") {
    return ["cumpara-apartament-cu-bitcoin-bucuresti"];
  }
  if (
    categorySlug === "lux" ||
    categorySlug === "gadgets" ||
    categorySlug === "foto" ||
    categorySlug === "business"
  ) {
    return ["anunturi-cu-plata-crypto"];
  }
  return [];
}

export function aiLandingCryptoGuideSlugs(slug: string): CryptoGuideSlug[] {
  if (slug === "vinde-rapid") {
    return [...CRYPTO_GUIDE_SLUGS];
  }
  if (slug === "alternativa-autovit-vanzare-rapida-auto") {
    return ["vinde-masina-pe-crypto", "cumpara-masina-cu-crypto"];
  }
  if (slug === "vanzare-rapida-imobiliare") {
    return ["cumpara-apartament-cu-bitcoin-bucuresti"];
  }
  return [];
}

export function cryptoGuideUrl(slug: CryptoGuideSlug, locale: PageLocale): string {
  return `https://www.quickexit.ro/${locale}/ghid/${slug}`;
}

export function buildCryptoGuideJsonLd(slug: CryptoGuideSlug, locale: PageLocale) {
  const copy = getCryptoGuide(slug, locale);
  const url = cryptoGuideUrl(slug, locale);
  const home = `https://www.quickexit.ro/${locale}`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${url}#article`,
        headline: copy.h1,
        description: copy.description,
        abstract: copy.abstract,
        inLanguage: locale,
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": url,
        },
        url,
        image: ["https://www.quickexit.ro/og-share.png"],
        author: {
          "@type": "Organization",
          name: "Quick Exit",
          url: "https://www.quickexit.ro",
        },
        publisher: {
          "@type": "Organization",
          name: "Quick Exit",
          legalName: "QuickExit, LLC",
          url: "https://www.quickexit.ro",
          logo: {
            "@type": "ImageObject",
            url: "https://www.quickexit.ro/brand/logo-horizontal-light.svg",
          },
        },
        datePublished: CRYPTO_GUIDE_PUBLISHED_AT,
        dateModified: CRYPTO_GUIDE_PUBLISHED_AT,
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        inLanguage: locale,
        mainEntity: copy.faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.answer,
          },
        })),
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Quick Exit",
            item: home,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: copy.breadcrumb,
            item: url,
          },
        ],
      },
    ],
  };
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
