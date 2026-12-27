'use strict';

// The Basics und Speed Run: Antworttabelle mit den Verläufen, wie in der Prüfung.

Object.assign(DiagramGame.prototype, {
  // Breite Fenster: Antworten nebeneinander wie auf dem Prüfungsblatt.
  // Schmale: untereinander, solange jede Zeile genug Höhe hat.
  _drawOptions(ctx, { x: x0, y: top, w: width, h: space, stackable }) {
    const options = this.challenge.options;
    const stacked = stackable && space / options.length >= 84;
    const height = stacked ? Math.min(space, options.length * 170) : Math.min(space, 310);

    let x = x0;
    if (!stacked && width >= 720) {
      const headWidth = 96;
      ctx.strokeStyle = EXAM.ink; ctx.lineWidth = 1;
      ctx.strokeRect(x0, top, headWidth, height);
      this._text(ctx, `${options.length} mögliche`, x0 + headWidth / 2, top + 24, { size: 15, family: EXAM.serif });
      this._text(ctx, 'Antworten', x0 + headWidth / 2, top + 43, { size: 15, family: EXAM.serif });
      x += headWidth;
    }
    const cellW = stacked ? width : (x0 + width - x) / options.length;
    const cellH = stacked ? height / options.length : height;
    options.forEach((opt, i) => {
      const cell = stacked
        ? { x, y: top + i * cellH, w: cellW, h: cellH }
        : { x: x + i * cellW, y: top, w: cellW, h: cellH };
      this.optionBoxes[opt.option_id] = cell;
      this._drawOption(ctx, opt, cell, stacked);
    });
  },

  _drawOption(ctx, opt, { x, y, w, h }, stacked) {
    const checked = this.checkedId !== null;
    const right = checked && opt.is_correct;
    const wrong = checked && !opt.is_correct && opt.option_id === this.selectedId;
    ctx.fillStyle = right ? '#EAF6EF' : wrong ? '#FCEEED' : EXAM.paper;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = EXAM.ink; ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    if (right || wrong) {
      ctx.strokeStyle = right ? C.green : C.red; ctx.lineWidth = 4;
      ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
    }

    const [cx, cy] = stacked ? [x + 24, y + h / 2] : [x + w / 2, y + 20];
    ctx.strokeStyle = EXAM.ink; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.stroke();
    this._text(ctx, opt.label, cx, cy + 5, { size: 15 });

    const box = stacked
      ? { left: x + 48, right: x + w - 14, top: y + 8, bottom: y + h - 6 }
      : { left: x + 10, right: x + w - 10, top: y + 36, bottom: y + h - 8 };
    if (/^(truss|frame):/.test(opt.shape)) this._drawMemberDiagram(ctx, opt.shape, box);
    else this._drawBeamDiagram(ctx, opt.shape, box);
  },

  // ===== Verlauf über dem Balken =====

  // Stützpunkte [t, v] eines Verlaufs: t = Lage auf dem Balken (0..1),
  // v = Wert (−1..1, positiv nach oben). Gleiches t zweimal = Sprung.
  _shapePoints(shape) {
    const r = this._loadRatio();
    const sign = /positive$/.test(shape) ? 1 : -1;
    const scaled = pts => pts.map(([t, v]) => [t, v * sign]);
    // Q links und rechts der Last verhält sich wie die Hebelarme.
    const big = Math.max(r, 1 - r), qLeft = (1 - r) / big, qRight = r / big;
    switch (shape) {
      case 'constant_positive':
      case 'constant_negative': return scaled([[0, 1], [1, 1]]);
      case 'n_left_positive':
      case 'n_left_negative': return scaled([[0, 1], [r, 1], [r, 0], [1, 0]]);
      case 'shear_positive_then_negative': return [[0, qLeft], [r, qLeft], [r, -qRight], [1, -qRight]];
      case 'shear_negative_then_positive': return [[0, -qLeft], [r, -qLeft], [r, qRight], [1, qRight]];
      case 'shear_positive_then_zero': return [[0, 1], [r, 1], [r, 0], [1, 0]];
      case 'shear_negative_then_zero': return [[0, -1], [r, -1], [r, 0], [1, 0]];
      case 'moment_triangle_positive':
      case 'moment_triangle_negative':
      case 'moment_peak_left_positive':
      case 'moment_peak_left_negative':
      case 'moment_peak_right_positive':
      case 'moment_peak_right_negative': return scaled([[0, 0], [this._peakPosition(shape), 1], [1, 0]]);
      case 'moment_cantilever_positive':
      case 'moment_cantilever_negative': return scaled([[0, 1], [r, 0], [1, 0]]);
      case 'triangle_positive': return [[0, 0], [1, 1]];
      case 'shear_linear_pos_to_neg': return [[0, 1], [1, -1]];
      case 'shear_linear_neg_to_pos': return [[0, -1], [1, 1]];
      case 'moment_parabola_positive':
      case 'moment_parabola_negative':
        return scaled(Array.from({ length: 41 }, (_, i) => [i / 40, 4 * (i / 40) * (1 - i / 40)]));
      default: return [[0, 0], [1, 0]]; // zero
    }
  },

  // Lage der Spitze eines dreieckigen Momentenverlaufs. Bei der richtigen
  // Antwort liegt sie unter der Last. Falsche Antworten bekommen einen Platz mit
  // deutlichem Abstand zur Last und zueinander, sonst wären sie nicht von der
  // richtigen zu unterscheiden.
  _peakPosition(shape) {
    const load = this._loadRatio();
    const free = [0.25, 0.5, 0.75].filter(at => Math.abs(at - load) > 0.14);
    for (const opt of this.challenge.options) {
      if (!/^moment_(triangle|peak)/.test(opt.shape)) continue;
      const wish = /left/.test(opt.shape) ? 0.25 : /right/.test(opt.shape) ? 0.75 : 0.5;
      const at = opt.is_correct ? load
        : free.splice(Math.max(0, free.indexOf(wish)), 1)[0];
      if (opt.shape === shape) return at;
    }
    return 0.5;
  },

  // Achsenkreuz mit schraffierter Fläche, darunter Bemassung und Balkenenden.
  _drawBeamDiagram(ctx, shape, box, { dimensions = true } = {}) {
    const left = box.left + 28, right = box.right - 24;
    const withDims = dimensions && box.bottom - box.top >= 120;
    const top = box.top + 14, bottom = box.bottom - (dimensions ? (withDims ? 44 : 16) : 4);
    const zero = (top + bottom) / 2, amp = Math.min((bottom - top) / 2, 70);
    this._drawAxes(ctx, left, right, zero, amp);
    this._drawArea(ctx, this._shapePoints(shape), left, right, zero, amp);
    if (!dimensions) return;
    const labelY = box.bottom - (withDims ? 1 : 0);
    if (withDims) {
      const stations = this._beamStations(this.challenge.beam);
      const xs = stations.map(x => left + (x / this.challenge.beam.length) * (right - left));
      this._drawDimensions(ctx, xs, box.bottom - 30, this._stationLabels(stations), 12);
    }
    this._text(ctx, 'A', left, labelY, { size: 14 });
    this._text(ctx, 'B', right, labelY, { size: 14 });
  },

  _drawAxes(ctx, left, right, zero, amp) {
    this._arrow(ctx, left, zero + amp, left, zero - amp - 14, { width: 1.2, head: 8 });
    this._arrow(ctx, left, zero, right + 16, zero, { width: 1.2, head: 8 });
    this._drawSymbol(ctx, left - 23, zero - amp - 2, 15);
    this._text(ctx, 'x', right + 13, zero + 15, { size: 14, family: EXAM.serif, style: 'italic' });
  },

  _drawArea(ctx, points, left, right, zero, amp) {
    const px = t => left + t * (right - left), py = v => zero - v * amp;
    const valueAt = t => {
      for (let i = 0; i + 1 < points.length; i++) {
        const [t0, v0] = points[i], [t1, v1] = points[i + 1];
        if (t1 > t0 && t >= t0 && t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
      }
      return 0;
    };
    // Schraffur senkrecht zur Achse; dabei Schwerpunkt je Vorzeichen für ⊕/⊖.
    const n = Math.max(8, Math.round((right - left) / 6));
    const parts = { '+': [0, 0], '−': [0, 0] };
    ctx.strokeStyle = EXAM.hatch; ctx.lineWidth = 0.9;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, v = valueAt(t);
      if (Math.abs(v) < 1e-3) continue;
      ctx.beginPath(); ctx.moveTo(px(t), zero); ctx.lineTo(px(t), py(v)); ctx.stroke();
      const part = parts[v > 0 ? '+' : '−'];
      part[0] += Math.abs(v); part[1] += Math.abs(v) * t;
    }
    ctx.strokeStyle = EXAM.ink; ctx.lineWidth = 2; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(px(0), zero);
    for (const [t, v] of points) ctx.lineTo(px(t), py(v));
    ctx.lineTo(px(1), zero); ctx.stroke();
    for (const [sign, [weight, moment]] of Object.entries(parts)) {
      if (!weight) continue;
      const t = moment / weight;
      this._signBadge(ctx, px(t), py(valueAt(t) / 2), sign);
    }
  },

  // ===== Verlauf über den Stäben =====

  _drawMemberDiagram(ctx, shape, box) {
    const system = this.challenge.truss || this.challenge.frame;
    if (!system) return;
    const signs = [...shape.split(':')[1]].map(c => (c === 'p' ? 1 : c === 'm' ? -1 : 0));
    const pts = this._visualPoints(system, box.left + 18, box.top + 18, box.right - 18, box.bottom - 18, 1.7);
    // Kurze Stäbe: Flächen und Vorzeichen verkleinern, damit sie sich nicht stapeln.
    const shortest = Math.min(...system.bars.map(bar => {
      const s = pts[bar.start_id], e = pts[bar.end_id];
      return Math.hypot(e[0] - s[0], e[1] - s[1]);
    }));
    const size = Math.max(0.7, Math.min(1, shortest / 70));
    system.bars.forEach((bar, i) =>
      this._drawMemberArea(ctx, pts[bar.start_id], pts[bar.end_id], (signs[i] || 0) * 11 * size));
    this._drawBars(ctx, system, pts, 2.2);
    if (this.challenge.challenge_type === 'truss') this._drawHinges(ctx, system.joints, pts, 3.5);
    // Vorzeichen zuletzt, damit kein Stab sie überdeckt.
    system.bars.forEach((bar, i) => {
      const s = pts[bar.start_id], e = pts[bar.end_id];
      const [nx, ny] = this._memberNormal(s, e);
      const off = signs[i] ? signs[i] * 6 * size : 0;
      this._signBadge(ctx, (s[0] + e[0]) / 2 + nx * off, (s[1] + e[1]) / 2 + ny * off,
        signs[i] > 0 ? '+' : signs[i] < 0 ? '−' : '0', 7 * size);
    });
  },

  _memberNormal(s, e) {
    const dx = e[0] - s[0], dy = e[1] - s[1], len = Math.hypot(dx, dy) || 1;
    return [-dy / len, dx / len];
  },

  // `off`: Höhe der Fläche, Vorzeichen bestimmt die Seite.
  _drawMemberArea(ctx, s, e, off) {
    if (!off) return;
    const [nx, ny] = this._memberNormal(s, e);
    // Etwas vor den Knoten enden, sonst überlappen sich benachbarte Flächen.
    const at = t => [s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t];
    [s, e] = [at(0.12), at(0.88)];
    const len = Math.hypot(e[0] - s[0], e[1] - s[1]), n = Math.max(2, Math.round(len / 6));
    ctx.strokeStyle = EXAM.hatch; ctx.lineWidth = 0.9;
    for (let i = 0; i <= n; i++) {
      const x = s[0] + ((e[0] - s[0]) * i) / n, y = s[1] + ((e[1] - s[1]) * i) / n;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + nx * off, y + ny * off); ctx.stroke();
    }
    ctx.strokeStyle = EXAM.ink; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(s[0], s[1]);
    ctx.lineTo(s[0] + nx * off, s[1] + ny * off); ctx.lineTo(e[0] + nx * off, e[1] + ny * off);
    ctx.lineTo(e[0], e[1]); ctx.stroke();
  },

  _signBadge(ctx, x, y, text, radius = 8.5) {
    ctx.strokeStyle = EXAM.ink; ctx.fillStyle = EXAM.paper; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    this._text(ctx, text, x, y + radius * 0.55, { size: radius * 1.7 });
  },

  _loadRatio() {
    const beam = this.challenge && this.challenge.beam;
    return beam && beam.point_loads.length ? beam.point_loads[0].x / beam.length : 0.5;
  },
});
