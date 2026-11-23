#!/usr/bin/env node
/**
 * Rendert ein funity-Angebot (HTML) als PDF.
 *
 * 1) Chrome/Puppeteer: saubere Seitenränder via CSS @page (ohne Header/Footer-API)
 * 2) pdf-lib: Fußzeile + Seitenzahl (+ Laufzeile ab Seite 2) stempeln
 *
 * Usage:
 *   npm install
 *   node render-angebot-pdf.mjs <input.html> [output.pdf] [--offer FUN-…] [--client "Name"]
 *
 * Ohne --offer / --client werden Werte aus dem HTML abgeleitet
 * (data-offer / data-client, sonst <title> und .meta / .subtitle).
 */

import { pathToFileURL, fileURLToPath } from "node:url";
import { resolve, dirname, basename, isAbsolute } from "node:path";
import { access, readFile, writeFile } from "node:fs/promises";
import puppeteer from "puppeteer-core";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

const __dirname = dirname(fileURLToPath(import.meta.url));

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/snap/bin/chromium",
].filter(Boolean);

const MARGIN_MM = 20;
const FOOTER_RESERVE_MM = 14;

const FUNITY_FOOTER = {
  person: "Jens Bergner",
  street: "Poloweg 4",
  city: "85131 Pollenfeld",
  email: "kontakt@funity.de",
  domain: "funity.io",
};

const mm = (n) => (n * 72) / 25.4;

function parseArgs(argv) {
  const positional = [];
  const flags = { offer: null, client: null };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--offer") {
      flags.offer = argv[++i] ?? "";
      continue;
    }
    if (arg === "--client") {
      flags.client = argv[++i] ?? "";
      continue;
    }
    if (arg.startsWith("--offer=")) {
      flags.offer = arg.slice("--offer=".length);
      continue;
    }
    if (arg.startsWith("--client=")) {
      flags.client = arg.slice("--client=".length);
      continue;
    }
    if (arg.startsWith("-")) {
      throw new Error(`Unbekanntes Flag: ${arg}`);
    }
    positional.push(arg);
  }

  return { positional, flags };
}

function resolvePath(p) {
  return isAbsolute(p) ? p : resolve(process.cwd(), p);
}

