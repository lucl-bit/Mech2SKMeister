# Mech2 Beanspruchungsmeister

Lernseite für Mechanik II: N-, Q- und M-Verläufe erkennen und zeichnen,
Fachwerke berechnen, Flächenträgheitsmomente üben.

**Live:** https://lucl-bit.github.io/Mech2SKMeister/

## Lokal starten

```bash
pip install -r requirements.txt
python3 server.py        # http://localhost:5001
```

Nur ansehen geht auch ohne Python-Backend: `python3 -m http.server -d web`.

## Tests

```bash
python3 -m unittest discover -s schnittkraft_trainer/tests -t .
node --test tests_static/solver.test.js
node tests_static/inertia_verify.js
python3 tools/check_golden.py
```

## Wo liegt was?

| Ordner | Inhalt |
|---|---|
| `web/` | die veröffentlichte Seite (HTML, CSS, JavaScript, vorgenerierte Daten) |
| `schnittkraft_trainer/` | Python: Referenz-Löser, Aufgabengenerator, Prüfungsdatenbank |
| `server.py` | lokaler Server, nötig zum Bearbeiten der Prüfungsdatenbank |
| `tools/` | baut die Daten unter `web/data/` |
| `tests_static/` | Tests für den JavaScript-Teil |
| `docs/` | Hintergrund zu Betrieb und Vorzeichen |

Ausführlicher Aufbau und Arbeitsregeln: [CLAUDE.md](CLAUDE.md).
