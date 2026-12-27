# 3D-Ansicht

Zeigt Systeme unter Last: Verformung, Spannungen, Schnittgrössen und einen frei
verschiebbaren Schnitt. Direktlink: `#3d`, einzelne Karte: `#3d-torsion`.

| Datei | Aufgabe |
|---|---|
| `web/static/solver_space.js` | räumlicher Balkenlöser, liefert auch Verschiebungen; Knicklasten |
| `web/static/cards_3d.js` | Testkarten mit Handformeln; Prüfungsaufgaben aus `fixtures.json` |
| `web/static/scene_3d.js` | Zeichnung mit three.js, rechnet selbst keine Mechanik |
| `web/static/lab_3d.js`, `lab_3d.css` | Bedienung und Kontrolltabelle |

three.js wird erst beim Öffnen der Ansicht geladen, die übrige Seite bleibt gleich schnell.

## Modell aus dem Builder

«In 3D simulieren» (`App.simulateBuilder` in `app.js`) macht aus dem Builder-Zustand mit
`cardFromBuilder` eine Karte. Der Builder bleibt dabei erhalten, «← Builder» führt zurück.
Lasten ⊗/⊙ wirken in 3D wirklich aus der Ebene; der Builder rechnet sie als senkrechte
Last in der Ebene. Dafür müssen alle Knoten verschweisst sein.

## Wie geprüft wird

`node --test tests_static/space3d.test.js` vergleicht die Testkarten mit Handformeln
und jede Prüfungsaufgabe mit dem 2D-Löser und dem Gleichgewicht. Zusätzlich muss die
gezeichnete Biegelinie zu den Schnittgrössen passen (M = EI·θ′ usw.). Die Tests laufen
im CI vor jedem Deploy; dieselben Kontrollen stehen im Browser neben der Animation.

Neue Prüfungsaufgaben erscheinen automatisch in 3D. Eine neue Testkarte ist ein Eintrag
in `CARDS` mit `model` und `checks`.

## three.js aktualisieren

`web/static/vendor/three-0.187.0.min.js` enthält nur die benutzten Teile. In einem
Ordner **ausserhalb** des Repos (kein `npm install` hier, siehe `statischer-betrieb.md`):

```bash
npm i three@0.187.0 esbuild
cat > entry.js <<'EOF'
export { WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, LineSegments, BufferGeometry, BufferAttribute,
  MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial, LineDashedMaterial, BoxGeometry, CylinderGeometry,
  ConeGeometry, SphereGeometry, TorusGeometry, HemisphereLight, DirectionalLight, GridHelper, Vector3, 
  Color, DoubleSide } from 'three';
export { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
EOF
npx esbuild entry.js --bundle --minify --format=esm --legal-comments=eof --outfile=three.min.js
```
