# Mech2 Beanspruchungsmeister

Lernseite für Mechanik II, statisch auf GitHub Pages:
https://lucl-bit.github.io/Mech2SKMeister/ (Deploy bei jedem Push auf `main`,
nach erfolgreichen Tests). Vanilla JavaScript mit Canvas, kein Framework, kein
Build-Schritt, keine npm-Pakete. Python ist die Referenz für die Mechanik.

Befehle für Start und Tests: siehe `README.md`.

## Regeln

- Nach jeder Änderung an Prüfungsaufgaben, Generatoren oder Lösern
  `python3 tools/build_static.py` laufen lassen und `web/data/` sowie
  `tests_static/golden.json` mitcommitten. Sonst schlägt das CI fehl.
- `web/data/` nie von Hand bearbeiten. Prüfungsaufgaben stehen nur in
  `schnittkraft_trainer/data/exam_fixtures.json`.
- Löser gibt es doppelt (Python und JavaScript). Beide zusammen ändern,
  `tests_static/solver.test.js` vergleicht sie.
- `mechanics/` und `model/` enthalten nur Rechnung, keine Oberfläche.
- Lagersymbole nur mit `DrawUtils.drawSupport` zeichnen, nie eigene Varianten bauen.
- The Basics, Speed Run und Inertia Lab sehen aus wie die Prüfungsblätter (weiss, schwarze
  Tusche, Antworttabelle). Vorlagen: `schnittkraft_trainer/exams/`.

## Frontend (`web/static/`)

Klassische Skripte ohne Module, die Reihenfolge steht in `index.html`.

| Datei / Ordner | Aufgabe |
|---|---|
| `app.js` | wechselt zwischen den Ansichten |
| `theme.js`, `draw_utils.js` | Farben, gemeinsame Zeichenhelfer (Lager, Pfeile) |
| `api_local.js` | beantwortet `/api/...` im Browser, wenn kein Server läuft |
| `solver_*.js` | Löser für Fachwerk und Rahmen |
| `diagram_game/` | Modi The Basics und Speed Run |
| `frame_challenge/` | Modus Fachwerk Profi |
| `truss_builder/` | Modus Fachwerk bauen |
| `inertia_lab/` | Modus Inertia Lab |
| `tutor.js` | Tipps und Lösungsweg in Fachwerk Profi |
| `settings.js`, `scoreboard.js` | Prüfungsdatenbank, Bestenliste |

In den Modus-Ordnern definiert die erste Datei (`game.js`, `builder.js` bzw.
`lab.js`) die Klasse mit Zustand und Ablauf. Die übrigen Dateien ergänzen
Methoden mit `Object.assign(Klasse.prototype, { ... })` nach Aufgabe: `input.js`
für Bedienung, `drawing.js` für Zeichnen usw. Neue Dateien in `index.html`
eintragen.

Im `inertia_lab/` stehen Prüfungsaufgaben in `exam_tasks.js` (dort ist auch der
Aufbau einer Aufgabe beschrieben), eigene in `tasks.js`. Rechnung ohne Oberfläche:
`geometry.js` und `fields.js`, geprüft von `tests_static/inertia_verify.js`. Neue
Prüfungsaufgaben dort in `EXAM_KEY` eintragen.

## Python (`schnittkraft_trainer/`)

- `model/`: Balken, Lager, Lasten
- `mechanics/`: Löser und Vorzeichenkonvention
- `game/`: Aufgabengeneratoren (`diagram_challenges.py`, `truss_generator.py`)
- `data/`: Prüfungsdatenbank, Vorzeichenkonventionen
- `tools/exam_truss_extractor.py`: liest Systeme aus Prüfungs-PDFs

## Konventionen

- x nach rechts, y nach unten, z in die Ebene hinein
- Stabkraft N: Zug positiv, Druck negativ
- Kurs-Vorzeichen für M: siehe `docs/vorzeichen-audit.md`
- Aufgabennummern in `challenges.json`: 1–10 Balken, 11–20 Fachwerk

Weiteres zum Betrieb: `docs/statischer-betrieb.md`.
