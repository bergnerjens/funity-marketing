/**
 * Capture hero stills + snappy scroll videos (no load / no sticky stutter in the take).
 *
 * Usage:
 *   PLAYWRIGHT_BROWSERS_PATH="$HOME/Library/Caches/ms-playwright" node scripts/capture-scrolls.mjs
 *   PLAYWRIGHT_BROWSERS_PATH="$HOME/Library/Caches/ms-playwright" node scripts/capture-scrolls.mjs --only=before,after
 */
import { chromium } from "playwright";
import { mkdir, rm } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const imgOut = join(root, "assets/images");
const vidOut = join(root, "assets/video");
const tmpRoot = join(root, ".capture-tmp");

// 1x DPR for cleaner cream backgrounds (yuv420 + 2x was greying the warm page tone)
const VIEWPORT = { width: 1440, height: 900 };
const SCALE = 1;

const ONLY = new Set(
  (process.argv.find((a) => a.startsWith("--only="))?.slice(7) || "before,after,after-listing")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);

async function dismissCookies(page) {
  const selectors = [
    'button:has-text("Accept All")',
    'button:has-text("Alle akzeptieren")',
    'button:has-text("Akzeptieren")',
    'button:has-text("Zustimmen")',
    '[data-cky-tag="accept-button"]',
    ".cky-btn-accept",
  ];
  for (const sel of selectors) {
    try {
      const el = page.locator(sel).first();
      if (await el.isVisible({ timeout: 400 })) {
        await el.click({ timeout: 1000 });
        await page.waitForTimeout(200);
        break;
      }
    } catch {
      /* ignore */
    }
  }
  await page.evaluate(() => {
    document
      .querySelectorAll(
        '[class*="cky"], [id*="cookie" i], [class*="cookie" i], [class*="consent" i], #cookie-law-info-bar, .cookie-law-info-bar, [aria-label*="cookie" i]',
      )
      .forEach((el) => el.remove());
  });
}

/** CSS that kills hover-gold flashes, mid-animation freezes, sticky hitch. */
const CAPTURE_STABILIZE_CSS = `
  html, body, *, *::before, *::after {
    scroll-behavior: auto !important;
    scroll-snap-type: none !important;
  }
  *, *::before, *::after {
    animation: none !important;
    animation-play-state: paused !important;
    transition: none !important;
    caret-color: transparent !important;
  }
  [class*="sticky"], [style*="position: sticky"], [style*="position:sticky"] {
    position: static !important;
  }
  /* Finish entrance states instead of freezing mid-fade (was causing color flicker). */
  .card-in, [class*="card-in"], [class*="fade"], [class*="reveal"] {
    opacity: 1 !important;
    transform: none !important;
    filter: none !important;
  }
  /* No hover/focus gold / yellow tile flash during capture. */
  a.tile-card,
  a.tile-card:hover,
  a.tile-card:focus,
  a.tile-card:focus-visible,
  a.tile-card:active,
  .tile-card,
  .tile-card:hover,
  .tile-card:focus,
  .tile-card:active {
    background: #fff !important;
    background-color: #fff !important;
    transform: none !important;
    box-shadow: 0 10px 28px rgba(26, 18, 15, 0.12) !important;
    outline: none !important;
    --tw-ring-shadow: 0 0 #0000 !important;
    --tw-ring-offset-shadow: 0 0 #0000 !important;
  }
  a.tile-card:hover > *,
  a.tile-card:focus > *,
  .group:hover .tile-card,
  .group:hover .tile-card * {
    background-color: #fff !important;
  }
`;

/** Kill CSS smooth-scroll, sticky hitch, carousels, hover color flashes. */
async function prepareForScroll(page) {
  await page.evaluate((css) => {
    const style = document.createElement("style");
    style.id = "hf-capture-scroll-lock";
    style.textContent = css;
    document.getElementById("hf-capture-scroll-lock")?.remove();
    document.head.appendChild(style);

    document.documentElement.style.scrollBehavior = "auto";
    document.body.style.scrollBehavior = "auto";

    document.querySelectorAll("video").forEach((v) => {
      try {
        v.pause();
        v.removeAttribute("autoplay");
      } catch {
        /* ignore */
      }
    });

    // Stop common sliders / intervals if present
    if (window.jQuery) {
      try {
        window.jQuery(".slick-slider").slick?.("slickPause");
      } catch {
        /* ignore */
      }
    }
  }, CAPTURE_STABILIZE_CSS);
  await dismissCookies(page);
}

