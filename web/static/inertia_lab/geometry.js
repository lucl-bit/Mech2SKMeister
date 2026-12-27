'use strict';

// Inertia Lab: Geometrie und Trägheitsmomente der Teilflächen, ohne Oberfläche.
//
// Jedes Teil liegt in Achsenkoordinaten der Bezugsachse: `cy` läuft entlang der
// Achse, `cz` senkrecht dazu, der Ursprung ist der Schwerpunkt des Querschnitts.
// Alle Längen sind Vielfache der Einheitslänge der Aufgabe (meist a).
//   rect     b, h             b entlang der Achse, h senkrecht dazu
//   triangle b, h, orient     gleichschenklig, Spitze 'up'|'down' (senkrecht zur
//                             Achse) oder 'left'|'right' (entlang der Achse)
//   circle   r
//   square45 s                Quadrat mit Seite s, um 45° gedreht
//   strip    L, h, dir        dünner schräger Streifen (Dicke t), Länge L, Ausdehnung
//                             h senkrecht zur Achse, dir = ±1 steigend oder fallend
//   tilted   b, h, angle      Rechteck, um `angle` Grad gedreht
//   lens     n                Breite b0·[1 − (z/h)^n], Höhe 2h, mit b0 = h = 1
(function () {

const rad = (deg) => deg * Math.PI / 180;
const STRIP_DRAWN = 0.09; // gezeichnete Dicke der dünnen Streifen

function partArea(p) {
  switch (p.type) {
    case 'triangle': return p.b * p.h / 2;
    case 'circle': return Math.PI * p.r * p.r;
    case 'square45': return p.s * p.s;
    case 'strip': return p.L;
    case 'lens': return 2 * p.n / (p.n + 1);
    default: return p.b * p.h;
  }
}

// Eigenträgheitsmoment um die Parallele zur Bezugsachse durch die Mitte des Teils
function partIyOwn(p) {
  const flat = p.b * Math.pow(p.h, 3), upright = p.h * Math.pow(p.b, 3);
  switch (p.type) {
    case 'rect': return flat / 12;
    case 'triangle': return flat / (isLying(p) ? 48 : 36);
    case 'circle': return Math.PI * Math.pow(p.r, 4) / 4;
    case 'square45': return Math.pow(p.s, 4) / 12;
    case 'strip': return p.L * p.h * p.h / 12;
    case 'tilted': return flat / 12 * Math.cos(rad(p.angle)) ** 2 + upright / 12 * Math.sin(rad(p.angle)) ** 2;
    case 'lens': return 2 * (1 / 3 - 1 / (p.n + 3));
    default: throw new Error('Unbekanntes Teil: ' + p.type);
  }
}

// Dreieck mit der Spitze entlang der Achse: die Achse geht durch die Spitze
function isLying(p) { return p.orient === 'left' || p.orient === 'right'; }

function totalIy(parts) {
  return parts.reduce((s, p) => s + p.sign * (partIyOwn(p) + p.cz * p.cz * partArea(p)), 0);
}

// Eckpunkte [[y, z], ...] eines Teils; Kreis: null
function partVertices(p) {
  const at = (pts) => pts.map(([y, z]) => [p.cy + y, p.cz + z]);
  const box = (b, h) => [[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]];
  switch (p.type) {
    case 'rect': return at(box(p.b, p.h));
    case 'triangle': {
      // Der Schwerpunkt liegt 1/3 der Höhe von der Grundseite entfernt.
      if (isLying(p)) {
        const s = p.orient === 'right' ? 1 : -1;
        return at([[-s * p.b / 3, -p.h / 2], [-s * p.b / 3, p.h / 2], [s * 2 * p.b / 3, 0]]);
      }
      const s = p.orient === 'down' ? -1 : 1;
      return at([[-p.b / 2, -s * p.h / 3], [p.b / 2, -s * p.h / 3], [0, s * 2 * p.h / 3]]);
    }
    case 'square45': {
      const d = p.s / Math.SQRT2;
      return at([[0, -d], [d, 0], [0, d], [-d, 0]]);
    }
    case 'strip': {
      const w = Math.sqrt(p.L * p.L - p.h * p.h) * p.dir;
      const ny = -p.h / p.L * STRIP_DRAWN / 2, nz = w / p.L * STRIP_DRAWN / 2;
      return at([[-w / 2 - ny, -p.h / 2 - nz], [w / 2 - ny, p.h / 2 - nz], [w / 2 + ny, p.h / 2 + nz], [-w / 2 + ny, -p.h / 2 + nz]]);
    }
    case 'tilted': {
      const c = Math.cos(rad(p.angle)), s = Math.sin(rad(p.angle));
      return at(box(p.b, p.h).map(([y, z]) => [y * c - z * s, y * s + z * c]));
    }
    case 'lens': {
      const right = Array.from({ length: 41 }, (_, i) => {
        const z = -1 + i / 20;
        return [(1 - Math.pow(Math.abs(z), p.n)) / 2, z];
      });
      return at(right.concat(right.slice(1, -1).reverse().map(([y, z]) => [-y, z])));
    }
    default: return null;
  }
}

function partExtents(p) {
  if (p.type === 'circle') {
    return { minY: p.cy - p.r, maxY: p.cy + p.r, minZ: p.cz - p.r, maxZ: p.cz + p.r };
  }
  const v = partVertices(p), ys = v.map((q) => q[0]), zs = v.map((q) => q[1]);
  return { minY: Math.min(...ys), maxY: Math.max(...ys), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

// ----- Zahlen -----

// Zerlegt x in n·Wurzel/d (oder n·π/d) mit kleinem Nenner, sonst null.
function exact(x, maxDen) {
  for (const [sym, factor] of [['', 1], ['√2', Math.SQRT2], ['√3', Math.sqrt(3)], ['π', Math.PI]]) {
    for (let d = 1; d <= (maxDen || 144); d++) {
      const n = Math.round(x / factor * d);
      if (Math.abs(n / d - x / factor) < 1e-7) return { n, d, sym };
    }
  }
  return null;
}

function numerator({ n, sym }) { return !sym || !n ? String(n) : n === 1 ? sym : n + sym; }

// Kurz und exakt: 3, 0.25, 1/3, √3/8, 3π/4, sonst drei Nachkommastellen
function formatNum(x) {
  if (Math.abs(x * 100 - Math.round(x * 100)) < 1e-7) return String(Math.round(x * 100) / 100);
  if (x < 0) return '−' + formatNum(-x);
  const e = exact(x);
  if (!e) return String(Number(x.toFixed(3)));
  return numerator(e) + (e.d === 1 ? '' : '/' + e.d);
}

// Länge mit Einheit wie in den Prüfungen: a, 2a, a/2, √3a, 0.9a
function formatLength(x, unit) {
  const e = exact(x, 12);
  if (!e || (e.d > 4 && !formatNum(x).includes('/'))) return formatNum(x) + unit;
  const top = e.n === 1 && !e.sym ? unit : numerator(e) + unit;
  return e.d === 1 ? top : `${top}/${e.d}`;
}

// Text wie "5√3/24" oder Zahl als gesetzter Bruch (HTML)
function fractionHtml(value) {
  let text = value;
  if (typeof value === 'number') {
    const e = exact(value, 48);
    text = e ? numerator(e) + (e.d === 1 ? '' : '/' + e.d) : String(Number(value.toFixed(3)));
  }
  const [top, bottom] = text.split('/');
  return bottom ? `<span class="frac"><span>${top}</span><span>${bottom}</span></span>` : top;
}

window.InertiaMath = {
  partArea, partIyOwn, totalIy, partVertices, partExtents, isLying,
  formatNum, formatLength, fractionHtml,
};
})();
