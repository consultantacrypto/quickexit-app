/**
 * Run against an isolated Next.js build with checkout disabled.
 * npm install --prefix .tmp/qa --no-save playwright
 * NODE_PATH=.tmp/qa/node_modules node scripts/test-media-experience.mjs
 * Optional overrides: PLAYWRIGHT_MODULE, PLAYWRIGHT_EXECUTABLE_PATH, MEDIA_TEST_ORIGIN.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, test } from "node:test";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.env.MEDIA_TEST_ORIGIN || "http://127.0.0.1:3164");
assert(base.protocol === "http:" && ["127.0.0.1", "localhost"].includes(base.hostname),
  "Media browser tests require a local HTTP server");

const path = "/ro/servicii-media";
const listingId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const claim = { requestId: "11111111-2222-4333-8444-555555555555", conversionToken: "ab".repeat(24) };
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH });
const button = (root, name) => root.getByRole("button", { name, exact: true });

async function openPage(viewport, query = "") {
  const page = await browser.newPage({
    baseURL: base.origin, viewport, serviceWorkers: "block", reducedMotion: "reduce",
  });
  page.setDefaultTimeout(8000);
  const api = { submissions: [], checks: [], listingRequests: [], videos: new Set(), failNext: false, paid: false };
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  // No real tag scripts, customer messages, payments or database writes.
  await page.context().route("**/*", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.hostname === "www.googletagmanager.com" && url.pathname === "/gtag/js") {
      return route.fulfill({ contentType: "application/javascript", body: "" });
    }
    if (url.origin !== base.origin) return route.abort();
    if (req.method() === "POST" && url.pathname === "/api/media-service/request") {
      api.submissions.push(req.postDataJSON());
      if (api.failNext) {
        api.failNext = false;
        return route.fulfill({ status: 503, json: { success: false, error: "Eroare temporară" } });
      }
      return route.fulfill({ json: { success: true, message: "Cerere primită", ...claim } });
    }
    if (req.method() === "POST" && url.pathname === "/api/media-service/conversion-status") {
      api.checks.push(req.postDataJSON());
      return route.fulfill({
        json: { success: true, paid: api.paid, order_ref: claim.requestId, package_id: api.submissions.at(-1)?.package },
      });
    }
    if (req.method() === "POST" && url.pathname === "/api/media-service/listing-entitlement") {
      const body = req.postDataJSON();
      api.listingRequests.push(body);
      if (!api.paid) return route.fulfill({ status: 409, json: { success: false } });
      const statuses = { status: "awaiting_authorization", authorize: "granted", decline: "declined" };
      return route.fulfill({
        json: {
          success: true,
          entitlement: {
            request_id: claim.requestId, media_package: api.submissions.at(-1)?.package,
            status: statuses[body.action], publication_authorized: body.action === "authorize",
          },
        },
      });
    }
    if (url.pathname.startsWith("/api/") || !["GET", "HEAD"].includes(req.method())) {
      errors.push("Unexpected request: " + req.method() + " " + url.pathname);
      return route.abort();
    }
    if (url.pathname === "/_next/image" && /^https?:/.test(url.searchParams.get("url"))) {
      return route.abort();
    }
    if (url.pathname.endsWith(".mp4")) api.videos.add(url.pathname);
    return route.continue();
  });
  assert.equal((await page.goto(path + query)).status(), 200);
  await button(page, "Respinge opționale").waitFor();
  // Next can briefly retain a hidden streamed copy alongside the mounted page.
  await page.waitForFunction(() => ["#hero h1", "#distributie"].every((selector) => {
    const matches = document.querySelectorAll(selector);
    return matches.length === 1 && matches[0].getClientRects().length > 0;
  }));
  return {
    page, api,
    async finish() {
      assert.deepEqual(errors, []);
      await page.close();
    },
  };
}

