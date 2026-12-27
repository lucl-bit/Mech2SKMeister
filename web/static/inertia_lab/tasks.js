'use strict';

// Inertia Lab: eigene Übungsaufgaben und Zufallsquerschnitte.
// Aufbau einer Aufgabe: siehe exam_tasks.js. Ohne `dims` zeichnet drawing.js die
// Bemassung aus den Kanten der Teile.
// level 0 = Einstieg, 1 = einfach, 2 = Prüfungsniveau, 3 = schwierig
(function () {

const R2 = Math.SQRT2, R3 = Math.sqrt(3);
const rect = (b, h, cy, cz, sign) => ({ type: 'rect', b, h, cy, cz, sign: sign || 1 });
const tri = (b, h, cy, cz, orient, sign) => ({ type: 'triangle', b, h, cy, cz, orient, sign: sign || 1 });
const circle = (r, cy, cz, sign) => ({ type: 'circle', r, cy, cz, sign: sign || 1 });
const strip = (L, h, dir, cy, cz) => ({ type: 'strip', L, h, dir, cy, cz, sign: 1 });

const TASKS = [
  // ===== Einstieg =====
  { id: 'rect-2x2', title: 'Quadrat', level: 0, parts: [rect(2, 2, 0, 0)] },
  {
    id: 'two-rects', title: 'Zwei Gurte', level: 0,
    text: 'Der Querschnitt besteht aus zwei starr verbundenen Gurten. Der dünne Steg dazwischen wird vernachlässigt.',
    parts: [rect(2, 1, 0, 1), rect(2, 1, 0, -1)],
  },
  { id: 'triangle', title: 'Dreieck', level: 1, parts: [tri(2, 3, 0, 0, 'up')] },
  {
    id: 'box', title: 'Hohlkasten', level: 1,
    parts: [rect(3, 4, 0, 0), rect(2, 3, 0, 0, -1)],
    dims: [
      ['h', -1.5, 1.5, -2, -24, '3a'], ['v', -2, 2, -1.5, -24, '4a'],
      ['h', -1, 1, 0, 0, '2a', 0.78], ['v', -1.5, 1.5, 0, 0, '3a', 0.78],
    ],
  },
  { id: 'plus-cross', title: 'Kreuzquerschnitt', level: 1, parts: [rect(1, 3, 0, 0), rect(1, 1, -1, 0), rect(1, 1, 1, 0)] },
  { id: 'I-y', title: 'Doppel-T-Profil um die y-Achse', level: 1, parts: [rect(3, 1, 0, 1.5), rect(1, 2, 0, 0), rect(3, 1, 0, -1.5)] },
  { id: 'I-z', title: 'Doppel-T-Profil um die z-Achse', level: 1, about: 'z', parts: [rect(1, 3, -1.5, 0), rect(2, 1, 0, 0), rect(1, 3, 1.5, 0)] },

  // ===== Schwerpunkt nicht in der Mitte =====
  { id: 'T-profile', title: 'T-Profil', level: 2, parts: [rect(3, 1, 0, 0.6), rect(1, 2, 0, -0.9)] },
  { id: 'U-y', title: 'U-Profil um die y-Achse', level: 2, parts: [rect(4, 1, 0, -0.75), rect(1, 2, -1.5, 0.75), rect(1, 2, 1.5, 0.75)] },
  { id: 'U-z', title: 'U-Profil um die z-Achse', level: 2, about: 'z', parts: [rect(1, 4, 0.75, 0), rect(2, 1, -0.75, 1.5), rect(2, 1, -0.75, -1.5)] },
  { id: 'L-y', title: 'Winkelprofil', level: 2, parts: [rect(1, 4, -0.5, 0.5), rect(2, 1, 1, -1)] },
  {
    id: 'C-y', title: 'C-Profil', level: 2, parts: [rect(3, 4, 0.25, 0), rect(2, 2, 0.75, 0, -1)],
    note: 'Rechne das volle Rechteck 3a × 4a und zieh den Ausschnitt rechts ab.',
    outline: [[-1.25, -2], [1.75, -2], [1.75, -1], [-0.25, -1], [-0.25, 1], [1.75, 1], [1.75, 2], [-1.25, 2]],
  },

  // ===== Prüfungsniveau =====
  { id: 'Z-y', title: 'Z-Profil', level: 2, parts: [rect(1, 4, 0, 0), rect(2, 1, 1.5, 1.5), rect(2, 1, -1.5, -1.5)] },
  { id: 'spikes', title: 'Rechteck mit zwei Spitzen', level: 2, parts: [rect(4, 1, 0, 0), tri(1, 0.5, 0, 2 / 3, 'up'), tri(1, 0.5, 0, -2 / 3, 'down')] },
  { id: 'two-holes', title: 'Rechteck mit zwei Ausschnitten', level: 2, parts: [rect(2, 4, 0, 0), rect(1, 1, 0, 1, -1), rect(1, 1, 0, -1, -1)] },
  {
    id: 'ring', title: 'Kreisring', level: 1, parts: [circle(2, 0, 0), circle(1, 0, 0, -1)],
    dims: [['r', 0, 0, 40, 2, '2a', 0.76], ['r', 0, 0, 215, 1, 'a']],
  },
  {
    id: 'two-rods', title: 'Zwei verschweisste Rundstäbe', level: 2, parts: [circle(1, 0, 1), circle(1, 0, -1)],
    dims: [['r', 0, 1, 35, 1, 'a'], ['r', 0, -1, -35, 1, 'a']],
  },
  {
    id: 'square-in-circle', title: 'Kreis mit quadratischem Loch', level: 2,
    parts: [circle(2, 0, 0), rect(2, 2, 0, 0, -1)],
    dims: [['r', 0, 0, 55, 2, '2a', 0.8], ['h', -1, 1, -1, 14, '2a'], ['v', -1, 1, -1, 14, '2a']],
  },
  {
    id: 'rhombus-hole', title: 'Raute mit Ausschnitt', level: 2,
    parts: [tri(4, 2, 0, 2 / 3, 'up'), tri(4, 2, 0, -2 / 3, 'down'), rect(1, 1, 0, 0, -1)],
    dims: [
      ['h', -2, 2, -2, -20, '4a'], ['v', -2, 2, -2, -20, '4a'],
      ['h', -0.5, 0.5, -0.5, -12, 'a'], ['v', -0.5, 0.5, -0.5, -12, 'a'],
    ],
  },
  {
    id: 'hexagon', title: 'Regelmässiges Sechseck', level: 3,
    text: 'Gegeben sei ein regelmässiges Sechseck mit der Seitenlänge <i>a</i>.',
    parts: [rect(1, R3, 0, 0), tri(0.5, R3, 0.5 + 0.5 / 3, 0, 'right'), tri(0.5, R3, -0.5 - 0.5 / 3, 0, 'left')],
    dims: [
      ['h', -1, -0.5, -R3 / 2, -22, 'a/2'], ['h', -0.5, 0.5, -R3 / 2, -22, 'a'], ['h', 0.5, 1, -R3 / 2, -22, 'a/2'],
      ['v', -R3 / 2, R3 / 2, -1, -22, '√3a'],
    ],
  },
  {
    id: 'tilted-45', title: 'Rechteck um 45° gedreht', level: 3,
    text: 'Das dargestellte Rechteck (Breite 2<i>a</i>, Höhe <i>a</i>) ist um 45° gegen die y-Achse geneigt.',
    parts: [{ type: 'tilted', b: 2, h: 1, angle: 45, cy: 0, cz: 0, sign: 1 }],
    axes: { right: 'y', up: 'z', extra: [[45, ''], [135, '']] },
    dims: [
      ['l', -0.5 / R2, -1.5 / R2, 1.5 / R2, 0.5 / R2, 20, '2a'], ['l', -0.5 / R2, -1.5 / R2, -1.5 / R2, -0.5 / R2, 20, 'a'],
      ['arc', 0, 0, 1.25, 0, 45, '45°'],
    ],
  },
  {
    id: 'thin-x', title: 'Dünnwandiges Kreuz', level: 3,
    text: 'Der dargestellte dünnwandige Querschnitt (<i>t</i> ≪ <i>a</i>) besteht aus zwei gekreuzten Streifen (Dicke <i>t</i>, Länge 2√2<i>a</i>).',
    parts: [strip(2 * R2, 2, 1, 0, 0), strip(2 * R2, 2, -1, 0, 0)],
    units: { along: 'a', perp: 'a', A: 'ta', I: 'ta³' }, fill: '#111111', plain: true,
    dims: [
      ['h', -1, 0, -1, -22, 'a'], ['h', 0, 1, -1, -22, 'a'], ['v', 0, 1, -1, -20, 'a'], ['v', -1, 0, -1, -20, 'a'],
      ['t', 0.72, 0.5, 't'],
    ],
  },
  {
    id: 'parabola', title: 'Querschnitt mit Parabelrand', level: 3,
    text: 'Gegeben sei ein Vollquerschnitt der Höhe 2<i>h</i>, dessen Breite <i>b</i> als Funktion der z-Koordinate gegeben ist: <span class="inertia-eq"><i>b</i> = <i>b</i><sub>0</sub> [1 − (<i>z</i>/<i>h</i>)<sup>2</sup>]</span>',
    parts: [{ type: 'lens', n: 2, cy: 0, cz: 0, sign: 1 }],
    units: { along: 'b₀', perp: 'h', A: 'b₀h', I: 'b₀h³' }, stretch: 1.45,
    dims: [['v', 0, 1, -0.725, -18, 'h'], ['v', -1, 0, -0.725, -18, 'h'], ['h', -0.725, 0.725, -1, -20, 'b₀']],
  },
];

// Fehlende Angaben ergänzen: y nach rechts, z nach oben, gefragt ist I_y oder I_z
function complete(task) {
  const axis = task.about || 'y';
  const base = `Man bestimme das Flächenträgheitsmoment <i>I<sub>${axis}</sub></i> für den dargestellten Querschnitt. Welche der vorgeschlagenen Antworten ist die beste Näherung?`;
  return Object.assign({ source: 'own', axis, symbol: axis, turn: axis === 'y' ? 0 : -90, axes: { right: 'y', up: 'z' } },
    task, { text: task.text ? `${task.text} ${base}` : base });
}

// ===== Zufallsquerschnitte =====
// Doppelt symmetrisch, der Schwerpunkt liegt also im Ursprung. Alle Anbauten
// teilen eine Kante mit dem Grundrechteck, Ausschnitte erreichen den Rand nicht.
const pickFrom = (list) => list[Math.floor(Math.random() * list.length)];

function generateInertiaChallenge() {
  const bw = pickFrom([2, 3, 4]), bh = pickFrom([2, 3, 4]);
  const kinds = {
    flange() {
      const h = pickFrom([bh - 1, bh + 1]);
      return [rect(bw, bh, 0, 0), rect(1, h, bw / 2 + 0.5, 0), rect(1, h, -bw / 2 - 0.5, 0)];
    },
    spikes() {
      const b = pickFrom([1, 2]), h = pickFrom([0.5, 1, 1.5]);
      return [rect(bw, bh, 0, 0), tri(b, h, 0, bh / 2 + h / 3, 'up'), tri(b, h, 0, -bh / 2 - h / 3, 'down')];
    },
    window() {
      return [rect(bw + 1, bh + 1, 0, 0), rect(bw - 1, bh - 1, 0, 0, -1)];
    },
    profile() {
      return [rect(bw + 1, 1, 0, bh / 2 + 0.5), rect(1, bh, 0, 0), rect(bw + 1, 1, 0, -bh / 2 - 0.5)];
    },
    ladder() {
      const w = bw + 1, d = pickFrom([1, 1.5]);
      return [rect(w, 2 * d + 2, 0, 0), rect(w - 1, 1, 0, d, -1), rect(w - 1, 1, 0, -d, -1)];
    },
  };
  const kind = pickFrom(Object.keys(kinds));
  return complete({
    id: 'random', title: 'Zufallsquerschnitt', level: 2, parts: kinds[kind](), about: pickFrom(['y', 'z']),
  });
}

window.InertiaTasks = window.InertiaExamTasks.concat(TASKS.map(complete));
window.generateInertiaChallenge = generateInertiaChallenge;
})();
