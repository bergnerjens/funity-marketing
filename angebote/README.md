# funity-Angebote

HTML-Vorlage + PDF-Renderer für Kundenangebote.

## Setup

```bash
cd angebote
npm install
```

Benötigt Chrome/Chromium. Optional: `export CHROME_PATH=/pfad/zu/chrome`

## Neues Angebot

1. `template-angebot.html` nach `<kunde>/FUN-JJJJ-XX-NN.html` kopieren
2. Inhalt + `data-offer` / `data-client` am `<html>` setzen
3. PDF erzeugen:

```bash
node render-angebot-pdf.mjs kunde/FUN-2026-XX-01.html \
  --offer FUN-2026-XX-01 \
  --client "Kundenname GmbH"
```

Ausgabe standardmäßig neben der HTML-Datei als `.pdf`.

## Skill

Agent-Workflow: [`.cursor/skills/funity-angebot/SKILL.md`](../.cursor/skills/funity-angebot/SKILL.md)