async function checkLayout(page) {
  const width = page.viewportSize().width;
  const issues = await page.evaluate(async () => {
    await document.fonts.ready;
    const problems = [];
    if (document.documentElement.scrollWidth > innerWidth) problems.push("Page overflow");
    const elements = document.querySelectorAll("main :is(h1,h2,h3,button,a,input,textarea,summary)");
    for (const el of elements) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height || el.closest("[inert], [aria-hidden=true]")) continue;
      if (rect.left < -1 || rect.right > innerWidth + 1 ||
          (el.clientWidth > 0 && !el.matches("input,textarea") && el.scrollWidth > el.clientWidth + 1)) {
        problems.push(el.outerHTML.slice(0, 130));
      }
    }
    return problems;
  });
  assert.deepEqual(issues, [], "Clipping or overflow at " + width + "px: " + issues.join(", "));
}

async function checkPlayer(page, trigger, slug) {
  await trigger.focus();
  await trigger.press("Enter");
  const modal = page.getByRole("dialog");
  const video = modal.locator("video");
  await video.waitFor();
  await page.waitForFunction(() => document.querySelector("video")?.currentTime > 0.1);
  assert.deepEqual(await video.evaluate((v) => [
    v.controls, v.muted, v.paused, v.videoHeight > v.videoWidth, new URL(v.currentSrc).pathname,
  ]), [true, true, false, true, "/servicii-media/" + slug + ".mp4"]);
  await video.press("Space");
  await page.waitForFunction(() => document.querySelector("video").paused);
  await video.press("Space");
  await page.waitForFunction(() => !document.querySelector("video").paused);
  await video.press("ArrowUp");
  await page.waitForFunction(() => !document.querySelector("video").muted);
  await page.keyboard.press("Escape");
  await modal.waitFor({ state: "hidden" });
  assert(await trigger.evaluate((el) => document.activeElement === el), "Focus did not return");
}

