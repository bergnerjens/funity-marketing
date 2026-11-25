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

/** Kill CSS smooth-scroll, sticky hitch, carousels, lazy surprises. */
async function prepareForScroll(page) {
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.id = "hf-capture-scroll-lock";
    style.textContent = `
      html, body, *, *::before, *::after {
        scroll-behavior: auto !important;
        scroll-snap-type: none !important;
      }
      * {
        animation-play-state: paused !important;
        transition: none !important;
      }
      [class*="sticky"], [style*="position: sticky"], [style*="position:sticky"] {
        position: static !important;
      }
    `;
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
  });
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

function toMp4(webmPath, mp4Path) {
  // Slightly gentler encode; keep yuv420p for HyperFrames, but capture was 1x so cream stays warmer
  const r = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      webmPath,
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-an",
      "-movflags",
      "+faststart",
      mp4Path,
    ],
    { encoding: "utf8" },
  );
  if (r.status !== 0) {
    throw new Error(`ffmpeg failed for ${webmPath}:\n${r.stderr || r.stdout}`);
  }
}

/**
 * Drop leading load/hold: keep from `startSec` for `durationSec`.
 * We record a short hero hold then scroll; trim keeps hold(0.4s)+scroll.
 */
function trimMp4(src, dest, startSec, durationSec) {
  const r = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-ss",
      String(startSec),
      "-i",
      src,
      "-t",
      String(durationSec),
      "-c:v",
      "libx264",
      "-preset",
      "slow",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-an",
      "-movflags",
      "+faststart",
      dest,
    ],
    { encoding: "utf8" },
  );
  if (r.status !== 0) {
    throw new Error(`ffmpeg trim failed:\n${r.stderr || r.stdout}`);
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
    storageState: storage,
    recordVideo: {
      dir: sessionDir,
      size: VIEWPORT,
    },
  });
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
  await page.waitForTimeout(400);
  const takeEndSec = (Date.now() - t0) / 1000;

  const video = page.video();
  await context.close();
  await browser.close();

  const webmPath = await video.path();
  const rawMp4 = join(sessionDir, `${name}-raw.mp4`);
  const finalMp4 = join(vidOut, videoName);
  toMp4(webmPath, rawMp4);

  // Prefer measured take window; allow override
  const start = trimStartSec ?? Math.max(0, takeStartSec - 0.05);
  const dur = Math.max(1.5, takeEndSec - start);
  trimMp4(rawMp4, finalMp4, start, dur);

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
    scrollDistance: 1800,
    scrollMs: 2400,
    heroHoldMs: 400,
  },
];

for (const job of jobs) {
  await captureSite(job);
}

await rm(tmpRoot, { recursive: true, force: true });
console.log("done");
