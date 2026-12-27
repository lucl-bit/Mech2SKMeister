'use strict';

// Inertia Lab: Querschnitt als SVG im Stil der Prüfungen (graue Fläche,
// schwarze Masslinien, kursive Beschriftung). Während der Rechnung ist das
// aktive Teil farbig; das bearbeitete Feld zeigt b, h oder d dazu.
// Farben und Schrift: EXAM aus diagram_game/drawing.js.
(function () {

const T = window.THEME;
const M = window.InertiaMath;
const NS = 'http://www.w3.org/2000/svg';
const GREY = '#D9D9D9';
const rad = (deg) => deg * Math.PI / 180;

function el(parent, name, attrs, text) {
  const e = document.createElementNS(NS, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  parent.appendChild(e);
  return e;
}

function label(parent, x, y, text, color, opts) {
  return el(parent, 'text', Object.assign({
    x, y, fill: color, 'font-size': 18, 'font-family': EXAM.serif, 'font-style': 'italic', 'text-anchor': 'middle',
    'dominant-baseline': 'central', stroke: EXAM.paper, 'stroke-width': 4,
    'paint-order': 'stroke', 'stroke-linejoin': 'round',
  }, opts), text);
}

function arrowHead(parent, x, y, ux, uy, size, color) {
  const bx = x - ux * size, by = y - uy * size, w = size * 0.36;
  el(parent, 'polygon', { points: `${x},${y} ${bx - uy * w},${by + ux * w} ${bx + uy * w},${by - ux * w}`, fill: color });
}

function arrow(parent, x1, y1, x2, y2, color, width, size, dash) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1) return;
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const line = el(parent, 'line', { x1, y1, x2: x2 - ux * size * 0.8, y2: y2 - uy * size * 0.8, stroke: color, 'stroke-width': width });
  if (dash) line.setAttribute('stroke-dasharray', dash);
  arrowHead(parent, x2, y2, ux, uy, size, color);
}

// Masslinie mit Pfeilspitzen an beiden Enden
function dimension(parent, x1, y1, x2, y2, color, width) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1) return;
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len, s = Math.min(9, len / 2.6);
  el(parent, 'line', { x1: x1 + ux * s * 0.8, y1: y1 + uy * s * 0.8, x2: x2 - ux * s * 0.8, y2: y2 - uy * s * 0.8, stroke: color, 'stroke-width': width });
  arrowHead(parent, x1, y1, -ux, -uy, s, color);
  arrowHead(parent, x2, y2, ux, uy, s, color);
}