async function galleryAndLayout() {
  const { page, api, finish } = await openPage({ width: 1440, height: 900 });
  await button(page, "Respinge opționale").click();
  const hero = page.locator("#hero");
  assert.match(await hero.locator("h1").innerText(), /Tu trimiți pozele\.\s*Noi facem campania\./);
  for (const width of [320, 390, 430, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 500 ? 780 : 1000 });
    await checkLayout(page);
    for (const category of ["Imobiliare", "Auto"]) {
      await button(hero, category).press("Enter");
      await checkLayout(page);
      const sectionArt = page.locator("#distributie");
      const artName = category === "Auto" ? "auto" : "case";
      assert.equal(await sectionArt.locator("[data-offset]:visible").count(), width <= 700 ? 3 : 5);
      assert.equal(await sectionArt.locator("svg[data-network]:visible").count(), 5);
      assert.equal(await sectionArt.locator(`img[src*="campanie-${artName}"]`).count(), 5);
      assert.equal(await page.locator('#showcase img[src*="pipera"], #portofoliu img[src*="pipera"]').count(), 0);
      if (process.env.MEDIA_REVIEW_DIR && [390, 1440].includes(width)) {
        for (const id of ["showcase", "distributie", "portofoliu"]) {
          const section = page.locator("#" + id);
          await section.scrollIntoViewIfNeeded();
          await section.evaluate(async (el) => {
            await Promise.all([...el.querySelectorAll("img")].filter(img => img.offsetWidth && getComputedStyle(img).visibility !== "hidden").map(img => img.decode()));
          });
          await section.screenshot({ path: process.env.MEDIA_REVIEW_DIR + "/" + id + "-" + category + "-" + width + ".png", animations: "disabled" });
        }
      }
    }
    await button(hero, "Imobiliare").press("Enter");
    console.log("PASS responsive", width);
  }
  assert.equal(api.videos.size, 0, "Video files must load only on demand");
  const photos = () => page.locator("#hero img, #showcase img").evaluateAll((images) =>
    images.map((image) => image.getAttribute("src")));
  const initial = await photos();
  assert(initial.length >= 3);
  await button(hero, "Auto").click();
  const auto = await photos();
  assert.notEqual(auto[0], initial[0]);
  assert.notDeepEqual(auto.slice(1), initial.slice(1));
  const gallery = page.locator("#portofoliu");
  assert.equal(await button(gallery, "Auto").getAttribute("aria-pressed"), "true");
  await checkPlayer(page, button(hero, "Vezi un exemplu"), "audi");
  assert.equal(api.videos.size, 1);
  const cards = gallery.locator("[data-play]");
  assert.equal(await cards.count(), 2);
  await checkPlayer(page, cards.last(), "li");
  await button(gallery, "Imobiliare").click();
  assert.equal(await button(hero, "Imobiliare").getAttribute("aria-pressed"), "true");
  await checkPlayer(page, cards.first(), "mamaia");
  const showcase = page.locator("#showcase");
  await button(showcase, "Audi E5 Sportback").click();
  await checkPlayer(page, button(showcase, "Redă demonstrația Audi E5 Sportback"), "audi");
  await button(showcase, "Hotel Mamaia").click();
  await checkPlayer(page, button(showcase, "Redă demonstrația Hotel Mamaia"), "mamaia");
  await page.locator("#listare a").getByText("Hotel Mamaia").waitFor();
  const distribution = page.locator("#distributie");
  assert.equal(await distribution.locator("button[aria-pressed]").count(), 5);
  for (const channel of ["Instagram Reels", "Facebook Reels", "YouTube Shorts", "TikTok", "X"]) {
    const control = button(distribution, channel);
    await control.press("Enter");
    assert.equal(await control.getAttribute("aria-pressed"), "true");
    assert.equal(await distribution.locator("button[aria-pressed=true]").count(), 1);
    await button(distribution, "Redă demonstrația Hotel Mamaia pentru " + channel).waitFor();
  }
  await checkPlayer(page, button(distribution, "Redă demonstrația Hotel Mamaia pentru X"), "mamaia");
  for (const count of [25, 50]) {
    await page.locator("#pachete article li").filter({ hasText: count + " de publicări organice" }).waitFor();
  }
  await cards.last().click();
  await page.getByRole("dialog").getByRole("button", { name: /Închide/ }).click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await hero.getByText("Vezi pachetele", { exact: true }).click();
  await page.waitForFunction(() => {
    const top = document.getElementById("pachete").getBoundingClientRect().top;
    return top >= -1 && top < innerHeight / 2;
  });
  await finish();
}

async function mobileSticky() {
  const { page, finish } = await openPage({ width: 390, height: 844 });
  const sticky = page.locator("[data-sticky]");
  await page.locator("#distributie").evaluate((el) => el.scrollIntoView());
  assert.equal(await sticky.isVisible(), false, "Sticky CTA competes with consent banner");
  await button(page, "Respinge opționale").click();
  await sticky.waitFor();
  const stage = page.locator("#distributie [data-offset='0']");
  const swipe = (dx) => stage.evaluate((el, distance) => {
    const touch = (clientX) => new Touch({ identifier: 1, target: el, clientX, clientY: 240 });
    el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [touch(170)] }));
    el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, cancelable: true, changedTouches: [touch(170 + distance)] }));
  }, dx);
  const networks = page.locator("#distributie");
  await swipe(-80);
  await button(networks, "Redă demonstrația Hotel Mamaia pentru YouTube Shorts").waitFor();
  await swipe(80);
  await button(networks, "Redă demonstrația Hotel Mamaia pentru Instagram Reels").waitFor();
  assert.equal(await page.locator("video").count(), 0);
  // A new tap can arrive without a browser-generated click immediately after a swipe.
  await swipe(0);
  await page.waitForFunction(() => document.querySelector("video")?.currentTime > 0.1);
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  const box = await sticky.boundingBox();
  assert(box.y >= 0 && box.y + box.height <= page.viewportSize().height);
  await page.evaluate(() => window.dispatchEvent(new Event("quickexit-open-consent")));
  await page.getByRole("dialog", { name: "Preferințe cookies" }).waitFor();
  await sticky.waitFor({ state: "hidden" });
  await button(page, "Anulează").click();
  await sticky.click();
  await sticky.waitFor({ state: "hidden" });
  await page.waitForFunction(() => {
    const rect = document.querySelector("#formular").getBoundingClientRect();
    return rect.top < innerHeight && rect.bottom > 0;
  });
  await page.locator("#formular [name=estimatedValue]").focus();
  assert.equal(await sticky.isVisible(), false, "Sticky CTA visible during text entry");
  await finish();
}