async function waitReady(page) {
  await page.waitForLoadState("networkidle", { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(400);
  await page.evaluate(async () => {
    if (document.fonts?.ready) await document.fonts.ready.catch(() => {});
    const imgs = [...document.images];
    await Promise.all(
      imgs.map(
        (img) =>
          img.complete
            ? Promise.resolve()
            : new Promise((res) => {
                img.addEventListener("load", res, { once: true });
                img.addEventListener("error", res, { once: true });
                setTimeout(res, 3000);
              }),
      ),
    );
  });
  await dismissCookies(page);
  await prepareForScroll(page);
}

/** Force lazy content to load, then return to top — before the recorded scroll. */
async function warmLazyContent(page) {
  const max = await page.evaluate(() =>
    Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
  );
  const hops = 6;
  for (let i = 1; i <= hops; i++) {
    await page.evaluate(
      ({ y }) => {
        window.scrollTo(0, y);
      },
      { y: Math.round((max * i) / hops) },
    );
    await page.waitForTimeout(180);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(350);
  await page.evaluate(async () => {
    const imgs = [...document.images];
    await Promise.all(
      imgs.map(
        (img) =>
          img.complete
            ? Promise.resolve()
            : new Promise((res) => {
                img.addEventListener("load", res, { once: true });
                img.addEventListener("error", res, { once: true });
                setTimeout(res, 1500);
              }),
      ),
    );
  });
  await prepareForScroll(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
}

/**
 * Snappy, in-page rAF scroll. Ease-out only (no slow start that looks like a freeze).
 * Runs entirely inside the page so Node round-trips can't hitch the motion.
 */
async function snappyScroll(page, { distance = 2200, durationMs = 2800 } = {}) {
  await prepareForScroll(page);
  const result = await page.evaluate(
    async ({ distance, durationMs }) => {
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const to = Math.min(Math.max(0, distance), max);
      const from = 0;
      window.scrollTo(0, from);

      // Strong ease-out: moves immediately, settles at the end
      const easeOut = (t) => 1 - Math.pow(1 - t, 2.4);

      await new Promise((resolve) => {
        const start = performance.now();
        let last = -1;
        function frame(now) {
          const t = Math.min(1, (now - start) / durationMs);
          const y = from + (to - from) * easeOut(t);
          // Avoid redundant scrollTo when subpixel hasn't changed enough
          if (Math.abs(y - last) >= 0.5 || t >= 1) {
            window.scrollTo(0, y);
            last = y;
          }
          if (t < 1) requestAnimationFrame(frame);
          else {
            window.scrollTo(0, to);
            resolve({ to, max, durationMs });
          }
        }
        requestAnimationFrame(frame);
      });
      return { to, max };
    },
    { distance, durationMs },
  );
  await page.waitForTimeout(350);
  return result;
}

/**
 * One-pass webm → mp4. Previous pipeline encoded twice (full + trim) at CRF 18,
 * which made cream flats shimmer (yuv420 chroma + generational loss) and
 * tagged color as bt470bg. HyperFrames still wants yuv420p.
 */
function encodeClip(webmPath, mp4Path, { startSec = 0, durationSec } = {}) {
  const args = [
    "-y",
    "-ss",
    String(Math.max(0, startSec)),
    "-i",
    webmPath,
  ];
  if (durationSec != null) {
    args.push("-t", String(durationSec));
  }
  args.push(
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-crf",
    "14",
    "-pix_fmt",
    "yuv420p",
    "-color_range",
    "tv",
    "-colorspace",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
    // Force VUI tags into the bitstream (ffmpeg -color_* alone often stays "unknown").
    "-x264-params",
    "aq-mode=3:aq-strength=1.0:psy-rd=1.0,0.15:colorprim=bt709:transfer=bt709:colormatrix=bt709",
    "-an",
    "-movflags",
    "+faststart",
    mp4Path,
  );
  const r = spawnSync("ffmpeg", args, { encoding: "utf8" });
  if (r.status !== 0) {
    throw new Error(`ffmpeg encode failed for ${webmPath}:\n${r.stderr || r.stdout}`);
  }
}

/**
 * After a short listing scroll: open a tile detail without hover-gold flicker.
 */
async function listingOpenDetail(page, { cardIndex = 1, detailHoldMs = 1600, detailScrollPx = 620 } = {}) {
  await prepareForScroll(page);
  await page.waitForTimeout(250);

  const card = page.locator("a.tile-card").nth(cardIndex);
  await card.waitFor({ state: "visible", timeout: 10000 });
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(220);

  // Native el.click() — Playwright's locator.click() always hovers first (gold flash).
  await Promise.all([
    page.waitForURL(/\/veranstaltungen\/[^/?#]+/, { timeout: 20000 }),
    card.evaluate((el) => el.click()),
  ]);

  await page.waitForLoadState("domcontentloaded", { timeout: 30000 }).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 25000 }).catch(() => {});
  await page.evaluate(async () => {
    if (document.fonts?.ready) await document.fonts.ready.catch(() => {});
    await Promise.all(
      [...document.images].map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((res) => {
              img.addEventListener("load", res, { once: true });
              img.addEventListener("error", res, { once: true });
              setTimeout(res, 2500);
            }),
      ),
    );
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await prepareForScroll(page);
  // Settle paint after SPA swap — avoids one-frame wrong colors.
  await page.waitForTimeout(detailHoldMs);

  if (detailScrollPx > 0) {
    await snappyScroll(page, { distance: detailScrollPx, durationMs: 1100 });
    await page.waitForTimeout(450);
  }
}

async function captureSite({
  name,
  url,
  stillName,
  videoName,
  scrollDistance,
  scrollMs = 2800,
  heroHoldMs = 500,
  /** Optional post-scroll beat (e.g. open event detail). */
  afterScroll,
  /** Seconds to skip from raw recording (load + waitReady + warmLazy). Tuned per site. */
  trimStartSec,
}) {
  if (!ONLY.has(name)) {
    console.log(`↷ skip ${name}`);
    return;
  }

  const sessionDir = join(tmpRoot, name);
  await rm(sessionDir, { recursive: true, force: true });
  await mkdir(sessionDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });

  // Warmup: cookies + first paint (not in final trim, but helps storage)
  const warm = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
  });
  const warmPage = await warm.newPage();
  await warmPage.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  await waitReady(warmPage);
  const storage = await warm.storageState();
  await warm.close();

  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    reducedMotion: "reduce",
    storageState: storage,
    recordVideo: {
      dir: sessionDir,
      size: VIEWPORT,
    },
  });
  // Stabilize every document (incl. SPA detail) before first paint as much as possible.
  await context.addInitScript((css) => {
    const inject = () => {
      if (document.getElementById("hf-capture-scroll-lock")) return;
      const style = document.createElement("style");
      style.id = "hf-capture-scroll-lock";
      style.textContent = css;
      (document.head || document.documentElement).appendChild(style);
    };
    inject();
    document.addEventListener("DOMContentLoaded", inject, { once: true });
  }, CAPTURE_STABILIZE_CSS);
  const page = await context.newPage();

  const t0 = Date.now();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  await waitReady(page);
  await warmLazyContent(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);

  await page.screenshot({ path: join(imgOut, stillName), fullPage: false, type: "png" });

  // Marker: everything after this is the usable take (hero hold + scroll + end hold)
  const takeStartSec = (Date.now() - t0) / 1000;
  await page.waitForTimeout(heroHoldMs);
  const scrollInfo = await snappyScroll(page, { distance: scrollDistance, durationMs: scrollMs });
  if (typeof afterScroll === "function") {
    await afterScroll(page);
  } else {
    await page.waitForTimeout(400);
  }
  const takeEndSec = (Date.now() - t0) / 1000;

  const video = page.video();
  await context.close();
  await browser.close();

  const webmPath = await video.path();
  const finalMp4 = join(vidOut, videoName);

  // Prefer measured take window; allow override — single encode only.
  const start = trimStartSec ?? Math.max(0, takeStartSec - 0.05);
  const dur = Math.max(1.5, takeEndSec - start);
  encodeClip(webmPath, finalMp4, { startSec: start, durationSec: dur });

  const probe = spawnSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "default=nk=1:nw=1", finalMp4],
    { encoding: "utf8" },
  );
  console.log(
    `✓ ${name}: still=${stillName} video=${videoName} dur=${(probe.stdout || "").trim()}s ` +
      `(scrolled→${scrollInfo.to}px / max ${scrollInfo.max}px, trimStart=${start.toFixed(2)}s)`,
  );
}