// Bemassung aus den Kanten der Teile: unten und links, bei nach unten
// zeigender Achse oben und links
function autoDims(points, axes) {
  const chain = (values) => values.sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > 1e-6);
  const us = chain(points.flatMap((e) => [e.minU, e.maxU])), vs = chain(points.flatMap((e) => [e.minV, e.maxV]));
  const dims = [], up = axes.down ? 1 : -1, vEdge = axes.down ? vs[vs.length - 1] : vs[0];
  for (let i = 0; i + 1 < us.length; i++) dims.push(['h', us[i], us[i + 1], vEdge, up * 24, M.formatLength(us[i + 1] - us[i], 'a')]);
  for (let i = 0; i + 1 < vs.length; i++) dims.push(['v', vs[i], vs[i + 1], us[0], -24, M.formatLength(vs[i + 1] - vs[i], 'a')]);
  return dims;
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

  // Abbildung: Achsenkoordinaten (y entlang, z senkrecht) -> Bild (u rechts,
  // v oben) -> Pixel
  _projection(W, H) {
    const t = this.challenge, c = Math.cos(rad(t.turn)), s = Math.sin(rad(t.turn)), k = t.stretch || 1;
    const toUV = (y, z) => [y * k * c - z * s, y * k * s + z * c];
    const boxes = t.parts.map((p) => {
      const pts = p.type === 'circle'
        ? [[p.cy - p.r, p.cz - p.r], [p.cy + p.r, p.cz + p.r]] : M.partVertices(p);
      const uv = pts.map(([y, z]) => toUV(y, z)), us = uv.map((q) => q[0]), vs = uv.map((q) => q[1]);
      return { minU: Math.min(...us), maxU: Math.max(...us), minV: Math.min(...vs), maxV: Math.max(...vs) };
    });
    const box = {
      minU: Math.min(...boxes.map((b) => b.minU)), maxU: Math.max(...boxes.map((b) => b.maxU)),
      minV: Math.min(...boxes.map((b) => b.minV)), maxV: Math.max(...boxes.map((b) => b.maxV)),
    };
    // Schräge Achsen ragen über den Querschnitt hinaus
    const fit = Object.assign({}, box);
    for (const [angle, name, len] of t.axes.extra || []) {
      const l = (len || 1.35) + (name ? 0.12 : 0), u = l * Math.cos(rad(angle)), v = l * Math.sin(rad(angle));
      const back = name ? -0.9 : 0;
      fit.minU = Math.min(fit.minU, u, back * u); fit.maxU = Math.max(fit.maxU, u, back * u);
      fit.minV = Math.min(fit.minV, v, back * v); fit.maxV = Math.max(fit.maxV, v, back * v);
    }
    // Rand für Masslinien und Achsen, Höchstgrösse wie auf dem Prüfungsblatt
    const top = t.caption ? 26 : 0;
    const w = fit.maxU - fit.minU, h = fit.maxV - fit.minV;
    const scale = Math.min((W - 150) / w, (H - top - (t.axes.extra ? 60 : 104)) / h, 330 / w, 330 / h);
    const cx = W / 2 - (fit.minU + fit.maxU) / 2 * scale, cy = (H + top) / 2 + (fit.minV + fit.maxV) / 2 * scale;
    const px = (u, v) => [cx + u * scale, cy - v * scale];
    return { scale, box, boxes, px, top: cy - box.maxV * scale, toPx: (y, z) => px(...toUV(y, z)) };
  },

  _shape(parent, p, pr, attrs) {
    if (p.type === 'circle') {
      const [cx, cy] = pr.toPx(p.cy, p.cz);
      return el(parent, 'circle', Object.assign({ cx, cy, r: p.r * pr.scale }, attrs));
    }
    const points = M.partVertices(p).map(([y, z]) => pr.toPx(y, z).join(',')).join(' ');
    return el(parent, 'polygon', Object.assign({ points, 'stroke-linejoin': 'round' }, attrs));
  },

  _drawSection(svg, W, H) {
    const t = this.challenge, pr = this._projection(W, H), fill = t.fill || GREY;
    const measuring = this.active != null && !!this.field && this._hasMeasure();

    // Querschnitt als ein Stück: erst alle Ränder, dann die Flächen darüber
    if (t.outline) {
      el(svg, 'polygon', { points: t.outline.map(([u, v]) => pr.px(u, v).join(',')).join(' '), fill, stroke: EXAM.ink, 'stroke-width': 1.6 });
    } else {
      const solid = t.parts.filter((p) => p.sign > 0);
      if (!t.plain) solid.forEach((p) => this._shape(svg, p, pr, { fill: 'none', stroke: EXAM.ink, 'stroke-width': 4 }));
      solid.forEach((p) => this._shape(svg, p, pr, { fill, stroke: fill, 'stroke-width': 1 }));
      t.parts.filter((p) => p.sign < 0).forEach((p) => this._shape(svg, p, pr, { fill: EXAM.paper, stroke: EXAM.ink, 'stroke-width': 1.6 }));
    }

    this._drawParts(svg, pr);
    const dims = el(svg, 'g', { opacity: measuring ? 0.18 : 1 });
    this._drawAxes(svg, pr);
    (t.dims || autoDims(pr.boxes, t.axes)).forEach((d) => this._drawDim(dims, d, pr));
    if (measuring) this._drawMeasures(svg, pr);
    this._drawBadges(svg, pr);
    if (t.caption) {
      label(svg, W / 2, Math.max(13, pr.top - (t.axes.up ? 52 : 40)), t.caption, EXAM.ink, { 'font-family': EXAM.sans, 'font-style': 'normal', 'font-size': 16 });
    }
  },

  // Farbige Teile über dem grauen Querschnitt
  _drawParts(svg, pr) {
    this.groups.forEach((g, gi) => g.members.forEach((m) => {
      const on = this.active === gi, color = this.groupColor(gi);
      const show = on || (this.active == null && this.view === 'done');
      const shape = this._shape(svg, this.challenge.parts[m], pr, {
        fill: color, 'fill-opacity': show ? (g.sign < 0 ? 0.14 : 0.3) : 0,
        stroke: color, 'stroke-width': 2, 'stroke-opacity': show ? 1 : 0,
      });
      if (g.sign < 0) shape.setAttribute('stroke-dasharray', '7 5');
      if (this.view !== 'done') {
        shape.classList.add('inertia-part');
        shape.addEventListener('click', () => this.goToPart(gi));
      }
    }));
  },

  // Nummern neben dem Schwerpunkt der Teile
  _drawBadges(svg, pr) {
    if (this.challenge.parts.length === 1) return;
    const used = [];
    this.groups.forEach((g, gi) => g.members.forEach((m) => {
      if (this.view === 'sum' || (this.active != null && this.active !== gi)) return;
      const p = this.challenge.parts[m], color = this.groupColor(gi);
      let [x, y] = pr.toPx(p.cy, p.cz);
      if (this.active != null) el(svg, 'circle', { cx: x, cy: y, r: 3.5, fill: color });
      x += 16; y -= 16;
      while (used.some(([a, b]) => Math.hypot(a - x, b - y) < 22)) x += 24;
      used.push([x, y]);
      el(svg, 'circle', { cx: x, cy: y, r: 10, fill: color });
      el(svg, 'text', { x, y, fill: '#fff', 'font-size': 12, 'font-weight': 700, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, String(m + 1));
    }));
  },

  _drawAxes(svg, pr) {
    const a = this.challenge.axes, dash = a.dashed ? '6 4' : null, width = a.dashed ? 1.3 : 2;
    const [x0, y0] = pr.px(0, a.originV || 0);
    const axis = (du, dv, len, name) => {
      // Ohne Längenangabe bis über den Rand des Querschnitts
      const edge = du > 0 ? pr.px(pr.box.maxU, 0)[0] - x0 : dv > 0 ? y0 - pr.px(0, pr.box.maxV)[1] : pr.px(0, pr.box.minV)[1] - y0;
      const l = len ? len * pr.scale : edge + 34;
      const x = x0 + du * l, y = y0 - dv * l;
      if (dash) {
        const back = du ? x0 - pr.px(pr.box.minU, 0)[0] + 12 : (dv > 0 ? pr.px(0, pr.box.minV)[1] - y0 : y0 - pr.px(0, pr.box.maxV)[1]) + 8;
        el(svg, 'line', { x1: x0 - du * back, y1: y0 + dv * back, x2: x0, y2: y0, stroke: EXAM.ink, 'stroke-width': width, 'stroke-dasharray': dash });
      }
      arrow(svg, x0, y0, x, y, EXAM.ink, width, 11, dash);
      if (du) label(svg, x - 2, y - 14, name, EXAM.ink, { 'font-size': 19 });
      else label(svg, x - 14, y + (dv > 0 ? 6 : -6), name, EXAM.ink, { 'font-size': 19 });
    };
    if (a.right) axis(1, 0, a.lenX, a.right);
    if (a.up) axis(0, 1, a.lenY, a.up);
    if (a.down) axis(0, -1, a.lenY, a.down);
    for (const [angle, name, len] of a.extra || []) {
      const l = (len || 1.35) * pr.scale, ux = Math.cos(rad(angle)), uy = -Math.sin(rad(angle)), back = name ? 0.95 : 0;
      arrow(svg, x0 - ux * l * back, y0 - uy * l * back, x0 + ux * l, y0 + uy * l, EXAM.ink, 1.6, 11);
      if (name) label(svg, x0 + ux * (l + 12) + 4, y0 + uy * (l + 12) + 4, name, EXAM.ink, { 'font-size': 19 });
    }
  },

  _drawDim(parent, d, pr) {
    const ink = EXAM.ink, [kind, a, b, c] = d;
    if (kind === 'h') {
      const [x1, y] = pr.px(a, c), [x2] = pr.px(b, c), off = d[4];
      dimension(parent, x1, y - off, x2, y - off, ink, 1.2);
      label(parent, x1 + (x2 - x1) * (d[6] || 0.5), y - off + (off < 0 ? 14 : -13), d[5], ink);
    } else if (kind === 'v') {
      const [x, y1] = pr.px(c, a), [, y2] = pr.px(c, b), off = d[4];
      dimension(parent, x + off, y1, x + off, y2, ink, 1.2);
      label(parent, x + off + (off < 0 ? -8 : 8), y1 + (y2 - y1) * (d[6] || 0.5), d[5], ink, { 'text-anchor': off < 0 ? 'end' : 'start' });
    } else if (kind === 'l') {
      // Abstand positiv = nach aussen, weg vom Ursprung
      const [x1, y1] = pr.px(a, b), [x2, y2] = pr.px(c, d[4]), [x0, y0] = pr.px(0, 0);
      const len = Math.hypot(x2 - x1, y2 - y1);
      let nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
      if (nx * ((x1 + x2) / 2 - x0) + ny * ((y1 + y2) / 2 - y0) < 0) { nx = -nx; ny = -ny; }
      const at = d[7] || 0.5, off = d[5];
      dimension(parent, x1 + nx * off, y1 + ny * off, x2 + nx * off, y2 + ny * off, ink, 1.2);
      label(parent, x1 + (x2 - x1) * at + nx * (off + 14), y1 + (y2 - y1) * at + ny * (off + 14), d[6], ink);
    } else if (kind === 'r') {
      const [x, y] = pr.px(a, b), l = d[4] * pr.scale, ux = Math.cos(rad(c)), uy = -Math.sin(rad(c)), at = d[6] || 0.55;
      arrow(parent, x, y, x + ux * l, y + uy * l, ink, 1.3, 9);
      label(parent, x + ux * l * at + uy * 13, y + uy * l * at - ux * 13, d[5], ink);
    } else if (kind === 'dash') {
      const [x1, y1] = pr.px(a, b), [x2, y2] = pr.px(c, d[4]);
      el(parent, 'line', { x1, y1, x2, y2, stroke: ink, 'stroke-width': 1.1, 'stroke-dasharray': '5 4' });
    } else if (kind === 'arc') {
      const [x, y] = pr.px(a, b), r = c * pr.scale, [w0, w1] = [rad(d[4]), rad(d[5])], mid = (w0 + w1) / 2;
      const end = (w) => [x + r * Math.cos(w), y - r * Math.sin(w)];
      el(parent, 'path', { d: `M${end(w0).join(' ')}A${r} ${r} 0 0 0 ${end(w1).join(' ')}`, fill: 'none', stroke: ink, 'stroke-width': 1.1 });
      label(parent, x + (r + 18) * Math.cos(mid), y - (r + 14) * Math.sin(mid), d[6], ink, { 'font-size': 14, 'font-family': EXAM.sans, 'font-style': 'normal' });
    } else {
      const [x, y] = pr.px(a, b);
      label(parent, x, y, c, ink, { 'text-anchor': 'start' });
    }
  },

  _hasMeasure() {
    const g = this.groups[this.active];
    return this.field === 'D' ? g.d > 0 : ['rect', 'triangle', 'strip'].includes(g.part.type);
  },

  // Zum aktiven Feld: b entlang und h senkrecht zur Bezugsachse oder der
  // Abstand d, dazu die Bezugsachse selbst
  _drawMeasures(svg, pr) {
    const t = this.challenge, g = this.groups[this.active], p = g.part, e = M.partExtents(p), u = this.units;
    const all = t.parts.map(M.partExtents);
    const minY = Math.min(...all.map((x) => x.minY)), maxY = Math.max(...all.map((x) => x.maxY));
    const px = pr.scale, along = px * (t.stretch || 1), color = this.groupColor(this.active);

    const ref = [pr.toPx(minY - 46 / along, 0), pr.toPx(maxY + 46 / along, 0)];
    el(svg, 'line', { x1: ref[0][0], y1: ref[0][1], x2: ref[1][0], y2: ref[1][1], stroke: T.red, 'stroke-width': 1.8, 'stroke-dasharray': '12 4 2 4' });

    // Masslinie zwischen zwei Punkten in Achsenkoordinaten, Text daneben
    const measure = (y1, z1, y2, z2, text, c, width, dy, dz, at) => {
      const [ax, ay] = pr.toPx(y1, z1), [bx, by] = pr.toPx(y2, z2);
      dimension(svg, ax, ay, bx, by, c, width);
      const [ox, oy] = pr.toPx(0, 0), [qx, qy] = pr.toPx(dy, dz);
      const len = Math.hypot(qx - ox, qy - oy), ux = (qx - ox) / len, uy = (qy - oy) / len;
      const side = Math.abs(ux) > 0.5;
      label(svg, ax + (bx - ax) * (at || 0.5) + ux * (side ? 9 : 15), ay + (by - ay) * (at || 0.5) + uy * (side ? 9 : 15), text, c,
        { 'font-weight': 700, 'text-anchor': side ? (ux > 0 ? 'start' : 'end') : 'middle' });
    };
    const guide = (y1, z1, y2, z2, c) => {
      const [ax, ay] = pr.toPx(y1, z1), [bx, by] = pr.toPx(y2, z2);
      el(svg, 'line', { x1: ax, y1: ay, x2: bx, y2: by, stroke: c, 'stroke-width': 1, 'stroke-dasharray': '3 4' });
    };

    if (this.field === 'D') {
      // Auf der Seite ohne Achsenpfeil
      const side = t.turn && t.axes.up ? 1 : -1;
      const y = (side > 0 ? e.maxY : e.minY) + side * 24 / along;
      guide(y, p.cz, side > 0 ? e.minY : e.maxY, p.cz, T.red);
      measure(y, 0, y, p.cz, 'd = ' + M.formatLength(g.d, u.perp), T.red, 3, side, 0);
      return;
    }
    const strongH = this.field === 'I';
    // h auf der Aussenseite; Text aus der Mitte gerückt, wo sonst eine Achse liegt
    const out = p.cy < -1e-9 ? -1 : 1, edge = out > 0 ? e.maxY : e.minY, y = edge + out * 22 / along;
    guide(edge, e.minZ, y, e.minZ, color);
    guide(edge, e.maxZ, y, e.maxZ, color);
    measure(y, e.minZ, y, e.maxZ, 'h = ' + M.formatLength(e.maxZ - e.minZ, u.perp), color, strongH ? 4 : 2, out, 0, Math.abs(p.cz) < 1e-9 ? 0.75 : 0.5);
    if (p.type === 'strip') return;
    const s = p.cz < -1e-9 ? -1 : 1, z = (s > 0 ? e.maxZ : e.minZ) + s * 20 / px;
    measure(e.minY, z, e.maxY, z, `${t.widthName || 'b'} = ${M.formatLength(p.b, u.along)}`, color, 2, 0, s, Math.abs(p.cy) < 1e-9 ? 0.78 : 0.5);
  },
});

InertiaLab.svg = { el, label, dimension, arrow };
})();