async function funnelEvents(page) {
  return page.evaluate(() => (window.dataLayer || [])
    .filter(([type, name]) => type === "event" && [
      "view_service", "select_package", "begin_checkout", "generate_lead", "payment_confirmed",
    ].includes(name))
    .map(([, name, data]) => ({ name, data })));
}

async function submitRequest(manual) {
  const query = manual ? "" : "?checkout=success&utm_source=local&utm_campaign=demo&listing=" + listingId;
  const { page, api, finish } = await openPage(
    manual ? { width: 320, height: 700 } : { width: 1440, height: 900 }, query,
  );
  if (manual) {
    await button(page, "Respinge opționale").click();
  } else {
    await button(page, "Personalizează").click();
    await page.getByRole("checkbox", { name: /Analiză/ }).check();
    await button(page, "Salvează preferințele").click();
  }
  const selected = manual ? "esential" : "accelerare";
  const choice = manual ? "decline" : "authorize";
  const payment = manual ? "lead" : "bank_transfer";
  const form = page.locator("#formular");
  const field = (name) => form.locator("[name=" + name + "]");
  const next = () => button(form, "Continuă").click();
  const back = () => button(form, "Înapoi").click();
  const error = form.getByRole("alert");
  await page.locator("#pachete [data-package=" + selected + "]").click();
  await form.locator(manual ? "[data-asset=auto]" : "[data-asset=apartament]").click();
  await field("estimatedValue").fill(manual ? "45000" : "210000");
  await next();
  const guide = form.locator(manual ? '[data-guide="auto"]' : '[data-guide="imobiliare"]');
  await guide.locator("summary").click();
  await guide.locator("img").scrollIntoViewIfNeeded();
  await guide.locator("img").evaluate((image) => image.decode());
  assert.equal(await guide.locator("a[download]").getAttribute("href"),
    manual ? "/servicii-media/ghid-auto.png" : "/servicii-media/ghid-imobiliare.png");
  await checkLayout(page);
  await guide.locator("summary").click();
  const notes = "Automobil în București, fotografii disponibile la cerere.";
  if (manual) {
    await field("listingUrl").fill("invalid");
    await next();
    await error.waitFor();
    await field("manualFallback").check();
    await field("assetNotes").fill("Scurt");
    await next();
    await error.waitFor();
    await field("assetNotes").fill(notes);
  } else {
    assert((await field("listingUrl").inputValue()).endsWith("/ro/anunt/" + listingId));
  }
  await checkLayout(page);
  await next();
  const pkg = (id) => form.locator("[data-package=" + id + "]");
  assert.equal(await pkg(selected).getAttribute("aria-pressed"), "true");
  await pkg("custom").click();
  assert.equal(await pkg("custom").getAttribute("aria-pressed"), "true");
  await pkg(selected).click();
  await next();
  await error.waitFor();
  await form.locator("[name=listingChoice][value=" + choice + "]").check();
  await form.locator("[name=paymentMethod][value=" + payment + "]").check();
  await checkLayout(page);
  await back();
  if (manual) assert.equal(await field("assetNotes").inputValue(), notes);
  await next();
  assert.equal(await field("listingChoice").count(), 2);
  assert(await form.locator("[name=listingChoice][value=" + choice + "]").isChecked());
  await next();
  const submit = button(form, "Comandă pachetul");
  await field("name").fill("Test Local");
  await field("phone").fill("1234");
  await submit.click();
  await error.waitFor();
  await field("phone").fill("0712345678");
  await field("email").fill("qa@example.test");
  await field("message").fill("Mesaj local");
  if (!manual) {
    await field("whatsappSame").uncheck();
    await field("whatsapp").fill("0712345679");
  }
  await submit.click();
  await error.waitFor();
  assert.equal(api.submissions.length, 0, "Sent request without valid fields and GDPR");
  await field("gdpr").check();
  await checkLayout(page);
  if (!manual) {
    api.failNext = true;
    await submit.click();
    await form.getByText("Eroare temporară").waitFor();
    assert.equal(await field("name").inputValue(), "Test Local");
    assert(await field("gdpr").isChecked());
  }
  await Promise.all([
    page.waitForResponse((response) =>
      new URL(response.url()).pathname === "/api/media-service/conversion-status"),
    submit.click(),
  ]);
  await form.locator("[data-success]").waitFor();
  assert.equal(api.submissions.length, manual ? 1 : 2);
  const body = api.submissions.at(-1);
  if (!manual) assert.deepEqual(body, api.submissions[0], "Retry changed payload");
  assert.equal(body.package, selected);
  assert.equal(body.assetType, manual ? "auto" : "apartament");
  assert.equal(body.intent, "order");
  assert.equal(body.paymentMethod, payment);
  assert.equal(body.listingChoice, choice);
  assert.equal(body.gdprConsent, true);
  assert.equal(body.whatsapp, manual ? body.phone : "0712345679");
  assert.equal(body.manualFallback, manual);
  if (manual) {
    assert.equal(body.assetNotes, notes);
    assert.equal(body.listingUrl, undefined);
    assert.deepEqual(await funnelEvents(page), [], "Funnel fired without consent");
  } else {
    assert.equal(body.listingId, listingId);
    assert.equal(body.utmSource, "local");
    assert.equal(body.utmCampaign, "demo");
    const events = await funnelEvents(page);
    assert.equal(events.filter((e) => e.name === "begin_checkout").length, 1);
    assert.equal(events.filter((e) => e.name === "generate_lead").length, 1);
    assert(!events.some((e) => e.name === "payment_confirmed"), "Unverified conversion");
    assert.doesNotMatch(JSON.stringify(events), /Test Local|071234567|qa@example|Mesaj local/);
  }
  assert.deepEqual(api.checks, [claim]);
  const confirmation = form.locator("[data-listing-confirmation]");
  const checkPayment = button(confirmation, "Verifică plata pentru listare");
  await checkPayment.click();
  await confirmation.getByText("Plata nu este încă confirmată.").waitFor();
  assert.deepEqual(api.checks, [claim, claim]);
  assert.deepEqual(api.listingRequests, [], "Listing accessed before payment verification");
  api.paid = true;
  if (!manual) {
    await page.reload();
    await page.waitForFunction(() => window.dataLayer?.some((e) => e[1] === "payment_confirmed"));
  }
  await checkPayment.click();
  const decide = button(confirmation, manual ? "Refuz listarea" : "Autorizez publicarea");
  await decide.waitFor();
  const statusRequest = { ...claim, action: "status" };
  assert.deepEqual(api.listingRequests, [statusRequest], "No automatic decision");
  await decide.click();
  await confirmation.getByText(manual ? "Ai refuzat listarea." : "Ai autorizat publicarea.").waitFor();
  assert.deepEqual(api.listingRequests, [statusRequest, { ...claim, action: choice }]);
  if (manual) assert.deepEqual(await funnelEvents(page), []);
  await finish();
}

