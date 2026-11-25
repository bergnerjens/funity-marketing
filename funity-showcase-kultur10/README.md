# Funity Showcase · Kultur10

HyperFrames-Video (16:9, ~40s): Case Study für **Kultur10** — Neustart → Vorher/Nachher → Redaktion → CTA.

**Instagram / Hochformat (9:16):** siehe `../funity-showcase-kultur10-portrait/` (eigene Preview/Render, gleiche Assets) oder hier `index-portrait.html` + `npm run render:portrait`.

Gerenderte MP4s (z. B. unter `renders/`) liegen **nicht** in Git. Source-Assets unter `assets/` schon.

## Story

1. Funity Opener  
2. Kultur10 Story Card  
3. Kontext: Website brauchte einen Neustart  
4. Vorher (kultur10.de)  
5. Nachher Reveal (modernisierte Site)  
6. Listing / Programm  
7. Neues Redaktionserlebnis  
8. Why + CTA  

## Scroll-Footage neu capturen

```bash
npm install playwright@1.49.1 --no-save
PLAYWRIGHT_BROWSERS_PATH="$HOME/Library/Caches/ms-playwright" node scripts/capture-scrolls.mjs
# ggf. danach Assets mit ffmpeg trimmen (siehe letzte Capture-Session)
```

## Befehle

Im Ordner `funity-showcase-kultur10/` (Landscape):

```bash
npm run check
npm run dev
npm run render
```

Portrait (Instagram) — empfohlen über das Nebenprojekt:

```bash
cd ../funity-showcase-kultur10-portrait
npm run check
npm run dev
npm run render
```

Oder aus diesem Ordner ohne Preview: `npm run render:portrait`
