# Funity Showcase · Aktivoo

HyperFrames-Video (16:9, ~40s): Case Study für **Aktivoo** — Problem → Native App → Web-App → Why → CTA.

Gerenderte MP4s liegen **nicht** in Git (`*.mp4` ist im Repo-Root geignoret). Source + Assets schon.

## Voraussetzungen

- Node.js (für `npx hyperframes`)
- Optional: [HyperFrames Desktop](https://hyperframes.studio/studio/download) für Preview/Edit

## Befehle

Im Ordner `funity-showcase-aktivoo/`:

```bash
npm run check    # Lint / Layout / Motion
npm run dev      # Preview (blockiert bis Abbruch)
npm run render   # MP4 → out/funity-showcase-aktivoo.mp4
```

CLI-Version ist in `package.json` gepinnt (`hyperframes@0.9.85`), damit Renders reproduzierbar bleiben.

Nach dem Render optional kopieren:

```bash
cp out/funity-showcase-aktivoo.mp4 ../videos/funity-showcase-aktivoo.mp4
```

## Struktur

| Pfad | Inhalt |
| --- | --- |
| `index.html` | Timeline / Montage |
| `compositions/` | Szenen (Opener, Story-Card, Problem, App, Web-App, Why, CTA, …) |
| `assets/` | Bilder, Audio-Bett, Logos |
| `out/` | lokaler Render-Output (nicht committen) |

## Audio

`assets/audio/bed.mp3` — Bett für die volle Länge. Attribution: siehe `assets/audio/bed.CREDIT.txt` falls vorhanden.