async function legacy() {
  const { page, finish } = await openPage({ width: 1024, height: 768 });
  await button(page, "Respinge opționale").click();
  assert.equal((await page.goto("/ro/media")).status(), 200);
  await page.locator("#exemple [role=tablist]").waitFor();
  await page.locator('main a[href="/ro/servicii-media"]').first().click();
  await page.locator("#hero h1").waitFor();
  await finish();
}

async function sharedHeader() {
  const { page, finish } = await openPage({ width: 1440, height: 900 });
  await button(page, "Respinge opționale").click();
  const header = page.locator("body > header");
  const opener = header.locator('[aria-controls="mobile-main-menu"]');
  const menu = page.locator("#mobile-main-menu");
  await opener.click();
  await menu.getByRole("link", { name: "Portofoliu" }).waitFor();
  await page.keyboard.press("Escape");
  assert(await opener.evaluate((el) => el === document.activeElement));
  await opener.click();
  await menu.locator('a[href="/ro/cum-functioneaza"]').click();
  await page.waitForURL("**/ro/cum-functioneaza");
  await header.locator('img[src*="logo"]').waitFor();
  assert.equal(await page.locator("[data-media-header]").count(), 0);
  assert.equal(await header.evaluate((el) => getComputedStyle(el).position), "fixed");
  await header.locator('a[href="/ro/pune-anunt"]').waitFor();
  await header.locator('a[href="/ro/servicii-media"]').waitFor();
  await header.locator('a[href="/ro"] img').waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await opener.click();
  await menu.locator('a[href="/ro/capital-disponibil"]').waitFor();
  await menu.locator('a[href="/ro/servicii-media"]').waitFor();
  await menu.locator("button").first().click();
  await page.waitForFunction(() => document.getElementById("mobile-main-menu").inert);
  assert.equal((await page.goto("/en/media")).status(), 200);
  await header.locator('a[href="/en"]').first().waitFor();
  assert.equal(await page.locator("[data-media-header]").count(), 0);
  assert.equal(await header.evaluate((el) => getComputedStyle(el).height), "64px");
  await finish();
}

