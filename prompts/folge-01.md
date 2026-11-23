# Folge 1 — Die verschwundene Akte

Instagram Reels **9:16**. Drei Akte: **Vorspann → Mittelteil → Abspann**.

## Gate

1. Keyframe(s) erzeugen → **STOP, User-Freigabe**
2. Video-**Draft** mit **`google/veo-3.1-fast`** (Lite)
3. Prompt ggf. nachschärfen, Draft wiederholen
4. Erst nach Freigabe optional teures Modell (`google/veo-3.1`)

## Modelle

| Zweck | Modell |
| --- | --- |
| Keyframes | `black-forest-labs/flux-2-pro` · 9:16 |
| Video Draft | `google/veo-3.1-fast` · 9:16 · 8s · `generate_audio: true` |
| Video Final (nur nach OK) | `google/veo-3.1` |

Token: `REPLICATE_API_TOKEN` aus `CSVS/backend/.env`.

## Charaktere (locked)

- **Wilhelm von Wiesel:** teal Wiesel, Anzug, **kein Monokel** (Model rendert es defekt). Ref: `charaktere/3d/wilhelm_3d_nomonocle.png`
- **Finn:** junger **Otter** (braun, cremefarbene Brust), Teal-Pulli, Jeans, Tablet. Ref: `charaktere/3d/finn_otter_3d.png`
- **Nicht:** Fuchs (Hall-Assoziation), Waschbär (verworfen)

## Staging

- Wilhelm **hinter** dem Schreibtisch
- Finn **vor** dem Schreibtisch (oder Close-up nur Finn im App-Shot)
- App-UI: schlichte **Mitarbeiterkartei / Digitale Akte** — kein Sci-Fi-Dashboard
- Wort **„Funity“** nicht in Vorspann/Mittelteil

## Dialog (DE)

| Shot | Sprecher | Text |
| --- | --- | --- |
| Intro | Wilhelm | Von Wiesel und Partner. Seit 1873. Fast unverändert. |
| Suche | Wilhelm | Die Müller-Akte! Die muss hier irgendwo sein! |
| Suche | Wilhelm | Eine ordentliche Akte hat noch jeden Fall gelöst! |
| App | Finn | Oder wir machen's einfach digital. |
| App | Finn | Hier. Die Müller-Akte. In drei Sekunden. |
| Betrug | Wilhelm | Das… das ist Betrug am Handwerk! |

Finn in Suche: sichtbar, **stumm**.

## Video-Prompts (3D Mittelteil)

Stil-Präfix:

```
Cinematic Instagram 9:16 COLOR Pixar-quality 3D. Keep EXACTLY the start-frame camera and characters.
Spoken German audio only — NO subtitles, NO captions, NO on-screen text, NO logos. Never say Funity.
```

### App / Mitarbeitersuche (8s) — nur Finn spricht — FREIGEGEBEN (Draft Fast)

`videos/3d/hauptteil_app_draft.mp4` — Tablet-Orientierung akzeptiert.

### Betrug / Aha (6–8s) — nur Wilhelm spricht

Keyframe: Wilhelm hinterm Schreibtisch, schockiert/empört (Mund offen ok); Finn Otter vorne mit Tablet, **Mund zu**, ruhig.

**Speaker-Lock (hart):**
- Nur Wilhelm sagt die Betrug-Zeile
- Finn Otter die ganze Zeit stumm, Mund geschlossen
- Kein „digital“, keine Finn-Zeilen in diesem Shot

```
[Stil-Präfix]. Punchline reaction shot.
Wilhelm = teal weasel BEHIND the desk in suit — NO monocle, NO glasses. Shocked / outraged comedy face.
Finn = brown OTTER in teal sweater IN FRONT holding tablet — mouth CLOSED the entire shot, silent listener. NOT a fox.
ONLY Wilhelm speaks, one clear German line after a brief silent beat:
"Das… das ist Betrug am Handwerk!"
Finn does NOT speak. Finn does NOT open his mouth. No second voice. No digital words.
Hold Wilhelm's reaction. Soft office ambience only under his line.
```

Negative: `Finn speaking, otter speaking, second speaker, digital, app, Wilhelm saying Finn lines, fox, raccoon, monocle, glasses, subtitles, captions, on-screen text`

## Assets

| Datei | Status |
| --- | --- |
| `videos/3d/hauptteil_suche.mp4` | Otter + Wilhelm ohne Monokel |
| `videos/3d/hauptteil_app_draft.mp4` | freigegeben (Fast) |
| `videos/3d/hauptteil_betrug_draft.mp4` | Draft Fast |
| `videos/outro_color.mp4` | Brand-Abspann |
