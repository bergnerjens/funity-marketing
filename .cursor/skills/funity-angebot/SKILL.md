---
name: funity-angebot
description: >-
  Erstellt und rendert funity-Kundenangebote als HTML und PDF (FUN-Nummern,
  Briefkopf, Fußzeile). Nutzen bei Angebot, Offer, PDF-Angebot, FUN-…,
  Kundenangebot schreiben oder Angebots-PDF erzeugen.
---

# funity-Angebot

Werkzeugkette im Repo `funity-marketing` unter `angebote/`.

## Nummernschema

`FUN-JJJJ-<Kunde>-NN`

- `JJJJ` = Jahr
- `<Kunde>` = kurzes Kürzel (z. B. `KA` für Kap Arkona)
- `NN` = laufende Nummer zweistellig

Beispiel: `FUN-2026-KA-01`

## Workflow

1. **Vorlage kopieren**  
   `angebote/template-angebot.html` → `angebote/<kunde>/<FUN-…>.html`  
   (Ordner pro Kunde anlegen, falls nötig.)

2. **HTML füllen**  
   - `data-offer` und `data-client` am `<html>`-Tag setzen (PDF-Fußzeile/Laufzeile).  
   - `<title>`, `.meta`, `h1`, `.subtitle`, Auftraggeber-Block, Leistungen, Preise, Fristen.  
   - Sprache: Deutsch. Anbieter immer funity (Jens Bergner, kontakt@funity.de, funity.io).  
   - Layout/CSS der Vorlage beibehalten (`.sheet`, Tabellen, `.scope`, `.sign`).  
   - SVG-Logo nicht durch PNG ersetzen (PDF braucht keine Asset-Pfade).

3. **PDF rendern**

```bash
cd angebote
npm install
node render-angebot-pdf.mjs <pfad/zum.html> [ausgabe.pdf] --offer FUN-… --client "Kundenname"
```

Ohne `--offer` / `--client` liest das Skript `data-offer` / `data-client`, sonst Title/Meta/Subtitle.

4. **Voraussetzungen**  
   - Chrome oder Chromium lokal (`CHROME_PATH` falls nicht Standard-Pfad).  
   - Keine Chrome Header/Footer-API — Ränder via CSS `@page`, Stempel via `pdf-lib`.

## Fußzeile (fix)

Gestempelt auf jede Seite:

- `FUN-… · funity · Jens Bergner · Poloweg 4 · 85131 Pollenfeld`
- `kontakt@funity.de` · rechts `funity.io` + Seitenzahl
- Ab Seite 2 oben: Laufzeile Offer-ID links, Kundenname rechts

## Inhaltliche Leitplanken

- Beträge netto + MwSt.-Hinweis.
- Klare Trennung: Paket vs. Option vs. Wartung.
- Mitwirkung des Auftraggebers und „Nicht enthalten“ explizit nennen.
- Zahlungsplan typisch 40 % Beauftragung / 60 % Go-Live; Wartung monatlich ab Go-Live.