await mkdir(imgOut, { recursive: true });
await mkdir(vidOut, { recursive: true });
await mkdir(tmpRoot, { recursive: true });

const jobs = [
  {
    name: "before",
    url: "https://kultur10.de/",
    stillName: "before-home.png",
    videoName: "before-scroll.mp4",
    scrollDistance: 2400,
    scrollMs: 2600,
    heroHoldMs: 450,
  },
  {
    name: "after",
    url: "https://mc-djnejbellt.bunny.run/",
    stillName: "after-home.png",
    videoName: "after-scroll.mp4",
    scrollDistance: 2200,
    scrollMs: 2600,
    heroHoldMs: 450,
  },
  {
    name: "after-listing",
    url: "https://mc-djnejbellt.bunny.run/veranstaltungen",
    stillName: "after-listing.png",
    videoName: "after-listing-scroll.mp4",
    // Short grid peek, then open a tile so the take differs from the home scroll.
    scrollDistance: 420,
    scrollMs: 1100,
    heroHoldMs: 380,
    afterScroll: (page) =>
      listingOpenDetail(page, {
        cardIndex: 1, // Stefan Otto — center tile of the first row
        detailHoldMs: 1500,
        detailScrollPx: 620,
      }),
  },
];

for (const job of jobs) {
  await captureSite(job);
}

await rm(tmpRoot, { recursive: true, force: true });
console.log("done");