function decodeEntities(text) {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function extractMeta(html) {
  const dataOffer = html.match(/data-offer=["']([^"']+)["']/i)?.[1]?.trim();
  const dataClient = html.match(/data-client=["']([^"']+)["']/i)?.[1]?.trim();

  const title = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "";
  const titleOffer = title.match(/\b(FUN-\d{4}-[A-Z0-9]+-\d+)\b/i)?.[1];
  const titleClient =
    title.split(/—|–|-/).slice(1).join("—").replace(/\s+/g, " ").trim() || null;

  const metaStrong = html.match(/class=["']meta["'][^>]*>[\s\S]*?<strong>([^<]+)<\/strong>/i)?.[1];
  const metaOffer = metaStrong?.match(/\b(FUN-\d{4}-[A-Z0-9]+-\d+)\b/i)?.[1];

  const subtitle = html.match(/class=["']subtitle["'][^>]*>([\s\S]*?)<\/p>/i)?.[1];
  const subtitleClient = subtitle
    ? decodeEntities(subtitle.replace(/<[^>]+>/g, "")).split(",")[0]?.trim()
    : null;

  return {
    offer: dataOffer || metaOffer || titleOffer || null,
    client: dataClient || subtitleClient || titleClient || null,
  };
}

async function findChrome() {
  for (const p of CHROME_CANDIDATES) {
    try {
      await access(p);
      return p;
    } catch {
      /* next */
    }
  }
  throw new Error(
    "Kein Chrome/Chromium gefunden. Setze CHROME_PATH oder installiere google-chrome.",
  );
}

async function renderBasePdf(inputPath) {
  const chrome = await findChrome();
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"],
  });

  try {
    const page = await browser.newPage();
    await page.emulateMediaType("print");
    await page.goto(pathToFileURL(inputPath).href, {
      waitUntil: "networkidle0",
      timeout: 60_000,
    });

    const bottom = MARGIN_MM + FOOTER_RESERVE_MM;
    await page.addStyleTag({
      content: `
        @page {
          size: A4;
          margin: ${MARGIN_MM}mm ${MARGIN_MM}mm ${bottom}mm ${MARGIN_MM}mm;
        }
        html, body {
          background: #fff !important;
          margin: 0 !important;
          padding: 0 !important;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .sheet {
          width: auto !important;
          max-width: none !important;
          min-height: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          box-shadow: none !important;
        }
        .footer-note { display: none !important; }
      `,
    });

    const buf = await page.pdf({
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
    });
    return Buffer.from(buf);
  } finally {
    await browser.close();
  }
}

async function stampFooter(pdfBytes, { offerId, clientName }) {
  const doc = await PDFDocument.load(pdfBytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  const total = pages.length;

  const fontSize = 7;
  const lineGap = 9;
  const left = mm(MARGIN_MM);
  const bottom = mm(9);

  const offerLabel = offerId ? `Angebot ${offerId}` : "Angebot";
  const runRight = clientName || "funity";
  const line1Parts = [
    offerId || null,
    "funity",
    FUNITY_FOOTER.person,
    FUNITY_FOOTER.street,
    FUNITY_FOOTER.city,
  ].filter(Boolean);
  const line1 = line1Parts.join("  ·  ");
  const line2 = FUNITY_FOOTER.email;
  const domain = FUNITY_FOOTER.domain;

  for (let i = 0; i < total; i++) {
    const page = pages[i];
    const { width } = page.getSize();
    const { height } = page.getSize();
    const right = width - mm(MARGIN_MM);

    // Laufzeile ab Seite 2 (Seite 1 hat den Briefkopf)
    if (i > 0) {
      const topY = height - mm(11);
      page.drawText(offerLabel, {
        x: left,
        y: topY,
        size: fontSize,
        font,
        color: rgb(0.4, 0.4, 0.4),
      });
      page.drawText(runRight, {
        x: right - font.widthOfTextAtSize(runRight, fontSize),
        y: topY,
        size: fontSize,
        font,
        color: rgb(0.4, 0.4, 0.4),
      });
      page.drawLine({
        start: { x: left, y: topY - 4 },
        end: { x: right, y: topY - 4 },
        thickness: 0.4,
        color: rgb(0.75, 0.75, 0.75),
      });
    }

    page.drawLine({
      start: { x: left, y: bottom + lineGap * 2 + 4 },
      end: { x: right, y: bottom + lineGap * 2 + 4 },
      thickness: 0.4,
      color: rgb(0.75, 0.75, 0.75),
    });

    page.drawText(line1, {
      x: left,
      y: bottom + lineGap,
      size: fontSize,
      font,
      color: rgb(0.35, 0.35, 0.35),
    });
    page.drawText(line2, {
      x: left,
      y: bottom,
      size: fontSize,
      font,
      color: rgb(0.35, 0.35, 0.35),
    });

    const pageLabel = `Seite ${i + 1} / ${total}`;
    const domainW = fontBold.widthOfTextAtSize(domain, fontSize);
    const pageW = font.widthOfTextAtSize(pageLabel, fontSize);

    page.drawText(domain, {
      x: right - Math.max(domainW, pageW),
      y: bottom + lineGap,
      size: fontSize,
      font: fontBold,
      color: rgb(0.1, 0.1, 0.1),
    });
    page.drawText(pageLabel, {
      x: right - pageW,
      y: bottom,
      size: fontSize,
      font,
      color: rgb(0.5, 0.5, 0.5),
    });
  }

  return Buffer.from(await doc.save());
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));

  if (!positional[0]) {
    console.error(
      "Usage: node render-angebot-pdf.mjs <input.html> [output.pdf] [--offer FUN-…] [--client \"Name\"]",
    );
    process.exit(1);
  }

  const input = resolvePath(positional[0]);
  const output = resolvePath(
    positional[1] || basename(input, ".html") + ".pdf",
  );

  await access(input);
  const html = await readFile(input, "utf8");
  const meta = extractMeta(html);
  const offerId = flags.offer || meta.offer;
  const clientName = flags.client || meta.client;

  if (!offerId) {
    console.warn("Hinweis: keine Offer-ID gefunden — Fußzeile ohne FUN-Nummer.");
  }
  if (!clientName) {
    console.warn("Hinweis: kein Kundenname gefunden — Laufzeile fällt auf „funity“ zurück.");
  }

  const base = await renderBasePdf(input);
  const stamped = await stampFooter(base, { offerId, clientName });
  await writeFile(output, stamped);
  console.log(`PDF geschrieben: ${output}`);
  if (offerId) console.log(`  Offer:  ${offerId}`);
  if (clientName) console.log(`  Client: ${clientName}`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
