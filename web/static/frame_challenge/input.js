'use strict';

// Fachwerk Profi: Geometrie der Anfasser, Maus, Touch und Tastatur.

Object.assign(FrameChallenge.prototype, {
  _layout() {
    const w = this._cssW, h = this._cssH;
    // Ausdehnung aus den Knoten statt aus fixture.bbox: die gespeicherten
    // Boxen enthalten teils Leerraum, das System sass dann klein und schief.
    const pts = Object.values(this.fixture.nodes);
    const minX = Math.min(...pts.map(n => n.x)), minY = Math.min(...pts.map(n => n.y));
    const bb = {
      w: Math.max(...pts.map(n => n.x)) - minX,
      h: Math.max(...pts.map(n => n.y)) - minY,
    };
    // Keep the structure clear of the two-line header.  Point-load arrows
    // extend about 60 px beyond a node and support symbols about 45 px; the
    // old 80 px top margin clipped loads on the upper nodes of exam figures.
    // Breite Ansicht: links Platz fürs Koordinatensystem, rechts für den Tutor.
    const wide = w >= 700;
    const marginL = wide ? 160 : 105, marginR = wide ? 110 : 75, marginT = 150, marginB = 95;
    const availW = w - marginL - marginR;
    const availH = h - marginT - marginB;
    this.scale = Math.min(availW / (bb.w || 1), availH / (bb.h || 1));
    const drawW = bb.w * this.scale, drawH = bb.h * this.scale;
    this.origin = [marginL + (availW - drawW) / 2, marginT + (availH - drawH) / 2];
    this.pixelNodes = {};
    for (const [id, n] of Object.entries(this.fixture.nodes)) {
      this.pixelNodes[id] = [
        this.origin[0] + (n.x - minX) * this.scale,
        this.origin[1] + (n.y - minY) * this.scale,
      ];
    }
  },

  // ===== Handle position helpers =====
  _barAxes(barId) {
    const bar = this.fixture.bars.find(b => b.id === barId);
    const s = this.pixelNodes[bar.from], e = this.pixelNodes[bar.to];
    const dx = e[0] - s[0], dy = e[1] - s[1];
    const len = Math.hypot(dx, dy);
    const ux = dx / len, uy = dy / len;
    // Positive Verlaufswerte liegen auf der −lokal-y-Seite des Stabes —
    // das ist die Ordinatenrichtung der Prüfungsdiagramme (ETH Mech II, y↓).
    const nx = uy, ny = -ux;
    return { s, e, ux, uy, nx, ny, len };
  },

  // Die Griffe sitzen etwas vom Knoten entfernt auf dem Stab: so bleibt
  // sichtbar, ob der Knoten Gelenk oder Schweissstelle ist, und Griffe
  // benachbarter Stäbe liegen nicht übereinander.
  _handlePos(barId, which) {
    const { s, e, ux, uy, nx, ny, len } = this._barAxes(barId);
    const a = this.answers[barId];
    const inset = Math.min(26, len * 0.3);
    const [base, val] = which === 'mid' ? [[(s[0] + e[0]) / 2, (s[1] + e[1]) / 2], a.mid || 0]
      : which === 'start' ? [[s[0] + ux * inset, s[1] + uy * inset], a.start]
        : [[e[0] - ux * inset, e[1] - uy * inset], a.end];
    return [base[0] + nx * val * LEVEL_STEP, base[1] + ny * val * LEVEL_STEP];
  },

  _hitTestHandles(mx, my) {
    const paraM = this.fixture.parabolicBars?.M || [];
    const paraQ = this.fixture.parabolicBars?.Q || [];
    for (const bar of this.fixture.bars) {
      const hasMid = (paraM.includes(bar.id) && this.kind === 'M') ||
                     (paraQ.includes(bar.id) && this.kind === 'Q');
      const whichList = hasMid ? ['start', 'mid', 'end'] : ['start', 'end'];
      for (const which of whichList) {
        const [px, py] = this._handlePos(bar.id, which);
        if (Math.hypot(px - mx, py - my) < HANDLE_RADIUS + 6) return { barId: bar.id, which };
      }
    }
    return null;
  },

  _onDown(e) {
    const r = this.canvas.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    if (this.cutMode) {
      this.cutDragging = true;
      this.cut = null;
      this.cutLine = { x1: mx, y1: my, x2: mx, y2: my };
      if (e.pointerId !== undefined) this.canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    const hit = this._hitTestHandles(mx, my);
    if (hit) {
      this.dragging = hit;
      this.canvas.style.cursor = 'grabbing';
      if (e.pointerId !== undefined) this.canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
  },

  _onMove(e) {
    const r = this.canvas.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    if (this.cutDragging) {
      this.cutLine.x2 = mx; this.cutLine.y2 = my;
      this.draw();
      return;
    }
    if (this.dragging) {
      const { barId, which } = this.dragging;
      const { s, e: end, nx, ny } = this._barAxes(barId);
      let base;
      if (which === 'mid') base = [(s[0] + end[0]) / 2, (s[1] + end[1]) / 2];
      else base = which === 'start' ? s : end;
      // Project (mouse - base) onto normal axis
      const proj = (mx - base[0]) * nx + (my - base[1]) * ny;
      const level = Math.max(-MAX_LEVEL, Math.min(MAX_LEVEL, Math.round(proj / LEVEL_STEP)));
      this.answers[barId][which] = level;
      this.results = null;
      this.draw();
    } else {
      const hit = this._hitTestHandles(mx, my);
      this.canvas.style.cursor = hit ? 'grab' : 'pointer';
    }
  },

  _onUp() {
    if (this.cutDragging) {
      this.cutDragging = false;
      this.cut = this._computeCut(this.cutLine);
      if (!this.cut) {
        this._updateStatus('Kein Stab getroffen — Linie quer durch die Struktur ziehen.');
      } else {
        const n = this.cut.cutBars.length;
        this._updateStatus(n <= 3
          ? `Schnitt durch ${n} St${n === 1 ? 'ab' : 'äbe'} — klassischer Ritter-Schnitt.`
          : `Schnitt durch ${n} Stäbe — für einen Ritter-Schnitt maximal 3 schneiden.`);
      }
      this.draw();
      return;
    }
    if (this.dragging) {
      this.dragging = null;
      this.canvas.style.cursor = 'pointer';
      this.draw();
    }
  },

  _onKey(e) {
    if (e.key === 'Escape' && this.cutMode) this.toggleCutMode();
  },
});
