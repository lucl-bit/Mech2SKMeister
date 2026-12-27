'use strict';

// The Basics und Speed Run: Aufgabenstellung im Stil der Prüfungsblätter
// zeichnen (Frage, System mit Lagern, Kräften und Bemassung).

const EXAM = {
  paper: '#FFFFFF',
  ink: '#111111',
  hatch: '#7A7A7A',
  serif: '"Times New Roman", Times, "Liberation Serif", serif',
  sans: 'Calibri, Carlito, "Segoe UI", Helvetica, Arial, sans-serif',
};

// Formelzeichen und Fragetext pro Verlauf. `sub` ist der Index.
const DIAGRAM_KINDS = {
  N: { sym: 'N', sub: '', name: 'der Normalkraft' },
  Q: { sym: 'Q', sub: '', name: 'der Querkraft' },
  M: { sym: 'M', sub: 'z', name: 'des Biegemoments' },
};

Object.assign(DiagramGame.prototype, {
  draw() {
    const w = this._cssW || this.canvas.width, h = this._cssH || this.canvas.height;
    const ctx = this.ctx;
    ctx.fillStyle = EXAM.paper; ctx.fillRect(0, 0, w, h);
    if (!this.challenge) return;
    const { system: area, table } = this._layout(w, h, this._drawQuestion(ctx, w));
    if (this.challenge.challenge_type === 'beam') {
      this._drawBeamSystem(ctx, area.left, area.right, area.top + 64, { dimensions: area.dimensions });
      this._drawCoordSystem(ctx, area.axesX, area.top + 14);
    } else {
      this._drawJointSystem(ctx, area);
      this._drawCoordSystem(ctx, area.axesX, area.top + 24);
    }
    this._drawOptions(ctx, table);
  },

  // Platz für System und Antworttabelle unterhalb der Frage. In niedrigen,
  // breiten Fenstern (Handy quer) steht die Tabelle rechts neben dem System.
  _layout(w, h, top) {
    const isBeam = this.challenge.challenge_type === 'beam';
    const narrow = w < 640;
    const least = isBeam ? 122 : 175;
    const beside = !narrow && h - top < least + 150;
    const width = beside ? w * 0.5 - 16 : Math.min(w - 32, 760);
    const x0 = beside ? 16 : (w - width) / 2;
    const tight = narrow || beside;
    let height = h - top - 8, spare = 0;
    if (!beside) {
      height = Math.max(least, Math.min(isBeam ? 170 : 275, height - (narrow ? 270 : 150)));
      // Grosse Fenster: das Blatt etwas auflockern statt oben zusammendrängen.
      spare = Math.max(0, Math.min(60, (h - top - height - 330) / 3));
    }
    const padRight = isBeam ? (tight ? 30 : 60) : 84;
    const system = {
      top: top + spare, bottom: top + height + spare,
      left: x0 + (tight ? 62 : 110), right: x0 + width - padRight,
      axesX: x0 + 12, dimensions: height >= 142,
    };
    const tableWidth = beside ? w - 32 - width - 8 : Math.min(w - 32, 900);
    const tableTop = beside ? top : system.bottom + spare;
    const table = {
      x: beside ? w - 16 - tableWidth : (w - tableWidth) / 2, y: tableTop,
      w: tableWidth, h: h - tableTop - 12, stackable: narrow,
    };
    return { system, table };
  },

  // ===== Text =====

  _text(ctx, text, x, y, { size = 14, family = EXAM.sans, style = '', align = 'center', halo = false } = {}) {
    ctx.font = `${style} ${size}px ${family}`.trim();
    ctx.textAlign = align;
    if (halo) {
      ctx.strokeStyle = EXAM.paper; ctx.lineWidth = 5; ctx.lineJoin = 'round';
      ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = EXAM.ink;
    ctx.fillText(text, x, y);
    const width = ctx.measureText(text).width;
    ctx.textAlign = 'left';
    return width;
  },

  // Formelzeichen kursiv mit Index, z. B. M_z(x). Liefert die Breite.
  _drawSymbol(ctx, x, y, size, suffix = '') {
    const { sym, sub } = DIAGRAM_KINDS[this.challenge.diagram_kind];
    const opts = { family: EXAM.serif, style: 'italic', align: 'left' };
    let dx = this._text(ctx, sym, x, y, { ...opts, size });
    if (sub) dx += this._text(ctx, sub, x + dx, y + size * 0.25, { ...opts, size: size * 0.7 });
    if (suffix) dx += this._text(ctx, suffix, x + dx, y, { ...opts, size });
    return dx;
  },

  // Fragetext mit Umbruch. Liefert die Unterkante.
  _drawQuestion(ctx, w) {
    const kind = DIAGRAM_KINDS[this.challenge.diagram_kind];
    const where = this.challenge.challenge_type === 'beam' ? 'im Balken A-B.' : 'in allen Stäben.';
    const width = Math.min(w - 32, 900), x0 = (w - width) / 2;
    const size = w < 640 ? 16 : 18, lineHeight = size * 1.35;
    const symbol = Symbol('Formelzeichen');
    const words = ['Man', 'bestimme', 'den', 'Verlauf', ...kind.name.split(' '), symbol, ...where.split(' ')];
    let x = x0, y = 14 + size;
    ctx.font = `${size}px ${EXAM.serif}`;
    const space = ctx.measureText(' ').width;
    for (const word of words) {
      ctx.font = `${size}px ${EXAM.serif}`;
      const wordWidth = ctx.measureText(word === symbol ? 'Mz(x)' : word).width;
      if (x > x0 && x + wordWidth > x0 + width) { x = x0; y += lineHeight; }
      x += space + (word === symbol
        ? this._drawSymbol(ctx, x, y, size, '(x)')
        : this._text(ctx, word, x, y, { size, family: EXAM.serif, align: 'left' }));
    }
    return y + 12;
  },

  // ===== Pfeile, Achsen, Bemassung =====

  // Pfeil mit schlanker, gefüllter Spitze; die Spitze liegt genau auf (x2, y2).
  _arrow(ctx, x1, y1, x2, y2, { width = 1.8, head = 11 } = {}) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len, uy = dy / len, nx = -uy * head * 0.38, ny = ux * head * 0.38;
    const bx = x2 - ux * head, by = y2 - uy * head;
    ctx.strokeStyle = EXAM.ink; ctx.fillStyle = EXAM.ink; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(bx, by); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2); ctx.lineTo(bx + nx, by + ny); ctx.lineTo(bx - nx, by - ny);
    ctx.closePath(); ctx.fill();
  },

  // x nach rechts, y nach unten, z in die Ebene hinein (Kreis mit Kreuz).
  _drawCoordSystem(ctx, x, y) {
    const r = 5, d = r * Math.SQRT1_2;
    this._arrow(ctx, x + r, y, x + 32, y, { width: 1.3, head: 8 });
    this._arrow(ctx, x, y + r, x, y + 32, { width: 1.3, head: 8 });
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d);
    ctx.moveTo(x + d, y - d); ctx.lineTo(x - d, y + d); ctx.stroke();
    const opts = { size: 14, family: EXAM.serif, style: 'italic' };
    this._text(ctx, 'x', x + 39, y + 4, opts);
    this._text(ctx, 'y', x + 9, y + 34, opts);
    this._text(ctx, 'z', x - 4, y - 9, opts);
  },

  // Waagrechte Masskette: Striche an allen Stellen, Doppelpfeile dazwischen.
  _drawDimensions(ctx, xs, y, labels, size = 14) {
    ctx.strokeStyle = EXAM.ink; ctx.lineWidth = 1;
    for (const x of xs) { ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6); ctx.stroke(); }
    for (let i = 0; i + 1 < xs.length; i++) {
      const mid = (xs[i] + xs[i + 1]) / 2;
      this._arrow(ctx, mid, y, xs[i], y, { width: 1, head: 7 });
      this._arrow(ctx, mid, y, xs[i + 1], y, { width: 1, head: 7 });
      ctx.font = `italic ${size}px ${EXAM.serif}`;
      if (ctx.measureText(labels[i]).width < xs[i + 1] - xs[i] - 4) {
        this._text(ctx, labels[i], mid, y + size + 2, { size, family: EXAM.serif, style: 'italic' });
      }
    }
  },

  // Stellen, an denen die Masskette eines Balkens unterbrochen ist.
  _beamStations(beam) {
    const stations = [0, ...beam.point_loads.map(load => load.x), beam.length];
    return [...new Set(stations)].sort((a, b) => a - b);
  },

  _stationLabels(stations) {
    return stations.slice(1).map((x, i) => `${+(x - stations[i]).toFixed(2)} m`);
  },

  // ===== Systeme =====

  _drawBeamSystem(ctx, left, right, y, { dimensions = true } = {}) {
    const beam = this.challenge.beam;
    const sx = x => left + (x / beam.length) * (right - left);

    ctx.strokeStyle = EXAM.ink; ctx.lineWidth = 3.5; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();

    for (const [x, label] of [[0, 'A'], [beam.length, 'B']]) {
      const inward = x < beam.length ? 1 : -1;
      const support = beam.supports.find(sup => sup.x === x);
      if (support) {
        DrawUtils.drawSupport(ctx, sx(x), y, support.support_type, {
          neighbors: [[sx(x) + inward, y]], stroke: EXAM.ink, fill: EXAM.paper, hinge: 5,
        });
      }
      if (support && support.support_type === 'fixed') this._text(ctx, label, sx(x), y - 35, { size: 16 });
      else this._text(ctx, label, sx(x) - inward * 17, y + 5, { size: 16 });
    }

    for (const q of beam.distributed_loads || []) this._drawDistributedLoad(ctx, sx(q.x_start), sx(q.x_end), y, q.q);
    for (const load of beam.point_loads) {
      const x = sx(load.x), room = load.force_x > 0 ? right - x : x - left;
      this._drawBeamLoad(ctx, x, y, load, room);
    }

    if (dimensions) {
      const stations = this._beamStations(beam);
      this._drawDimensions(ctx, stations.map(sx), y + 58, this._stationLabels(stations));
    }
  },

  // `room`: freie Balkenlänge in Richtung der Horizontalkraft.
  _drawBeamLoad(ctx, x, y, load, room) {
    const fx = load.force_x || 0, fy = load.force_y || 0;
    const opts = { size: 15, family: EXAM.serif, halo: true };
    if (Math.abs(fy) > 1e-6) {
      this._arrow(ctx, x, y - 60, x, y - 2, { width: 2.2, head: 13 });
      this._text(ctx, `F = ${Math.abs(fy)} kN`, x + 9, y - 48, { ...opts, align: 'left' });
    }
    if (Math.abs(fx) > 1e-6) {
      // Knapp über der Balkenachse, damit der Pfeil nicht im Balken verschwindet.
      const dir = Math.sign(fx);
      this._arrow(ctx, x + dir * 4, y - 9, x + dir * 46, y - 9, { width: 2.2, head: 13 });
      const label = `H = ${Math.abs(fx)} kN`;
      if (room > 96) this._text(ctx, label, x + dir * 9, y - 19, { ...opts, align: dir > 0 ? 'left' : 'right' });
      else this._text(ctx, label, x, y + 19, opts);
    }
  },

  _drawDistributedLoad(ctx, x1, x2, y, q) {
    const top = y - 34, n = Math.max(6, Math.round((x2 - x1) / 24));
    for (let i = 0; i <= n; i++) {
      const x = x1 + ((x2 - x1) * i) / n;
      this._arrow(ctx, x, top, x, y - 2, { width: 1.2, head: 8 });
    }
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x1, top); ctx.lineTo(x2, top); ctx.stroke();
    this._text(ctx, `q = ${Math.abs(q)} kN/m`, (x1 + x2) / 2, top - 8, { size: 15, family: EXAM.serif });
  },

  // Fachwerk oder Rahmen aus Knoten und Stäben, massstäblich.
  _drawJointSystem(ctx, area) {
    const system = this.challenge.truss || this.challenge.frame;
    if (!system) return;
    const isTruss = this.challenge.challenge_type === 'truss';
    const pts = this._visualPoints(system, area.left, area.top + 58, area.right, area.bottom - 58);
    this._drawBars(ctx, system, pts, 3);

    const directions = {};  // belegte Richtungen pro Knoten, für die Beschriftung
    const towards = (id, [ox, oy]) => {
      const [x, y] = pts[id], len = Math.hypot(ox - x, oy - y) || 1;
      directions[id].push([(ox - x) / len, (oy - y) / len]);
    };
    for (const joint of system.joints) directions[joint.joint_id] = [];
    for (const bar of system.bars) {
      towards(bar.start_id, pts[bar.end_id]);
      towards(bar.end_id, pts[bar.start_id]);
    }

    const supported = new Set();
    for (const { joint_id: id, support_type: type } of system.supports) {
      supported.add(id);
      const neighbors = system.bars
        .filter(b => b.start_id === id || b.end_id === id)
        .map(b => pts[b.start_id === id ? b.end_id : b.start_id]);
      DrawUtils.drawSupport(ctx, pts[id][0], pts[id][1], type,
        { neighbors, stroke: EXAM.ink, fill: EXAM.paper, hinge: 5 });
      directions[id].push(DrawUtils.supportDir(type, pts[id][0], pts[id][1], neighbors));
    }
    for (const bar of system.bars) {
      if (!(system.distributed_bars || []).includes(bar.bar_id)) continue;
      const [s, e] = [pts[bar.start_id], pts[bar.end_id]];
      this._drawDistributedLoad(ctx, Math.min(s[0], e[0]), Math.max(s[0], e[0]), Math.min(s[1], e[1]), 1);
    }
    const supportXs = system.supports.map(sup => pts[sup.joint_id][0]);
    for (const load of system.loads) {
      const x = pts[load.joint_id][0];
      const labelLeft = supportXs.some(sx => sx > x && sx - x < 100);
      this._drawJointLoad(ctx, pts[load.joint_id], load, directions[load.joint_id], labelLeft);
    }

    if (isTruss) this._drawHinges(ctx, system.joints.filter(j => !supported.has(j.joint_id)), pts, 5);
    system.joints.forEach((joint, i) => {
      const [x, y] = pts[joint.joint_id];
      const [dx, dy] = DrawUtils.freeDirection(directions[joint.joint_id]);
      this._text(ctx, String.fromCharCode(65 + i), x + dx * 17, y + dy * 17 + 5, { size: 16 });
    });
  },

  // Last ausserhalb des Systems zeichnen: ziehend, wenn in Kraftrichtung kein
  // Stab liegt, sonst von der Gegenseite auf den Knoten drückend.
  _drawJointLoad(ctx, [x, y], load, blocked, labelLeft) {
    const size = Math.hypot(load.fx, load.fy) || 1;
    const ux = load.fx / size, uy = load.fy / size;
    const pushing = blocked.some(([bx, by]) => bx * ux + by * uy > 0.1);
    const [t0, t1] = pushing ? [-50, -6] : [6, 50];
    this._arrow(ctx, x + ux * t0, y + uy * t0, x + ux * t1, y + uy * t1, { width: 2.2, head: 13 });
    const outward = pushing ? -1 : 1;
    blocked.push([ux * outward, uy * outward]);
    const label = `F = ${+size.toFixed(2)} kN`, opts = { size: 15, family: EXAM.serif, halo: true };
    if (Math.abs(ux) > Math.abs(uy)) {
      const dir = Math.sign(ux) * outward;
      this._text(ctx, label, x + dir * 16, y - 11, { ...opts, align: dir > 0 ? 'left' : 'right' });
    } else {
      const side = labelLeft && uy * outward > 0 ? -1 : 1;
      this._text(ctx, label, x + side * 9, y + uy * outward * 40 + 5, { ...opts, align: side > 0 ? 'left' : 'right' });
    }
  },

  _drawBars(ctx, system, pts, width) {
    ctx.strokeStyle = EXAM.ink; ctx.lineWidth = width; ctx.lineCap = 'round';
    for (const bar of system.bars) {
      const s = pts[bar.start_id], e = pts[bar.end_id];
      ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  },

  _drawHinges(ctx, joints, pts, radius) {
    ctx.strokeStyle = EXAM.ink; ctx.fillStyle = EXAM.paper; ctx.lineWidth = radius > 4 ? 2 : 1.3;
    for (const joint of joints) {
      const [x, y] = pts[joint.joint_id];
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  },

  // Knoten in das Rechteck einpassen und zentrieren, massstäblich oder in
  // einer Richtung bis `stretch`-fach gestreckt, wenn dort Platz leer bliebe.
  _visualPoints(system, left, top, right, bottom, stretch = 1) {
    const xs = system.joints.map(j => j.x), ys = system.joints.map(j => j.y);
    const minX = Math.min(...xs), minY = Math.min(...ys);
    const spanX = Math.max(...xs) - minX, spanY = Math.max(...ys) - minY;
    const fitX = (right - left) / Math.max(spanX, 1e-6), fitY = (bottom - top) / Math.max(spanY, 1e-6);
    const scaleX = Math.min(fitX, fitY * stretch), scaleY = Math.min(fitY, fitX * stretch);
    const ox = (left + right - spanX * scaleX) / 2, oy = (top + bottom - spanY * scaleY) / 2;
    return Object.fromEntries(system.joints.map(j =>
      [j.joint_id, [ox + (j.x - minX) * scaleX, oy + (j.y - minY) * scaleY]]));
  },
});