async function customCampaign() {
  const { page, api, finish } = await openPage({ width: 430, height: 900 });
  await button(page, "Respinge opționale").click();
  const showcase = page.locator("#showcase");
  await button(showcase, "Hotel Mamaia").click();
  assert.match(await page.locator("#listare a").getAttribute("href"), /b24f7eb6-37cf-4b96-a890-0ca1b76f9d46/);
  await checkPlayer(page, showcase.getByRole("button", { name: /Redă demonstrația/ }), "mamaia");
  await page.locator("#pachete [data-package=custom]").click();
  const form = page.locator("#formular");
  await form.locator("[data-asset=comercial]").click();
  const next = button(form, "Continuă");
  await next.click();
  await form.locator("[name=listingUrl]").fill("https://example.test/portofoliu");
  await next.click();
  assert.equal(await form.locator("[data-package=custom]").getAttribute("aria-pressed"), "true");
  await form.locator("[name=listingChoice][value=decline]").check();
  await next.click();
  await form.locator("[name=name]").fill("Test Local");
  await form.locator("[name=phone]").fill("0712345678");
  await form.locator("[name=gdpr]").check();
  await button(form, "Cere ofertă").click();
  await form.locator("[data-success]").waitFor();
  assert.equal(api.submissions.length, 1);
  assert.equal(api.submissions[0].intent, "quote");
  assert.equal(api.submissions[0].package, "custom");
  assert.equal(api.submissions[0].assetType, "comercial");
  assert.deepEqual(api.listingRequests, []);
  await finish();
}

after(() => browser.close());
test("Alternate showcase, marketplace destination and Custom quote", customCampaign);
test("Shared navigation, keyboard, locale and unrelated routes", sharedHeader);
test("Responsive layout, categories, hero, portfolio, keyboard playback and focus", galleryAndLayout);
test("Mobile CTA, cookie preferences and form focus", mobileSticky);
test("Prefill, authorization, bank transfer, recovery and verified conversion", () => submitRequest(false));
test("Manual fallback, listing decline and denied consent", () => submitRequest(true));
test("Legacy gallery and link to commercial page", legacy);
