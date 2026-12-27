'use strict';

// Inertia-Lab Aufgaben.
//
// Jede Aufgabe ist eine doppelt-symmetrische Zerlegung um die globale y- und
// z-Achse (Bezugsachse = Gesamtschwerpunkt). Teile sind eines von:
//   { type:'rect',     b, h, cy, cz, sign:+1|-1 }   // b = Breite in y, h = Höhe in z
//   { type:'triangle', b, h, cy, cz, sign, orient } // orient: 'up'|'down'|'left'|'right' (Spitze zeigt wohin)
//   { type:'circle',   r,    cy, cz, sign }
//
// b, h, r, cy, cz sind Vielfache der Einheitenlänge `a`. Eigenträgheitsmomente
// (y horizontal, z vertikal, I_y = Integral z^2 dA wie in den Prüfungen):
//   Rechteck:   I_y = b*h^3/12
//   Dreieck:    I_y = b*h^3/36 (Grundseite parallel zu y), b*h^3/48 (parallel zu z)
//   Kreis:      I_y = pi*r^4/4
// Wir berechnen hier I_y, gefragt: "Trägheitsmoment um die y-Achse" =
//   I_y = sum sign_i * ( I_y_eigen_i + cz_i^2 * A_i ).

const InertiaMath = (function () {
  function partArea(p) {
    if (p.type === 'rect') return p.b * p.h;
    if (p.type === 'triangle') return 0.5 * p.b * p.h;
    if (p.type === 'circle') return Math.PI * p.r * p.r;
    return 0;
  }
  // Eigenträgheitsmoment um horizontale Achse (Steiner-frei) durch eigenen Schwerpunkt.
  function partIyOwn(p) {
    if (p.type === 'rect') return (p.b * Math.pow(p.h, 3)) / 12;
    if (p.type === 'triangle') {
      // orient 'up'/'down': Basis horizontal → I_y = b·h³/36
      // orient 'right'/'left': Basis vertikal, h = z-Ausdehnung → I_y = b·h³/48
      if (p.orient === 'right' || p.orient === 'left') {
        return (p.b * Math.pow(p.h, 3)) / 48;
      }
      return (p.b * Math.pow(p.h, 3)) / 36;
    }
    if (p.type === 'circle') return (Math.PI * Math.pow(p.r, 4)) / 4;
    return 0;
  }
  function partContribIy(p) {
    const A = partArea(p);
    const Iown = partIyOwn(p);
    const steiner = p.cz * p.cz * A;
    return p.sign * (Iown + steiner);
  }
  function totalIy(parts) {
    let s = 0;
    for (const p of parts) s += partContribIy(p);
    return s;
  }
  // Eckpunkte [[y, z], ...] eines Teils; Kreis: null.
  function partVertices(p) {
    if (p.type === 'rect') {
      const y0 = p.cy - p.b / 2, y1 = p.cy + p.b / 2;
      const z0 = p.cz - p.h / 2, z1 = p.cz + p.h / 2;
      return [[y0, z0], [y1, z0], [y1, z1], [y0, z1]];
    }
    if (p.type === 'triangle') {
      // Der Schwerpunkt liegt 1/3 der Höhe von der Grundseite entfernt.
      const o = p.orient || 'up';
      if (o === 'up' || o === 'down') {
        const s = o === 'up' ? 1 : -1;
        const base = p.cz - s * p.h / 3;
        return [[p.cy - p.b / 2, base], [p.cy + p.b / 2, base], [p.cy, base + s * p.h]];
      }
      const s = o === 'right' ? 1 : -1;
      const base = p.cy - s * p.b / 3;
      return [[base, p.cz - p.h / 2], [base, p.cz + p.h / 2], [base + s * p.b, p.cz]];
    }
    return null;
  }
  function partExtents(p) {
    if (p.type === 'circle') {
      return { minY: p.cy - p.r, maxY: p.cy + p.r, minZ: p.cz - p.r, maxZ: p.cz + p.r };
    }
    const v = partVertices(p), ys = v.map((q) => q[0]), zs = v.map((q) => q[1]);
    return { minY: Math.min(...ys), maxY: Math.max(...ys), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
  }
  // Wert als gekürzter Bruch (Nenner bis 48), sonst mit drei Nachkommastellen.
  function formatIaPow4(value) {
    for (let den = 1; den <= 48; den++) {
      const num = Math.round(value * den);
      if (Math.abs(num / den - value) < 1e-6) return (den === 1 ? num : num + '/' + den) + ' a⁴';
    }
    return Number(value.toFixed(3)) + ' a⁴';
  }
  return { partArea, partIyOwn, partContribIy, totalIy, partVertices, partExtents, formatIaPow4 };
})();

// ---------- Statische Aufgaben (aus den Altprüfungen + handgemachte) ----------

const InertiaFixtures = [
  // Einfaches Rechteck — Einstieg
  {
    id: 'rect-2x2',
    title: 'Rechteck 2a × 2a',
    level: 'easy',
    parts: [
      { type: 'rect', b: 2, h: 2, cy: 0, cz: 0, sign: +1 },
    ],
    outline: rectOutline(2, 2, 0, 0),
  },
  // Zwei gestapelte Rechtecke — Steiner-Drill
  {
    id: 'two-rects',
    title: 'Zwei Rechtecke übereinander',
    level: 'easy',
    parts: [
      { type: 'rect', b: 2, h: 1, cy: 0, cz: +1, sign: +1 },
      { type: 'rect', b: 2, h: 1, cy: 0, cz: -1, sign: +1 },
    ],
    outline: rectOutline(2, 2, 0, 0),
  },
  // T-Profil
  // Schwerpunkt-Herleitung: A_flansch=3, A_steg=2, z_c=(3·2.5 + 2·1.0)/5 = 1.9 von Steg-Unterkante
  // → cz_flansch = 2.5−1.9 = 0.6 a, cz_steg = 1.0−1.9 = −0.9 a
  {
    id: 'T-profile',
    title: 'T-Profil',
    level: 'mid',
    parts: [
      { type: 'rect', b: 3, h: 1, cy: 0, cz: +0.6, sign: +1 }, // Flansch
      { type: 'rect', b: 1, h: 2, cy: 0, cz: -0.9, sign: +1 }, // Steg
    ],
    outline: tProfileOutline(3, 1, 1, 2),
  },
  // I-Profil (Doppel-T)
  {
    id: 'I-profile',
    title: 'Doppel-T',
    level: 'mid',
    parts: [
      { type: 'rect', b: 3, h: 1, cy: 0, cz: +1.5, sign: +1 },
      { type: 'rect', b: 1, h: 2, cy: 0, cz: 0,    sign: +1 },
      { type: 'rect', b: 3, h: 1, cy: 0, cz: -1.5, sign: +1 },
    ],
    outline: iProfileOutline(3, 1, 1, 2),
  },
  // Kreuz / Plus-Profil
  {
    id: 'plus-cross',
    title: 'Kreuzquerschnitt',
    level: 'mid',
    parts: [
      // Ohne Überlappung zerlegt: Steg in der Mitte, links und rechts ein Arm
      { type: 'rect', b: 1, h: 3, cy: 0,  cz: 0, sign: +1 },
      { type: 'rect', b: 1, h: 1, cy: -1, cz: 0, sign: +1 },
      { type: 'rect', b: 1, h: 1, cy: +1, cz: 0, sign: +1 },
    ],
    outline: plusOutline(3, 1),
  },
  // Sechseck-artig (aus A5)
  {
    id: 'hex-like',
    title: 'Rechteck mit zwei Spitzen (analog A5)',
    level: 'hard',
    parts: [
      { type: 'rect',     b: 4, h: 1,   cy: 0,    cz: 0, sign: +1 },
      { type: 'triangle', b: 1, h: 0.5, cy: 0,    cz: +0.5 + 1/6, sign: +1, orient: 'up'   },
      { type: 'triangle', b: 1, h: 0.5, cy: 0,    cz: -0.5 - 1/6, sign: +1, orient: 'down' },
    ],
    outline: hexLikeOutline(),
  },
  // Sanduhr aus A3 (vereinfacht)
  {
    id: 'hourglass',
    title: 'Sanduhr-Querschnitt (analog A3)',
    level: 'hard',
    parts: [
      // Volles Rechteck 2a × 2a
      { type: 'rect', b: 2, h: 2, cy: 0, cz: 0, sign: +1 },
      // Zwei Dreiecke aus der linken und rechten Seite herausgeschnitten
      // Jedes Dreieck: vertikale Basis 2a (in z), Höhe a/2 (in y).
      // Schwerpunkt eines solchen Dreiecks liegt bei 1/3 der Höhe von der Basis aus.
      { type: 'triangle', b: 0.5, h: 2, cy: -1 + (0.5 / 3), cz: 0, sign: -1, orient: 'right' },
      { type: 'triangle', b: 0.5, h: 2, cy: +1 - (0.5 / 3), cz: 0, sign: -1, orient: 'left'  },
    ],
    outline: hourglassOutline(),
  },
];

// ---------- Outline-Hilfsfunktionen (für Canvas-Rendering) ----------

function rectOutline(b, h, cy, cz) {
  return [
    [cy - b / 2, cz - h / 2],
    [cy + b / 2, cz - h / 2],
    [cy + b / 2, cz + h / 2],
    [cy - b / 2, cz + h / 2],
  ];
}
function tProfileOutline(bf, hf, bw, hw) {
  // Schwerpunkt berechnen (von Steg-Unterkante aus):
  //   z_c = (bf·hf·(hw + hf/2) + bw·hw·(hw/2)) / (bf·hf + bw·hw)
  const Af = bf * hf, Aw = bw * hw;
  const zc = (Af * (hw + hf / 2) + Aw * (hw / 2)) / (Af + Aw);
  const midBot = -zc;           // Steg-Unterkante relativ zum Schwerpunkt
  const midTop = hw - zc;       // Steg-Oberkante = Flansch-Unterkante
  const top    = hw + hf - zc;  // Flansch-Oberkante
  return [
    [-bf/2, top], [bf/2, top], [bf/2, midTop],
    [bw/2, midTop], [bw/2, midBot], [-bw/2, midBot],
    [-bw/2, midTop], [-bf/2, midTop],
  ];
}
function iProfileOutline(bf, hf, bw, hw) {
  // Oben/unten Flansch (3×1), Mitte Steg (1×2), Gesamthöhe = 4.
  return [
    [-1.5, +2.0], [+1.5, +2.0], [+1.5, +1.0],
    [+0.5, +1.0], [+0.5, -1.0],
    [+1.5, -1.0], [+1.5, -2.0], [-1.5, -2.0],
    [-1.5, -1.0], [-0.5, -1.0], [-0.5, +1.0], [-1.5, +1.0],
  ];
}
function plusOutline(longSide, thickness) {
  const L = longSide / 2, t = thickness / 2;
  return [
    [-L, -t], [-t, -t], [-t, -L], [+t, -L], [+t, -t],
    [+L, -t], [+L, +t], [+t, +t], [+t, +L], [-t, +L],
    [-t, +t], [-L, +t],
  ];
}
function hexLikeOutline() {
  // Rechteck 4×1 plus zwei Dreiecke je Basis 1, Höhe 0.5 oben/unten Mitte.
  return [
    [-2, -0.5], [+2, -0.5], [+2, +0.5],
    [+0.5, +0.5], [0, +1.0], [-0.5, +0.5],
    [-2, +0.5], [-2, -0.5],
    // Dreieck unten ergänzen
    [-0.5, -0.5], [0, -1.0], [+0.5, -0.5], [+2, -0.5],
  ];
}
function hourglassOutline() {
  // 2a × 2a Rechteck minus zwei Seiten-Dreiecke (links und rechts, Spitze bei y=0).
  // Konturlauf:
  return [
    [-1, -1], [+1, -1], [+0.5, 0], [+1, +1], [-1, +1], [-0.5, 0], [-1, -1],
  ];
}

// ---------- Prozeduraler Generator ----------
//
// Strategie: doppelt symmetrische Komposition (um y- und z-Achse).
// Basis: zentriertes Rechteck. Optional:
//   - oben/unten je 1 Dreieck (Sechseck-artig)  ODER
//   - links/rechts je 1 Rechteck-Flansch        ODER
//   - rechteckige Aussparung in der Mitte (bleibt zusammenhängend, weil Material rundherum)
// Damit ist Zusammenhang konstruktiv garantiert: alle Anbauten teilen mindestens
// eine Kante mit der Basis; eine zentrale Aussparung kann den Restquerschnitt
// nur dann trennen, wenn sie bis zum Rand reicht — wir limitieren sie strikt
// auf < volle Breite und < volle Höhe.

function randomChoice(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function randomInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }

function generateInertiaChallenge(level) {
  level = level || 'mid';
  const variants = level === 'easy'
    ? ['plain']
    : level === 'mid'
      ? ['plain', 'flange', 'topbot']
      : ['flange', 'topbot', 'cutout', 'triple'];

  const v = randomChoice(variants);

  // Basis-Rechteck
  const bw = randomChoice([2, 3, 4]);
  const bh = randomChoice([1, 2, 3]);

  const parts = [{ type: 'rect', b: bw, h: bh, cy: 0, cz: 0, sign: +1 }];

  if (v === 'flange') {
    // links/rechts Rechteck-Flansch (Höhe < bh, gemeinsam mit Basis)
    const fw = 1;
    const fh = randomChoice([Math.max(1, bh - 1), bh]);
    parts.push({ type: 'rect', b: fw, h: fh, cy: +(bw / 2 + fw / 2), cz: 0, sign: +1 });
    parts.push({ type: 'rect', b: fw, h: fh, cy: -(bw / 2 + fw / 2), cz: 0, sign: +1 });
  } else if (v === 'topbot') {
    // oben/unten Dreieck
    const tb = randomChoice([1, 2]);
    const th = randomChoice([0.5, 1]);
    parts.push({ type: 'triangle', b: tb, h: th, cy: 0, cz: +(bh / 2 + th / 3), sign: +1, orient: 'up' });
    parts.push({ type: 'triangle', b: tb, h: th, cy: 0, cz: -(bh / 2 + th / 3), sign: +1, orient: 'down' });
  } else if (v === 'cutout') {
    // mittige Rechteck-Aussparung
    const cw = Math.min(bw - 1, 1);
    const ch = Math.min(bh - 0.5, 0.5);
    if (cw > 0 && ch > 0) {
      parts.push({ type: 'rect', b: cw, h: ch, cy: 0, cz: 0, sign: -1 });
    }
  } else if (v === 'triple') {
    // Doppel-T-artig: drei horizontale Rechtecke
    const fb = bw + 1;
    parts.length = 0;
    parts.push({ type: 'rect', b: fb, h: 1, cy: 0, cz: +(bh / 2 + 0.5), sign: +1 });
    parts.push({ type: 'rect', b: 1,  h: bh, cy: 0, cz: 0,               sign: +1 });
    parts.push({ type: 'rect', b: fb, h: 1, cy: 0, cz: -(bh / 2 + 0.5), sign: +1 });
  }

  // Outline = approximative Bounding-Box-Vereinigung (für Render reicht Polygon-Union der Außenteile;
  // hier rendern wir die Teile einzeln, also outline=null erlaubt).
  return {
    id: 'gen-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    title: 'Zufallsquerschnitt',
    level: level,
    parts: parts,
    outline: null, // Renderer zeichnet die Teile direkt
  };
}

window.InertiaFixtures = InertiaFixtures;
window.InertiaMath = InertiaMath;
window.generateInertiaChallenge = generateInertiaChallenge;
