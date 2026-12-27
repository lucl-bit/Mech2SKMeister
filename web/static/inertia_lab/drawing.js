'use strict';

// Inertia Lab: Querschnitt als SVG. Zeigt zum aktiven Teil b, h und den
// Abstand d; das gerade bearbeitete Feld hebt die passende Grösse hervor.
(function () {

const T = window.THEME;
const M = window.InertiaMath;
const NS = 'http://www.w3.org/2000/svg';

function el(parent, name, attrs, text) {
  const e = document.createElementNS(NS, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  parent.appendChild(e);
  return e;
}

function label(parent, x, y, text, color, opts) {
  return el(parent, 'text', Object.assign({
    x, y, fill: color, 'font-size': 15, 'font-weight': 700, 'text-anchor': 'middle',
    'dominant-baseline': 'central', stroke: T.paper, 'stroke-width': 5,
    'paint-order': 'stroke', 'stroke-linejoin': 'round',
  }, opts), text);
}

// Masslinie mit Pfeilspitzen an beiden Enden
function dimension(parent, x1, y1, x2, y2, color, width) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1) return;
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len, s = Math.min(8, len / 3);
  el(parent, 'line', { x1, y1, x2, y2, stroke: color, 'stroke-width': width });
  for (const [x, y, k] of [[x1, y1, 1], [x2, y2, -1]]) {
    const bx = x + ux * s * k, by = y + uy * s * k;
    el(parent, 'polygon', {
      points: `${x},${y} ${bx - uy * s * 0.45},${by + ux * s * 0.45} ${bx + uy * s * 0.45},${by - ux * s * 0.45}`,
      fill: color,
    });
  }
}

function drawPart(parent, p, toX, toY, attrs) {
  if (p.type === 'circle') {
    return el(parent, 'circle', Object.assign({ cx: toX(p.cy), cy: toY(p.cz), r: toX(p.r) - toX(0) }, attrs));
  }
  const points = M.partVertices(p).map(([y, z]) => `${toX(y)},${toY(z)}`).join(' ');
  return el(parent, 'polygon', Object.assign({ points }, attrs));
}

// Achsenkreuz mit Pfeilen, y nach rechts und z nach oben
function drawAxes(svg, W, H, x0, y0) {
  const g = el(svg, 'g', { stroke: T.beam, 'stroke-width': 1.5, fill: T.beam });
  el(g, 'line', { x1: 14, y1: y0, x2: W - 22, y2: y0 });
  el(g, 'line', { x1: x0, y1: H - 14, x2: x0, y2: 22, 'stroke-dasharray': '7 5' });
  el(g, 'polygon', { points: `${W - 14},${y0} ${W - 24},${y0 - 4} ${W - 24},${y0 + 4}`, stroke: 'none' });
  el(g, 'polygon', { points: `${x0},14 ${x0 - 4},24 ${x0 + 4},24`, stroke: 'none' });
  label(svg, W - 18, y0 - 16, 'y', T.beam);
  label(svg, x0 + 16, 20, 'z', T.beam);
}

function drawGrid(svg, W, H, x0, y0, step) {
  let d = '';
  for (let x = ((x0 % step) + step) % step; x < W; x += step) d += `M${x} 0V${H}`;
  for (let y = ((y0 % step) + step) % step; y < H; y += step) d += `M0 ${y}H${W}`;
  el(svg, 'path', { d, stroke: T.gridMinor, 'stroke-width': 1, fill: 'none' });
}

Object.assign(InertiaLab.prototype, {
  _draw() {
    const svg = this.svg, W = this.wrap.clientWidth, H = this.wrap.clientHeight;
    if (!W || !H) return;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.textContent = '';
    if (this.view === 'idea') this._drawIdea(svg, W, H);
    else this._drawSection(svg, W, H);
  },

  _drawSection(svg, W, H) {
    const parts = this.challenge.parts;
    const ext = parts.map(M.partExtents);
    const box = {
      minY: Math.min(...ext.map((e) => e.minY)), maxY: Math.max(...ext.map((e) => e.maxY)),
      minZ: Math.min(...ext.map((e) => e.minZ)), maxZ: Math.max(...ext.map((e) => e.maxZ)),
    };
    // Rand für Masslinien und Achsen freihalten
    const mx = Math.min(124, W * 0.26), my = Math.max(62, Math.min(80, H * 0.18));
    const scale = Math.min((W - 2 * mx) / (box.maxY - box.minY), (H - 2 * my) / (box.maxZ - box.minZ), 150);
    const midY = (box.minY + box.maxY) / 2, midZ = (box.minZ + box.maxZ) / 2;
    const toX = (y) => W / 2 + (y - midY) * scale;
    const toY = (z) => H / 2 - (z - midZ) * scale;

    drawGrid(svg, W, H, toX(0), toY(0), scale / 2);

    const defs = el(svg, 'defs', {});
    const hatch = el(defs, 'pattern', { id: 'inertia-cutout', width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
    el(hatch, 'rect', { width: 8, height: 8, fill: T.paper });
    el(hatch, 'line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: T.border, 'stroke-width': 2 });

    this.groups.forEach((g, gi) => {
      const on = this.active == null || this.active === gi;
      const color = this.groupColor(gi);
      g.members.forEach((m) => {
        const shape = drawPart(svg, parts[m], toX, toY, {
          fill: g.sign > 0 ? color : 'url(#inertia-cutout)',
          'fill-opacity': g.sign < 0 ? 1 : (on ? (this.field === 'A' ? 0.6 : 0.36) : 0.1),
          stroke: color, 'stroke-width': on ? 2.5 : 1.25, 'stroke-opacity': on ? 1 : 0.5,
        });
        if (g.sign < 0) shape.setAttribute('stroke-dasharray', '7 5');
        if (this.view !== 'done') {
          shape.classList.add('inertia-part');
          shape.addEventListener('click', () => this.goToPart(gi));
        }
      });
    });
    drawAxes(svg, W, H, toX(0), toY(0));

    if (this.active != null) this._drawMeasures(svg, box, toX, toY);

    this.groups.forEach((g, gi) => g.members.forEach((m) => {
      if (this.active != null && this.active !== gi) return;
      const p = parts[m], x = toX(p.cy), y = toY(p.cz);
      // Neben dem Schwerpunkt, damit Achse und Punkt sichtbar bleiben
      const nx = x + 17, ny = y - 17;
      el(svg, 'circle', { cx: x, cy: y, r: 4, fill: this.groupColor(gi) });
      el(svg, 'circle', { cx: nx, cy: ny, r: 11, fill: this.groupColor(gi) });
      el(svg, 'text', { x: nx, y: ny, fill: '#fff', 'font-size': 13, 'font-weight': 700, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, String(m + 1));
    }));
    el(svg, 'circle', { cx: toX(0), cy: toY(0), r: 4.5, fill: T.paper, stroke: T.beam, 'stroke-width': 2 });
  },

  // Masse des aktiven Teils: b oben oder unten, h rechts, d links
  _drawMeasures(svg, box, toX, toY) {
    const g = this.groups[this.active], p = g.part, e = M.partExtents(p);
    const color = this.groupColor(this.active), f = this.field;
    const guide = { stroke: color, 'stroke-width': 1, 'stroke-dasharray': '3 4', opacity: 0.7 };
    const size = (x) => InertiaLab.num(x) + 'a';
    const strong = (on) => (on ? 3 : 1.75);
    const sizesOn = f === 'A' || f === 'I';
    const fade = (on) => (f && !on ? 0.5 : 1);

    const dims = el(svg, 'g', { opacity: fade(sizesOn) });
    if (p.type === 'circle') {
      dimension(dims, toX(p.cy), toY(p.cz), toX(p.cy + p.r), toY(p.cz), color, strong(sizesOn));
      label(dims, toX(p.cy + p.r / 2), toY(p.cz) + 16, 'r = ' + size(p.r), color);
    } else {
      const top = p.cz >= -1e-9;
      const yb = top ? toY(box.maxZ) - 24 : toY(box.minZ) + 24;
      const edge = toY(top ? e.maxZ : e.minZ);
      for (const y of [e.minY, e.maxY]) el(dims, 'line', Object.assign({ x1: toX(y), y1: edge, x2: toX(y), y2: yb }, guide));
      dimension(dims, toX(e.minY), yb, toX(e.maxY), yb, color, strong(sizesOn));
      // Bei Teilen auf der z-Achse seitlich daneben, sonst liegt die Achse im Text
      const onAxis = Math.abs(p.cy) < 1e-9;
      label(dims, onAxis ? toX(e.maxY) + 10 : toX(p.cy), onAxis ? yb : yb + (top ? -15 : 15),
        'b = ' + size(p.b), color, onAxis ? { 'text-anchor': 'start' } : {});

      const xh = toX(box.maxY) + 26;
      for (const z of [e.minZ, e.maxZ]) el(dims, 'line', Object.assign({ x1: toX(e.maxY), y1: toY(z), x2: xh, y2: toY(z) }, guide));
      dimension(dims, xh, toY(e.minZ), xh, toY(e.maxZ), color, f === 'I' ? 4.5 : strong(sizesOn));
      const zMid = (e.minZ + e.maxZ) / 2;
      const yh = toY(zMid) + (Math.abs(zMid) < 1e-9 ? -14 : 0);
      label(dims, xh + 9, yh, 'h = ' + size(p.h), color, { 'text-anchor': 'start' });
    }

    if (g.d > 1e-9) {
      const dist = el(svg, 'g', { opacity: fade(f === 'D') });
      const xd = toX(box.minY) - 24;
      el(dist, 'line', { x1: xd - 8, y1: toY(p.cz), x2: toX(e.maxY), y2: toY(p.cz), stroke: T.red, 'stroke-width': 1.25, 'stroke-dasharray': '9 4 2 4' });
      dimension(dist, xd, toY(0), xd, toY(p.cz), T.red, strong(f === 'D'));
      label(dist, xd - 9, toY(p.cz / 2), 'd = ' + size(g.d), T.red, { 'text-anchor': 'end' });
    }
  },
});

InertiaLab.svg = { el, label, dimension, drawAxes, drawGrid };
})();
