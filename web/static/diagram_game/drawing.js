'use strict';

// The Basics und Speed Run: Aufgabenstellung zeichnen (Balken, Fachwerk, Rahmen).

Object.assign(DiagramGame.prototype, {
  // ===== MAIN DRAWING (unchanged from original) =====

  draw() {
    const w = this._cssW || this.canvas.width, h = this._cssH || this.canvas.height;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    this._drawGrid(w, h);
    this._drawCoordSystem(44, h - 130);
    if (!this.challenge) return;
    this._drawHeader(w);
    if (this.challenge.challenge_type === 'beam') this._drawBeam(w, 118);
    else if (this.challenge.challenge_type === 'truss') this._drawTrussSystem(w, 122);
    else if (this.challenge.challenge_type === 'frame') this._drawFrameSystem(w, 122);
    this._drawOptions(w, h);
  },

  _drawGrid(w, h) {
    const ctx = this.ctx, minor = 24, major = 96;
    ctx.lineWidth = 1;
    for (let x = 0; x <= w + minor; x += minor) {
      ctx.strokeStyle = (x % major === 0) ? C.gridMajor : C.gridMinor;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h + minor; y += minor) {
      ctx.strokeStyle = (y % major === 0) ? C.gridMajor : C.gridMinor;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  },

  _drawCoordSystem(x, y) {
    const ctx = this.ctx;
    ctx.strokeStyle = C.text; ctx.fillStyle = C.text; ctx.lineWidth = 3;
    this._arrowLine(x, y, x + 72, y);
    this._arrowLine(x, y, x, y + 72);
    ctx.font = 'bold 13px Helvetica';
    ctx.fillText('x', x + 80, y + 5);
    ctx.fillText('y', x - 5, y + 86);
  },

  _drawHeader(w) {
    if (!this.challenge) return;
    const ctx = this.ctx;
    const color = this._diagramColor();
    ctx.fillStyle = color; ctx.font = 'bold 44px Helvetica';
    ctx.textAlign = 'left';
    ctx.fillText(this.challenge.diagram_kind, 42, 55);
    ctx.fillStyle = C.text; ctx.font = 'bold 18px Helvetica';
    ctx.fillText(this.challenge.title, 108, 50);
    ctx.fillStyle = C.muted; ctx.font = 'bold 12px Helvetica';
    ctx.textAlign = 'right';
    ctx.fillText('Wähle A, B oder C', w - 42, 50);
    ctx.textAlign = 'left';
  },

  _drawBeam(w, y) {
    const ch = this.challenge, beam = ch.beam;
    if (!beam) return;
    const ctx = this.ctx;
    const start = 150, end = w - 190;
    const scale = (end - start) / beam.length;
    const sx = xv => start + xv * scale;

    ctx.strokeStyle = C.beam; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(start, y); ctx.lineTo(end, y); ctx.stroke();
    ctx.strokeStyle = C.muted; ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(start, y - 9); ctx.lineTo(end, y - 9); ctx.stroke();
    ctx.setLineDash([]);

    for (const sup of beam.supports) this._drawBeamSupport(sx(sup.x), y, sup.support_type, sup.label);

    if (ch.system_type === 'cantilever_left') {
      ctx.fillStyle = C.muted; ctx.font = 'bold 11px Helvetica'; ctx.textAlign = 'right';
      ctx.fillText('freies Ende', end + 50, y + 38); ctx.textAlign = 'left';
    }

    const distributed = beam.distributed_loads || [];
    for (const q of distributed) {
      this._drawBeamDistributedLoad(sx(q.x_start), sx(q.x_end), y, q.q);
    }

    for (const load of beam.point_loads) {
      const lx = sx(load.x);
      const fy = load.force_y, fx = load.force_x || 0;
      if (Math.abs(fy) > 1e-6) {
        ctx.strokeStyle = C.load; ctx.fillStyle = C.load; ctx.lineWidth = 3;
        this._arrowLine(lx, y - 72, lx, y - 14);
        ctx.font = 'bold 12px Helvetica';
        ctx.fillText(`${Math.abs(fy)} kN`, lx + 10, y - 62);
      }
      if (Math.abs(fx) > 1e-6) {
        ctx.strokeStyle = C.orange; ctx.fillStyle = C.orange; ctx.lineWidth = 3;
        const dir = fx > 0 ? 1 : -1;
        this._arrowLine(lx - dir * 60, y, lx - dir * 10, y);
        ctx.font = 'bold 12px Helvetica';
        ctx.fillText(`${Math.abs(fx)} kN`, lx + (dir > 0 ? -80 : 14), y - 10);
      }
    }
  },

  _drawBeamDistributedLoad(x1, x2, y, qValue) {
    const ctx = this.ctx;
    const top = y - 56;
    ctx.strokeStyle = C.load; ctx.fillStyle = C.load; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x1, top); ctx.lineTo(x2, top); ctx.stroke();
    const span = x2 - x1;
    const n = Math.max(4, Math.min(10, Math.round(span / 36)));
    for (let i = 0; i <= n; i++) {
      const x = x1 + (span * i) / n;
      this._arrowLine(x, top, x, y - 8);
    }
    ctx.font = 'bold 12px Helvetica'; ctx.textAlign = 'center';
    ctx.fillText('q = ' + Math.abs(qValue) + ' kN/m', (x1 + x2) / 2, top - 6);
    ctx.textAlign = 'left';
  },

  _drawBeamSupport(x, y, type, label) {
    const ctx = this.ctx;
    if (type === 'fixed') {
      const wx = x - 18;
      ctx.strokeStyle = C.beam; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(wx, y - 46); ctx.lineTo(wx, y + 46); ctx.stroke();
      ctx.lineWidth = 2;
      for (let off = -42; off <= 47; off += 12) {
        ctx.beginPath(); ctx.moveTo(wx - 18, y + off + 10); ctx.lineTo(wx, y + off); ctx.stroke();
      }
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(wx, y); ctx.lineTo(x + 18, y); ctx.stroke();
      ctx.fillStyle = C.muted; ctx.font = 'bold 11px Helvetica'; ctx.textAlign = 'center';
      ctx.fillText(label, wx - 8, y + 68); ctx.textAlign = 'left';
      return;
    }
    ctx.strokeStyle = C.beam; ctx.fillStyle = '#F8FAFE'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y + 8); ctx.lineTo(x - 16, y + 36); ctx.lineTo(x + 16, y + 36);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (type === 'roller') {
      ctx.beginPath(); ctx.arc(x - 10, y + 44, 5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + 10, y + 44, 5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 24, y + 52); ctx.lineTo(x + 24, y + 52); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(x - 22, y + 39); ctx.lineTo(x + 22, y + 39); ctx.stroke();
    }
    ctx.fillStyle = C.muted; ctx.font = 'bold 11px Helvetica'; ctx.textAlign = 'center';
    ctx.fillText(label, x, y + 62); ctx.textAlign = 'left';
  },

  _drawTrussSystem(w, y) {
    const truss = this.challenge.truss;
    if (!truss) return;
    const narrow = w < 700;
    const pts = this._visualPoints(truss, narrow ? 45 : 150, y, narrow ? w - 45 : w - 190, y + 92);
    const ctx = this.ctx;
    ctx.strokeStyle = C.beam; ctx.lineWidth = 5;
    for (const bar of truss.bars) {
      const s = pts[bar.start_id], e = pts[bar.end_id];
      ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
    }
    for (const sup of truss.supports) {
      const [px, py] = pts[sup.joint_id];
      if (sup.support_type === 'roller') this._drawSimpleRoller(px, py);
      else this._drawSimplePin(px, py);
    }
    for (const load of truss.loads) {
      const [px, py] = pts[load.joint_id];
      ctx.strokeStyle = C.load; ctx.fillStyle = C.load; ctx.lineWidth = 3;
      // Last ausserhalb des Fachwerks zeichnen: ziehend, wenn in Kraftrichtung
      // kein Stab liegt, sonst von der Gegenseite auf den Knoten drückend.
      const size = Math.hypot(load.fx, load.fy) || 1;
      const ux = load.fx / size, uy = load.fy / size;
      const barAhead = truss.bars.some(b => {
        if (b.start_id !== load.joint_id && b.end_id !== load.joint_id) return false;
        const o = pts[b.start_id === load.joint_id ? b.end_id : b.start_id];
        return (o[0] - px) * ux + (o[1] - py) * uy > 0.1 * Math.hypot(o[0] - px, o[1] - py);
      });
      const [t0, t1] = barAhead ? [-52, -10] : [10, 52];
      this._arrowLine(px + ux * t0, py + uy * t0, px + ux * t1, py + uy * t1);
      ctx.font = 'bold 12px Helvetica';
      const far = barAhead ? t0 : t1;
      if (Math.abs(ux) > Math.abs(uy)) {
        ctx.textAlign = 'center';
        ctx.fillText(`${size} kN`, px + ux * (t0 + t1) / 2, py - 10);
        ctx.textAlign = 'left';
      } else {
        ctx.fillText(`${size} kN`, px + 10, py + uy * far * 0.8 + 4);
      }
    }
    for (const joint of truss.joints) {
      const [px, py] = pts[joint.joint_id];
      ctx.strokeStyle = C.blue; ctx.fillStyle = C.paper; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  },

  _drawFrameSystem(w, y) {
    const frame = this.challenge.frame;
    if (!frame) return;
    const pts = this._visualPoints(frame, 150, y, w - 190, y + 105);
    const ctx = this.ctx;
    ctx.strokeStyle = C.beam; ctx.lineWidth = 6;
    for (const bar of frame.bars) {
      const s = pts[bar.start_id], e = pts[bar.end_id];
      ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
    }
    for (const sup of frame.supports) {
      const [px, py] = pts[sup.joint_id];
      if (sup.support_type === 'fixed') this._drawSmallFixed(px, py);
      else if (sup.support_type === 'roller') this._drawSimpleRoller(px, py);
      else this._drawSimplePin(px, py);
    }
    for (const bar of frame.bars) {
      if (frame.distributed_bars.includes(bar.bar_id)) {
        const s = pts[bar.start_id], e = pts[bar.end_id];
        this._drawDistribLoad(s, e);
      }
    }
    for (const load of frame.loads) {
      const [px, py] = pts[load.joint_id];
      ctx.strokeStyle = C.load; ctx.fillStyle = C.load; ctx.lineWidth = 3;
      this._arrowLine(px, py - 54, px, py - 10);
      ctx.font = 'bold 12px Helvetica';
      ctx.fillText('F', px + 10, py - 48);
    }
    for (const joint of frame.joints) {
      const [px, py] = pts[joint.joint_id];
      ctx.strokeStyle = C.beam; ctx.fillStyle = C.paper; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  },

  _drawSimplePin(x, y) {
    const ctx = this.ctx;
    ctx.strokeStyle = C.beam; ctx.fillStyle = '#F8FAFE'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y + 10); ctx.lineTo(x - 16, y + 38); ctx.lineTo(x + 16, y + 38);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 23, y + 41); ctx.lineTo(x + 23, y + 41); ctx.stroke();
  },

  _drawSimpleRoller(x, y) {
    this._drawSimplePin(x, y);
    const ctx = this.ctx;
    ctx.beginPath(); ctx.arc(x - 9, y + 48, 5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 9, y + 48, 5, 0, Math.PI * 2); ctx.stroke();
  },

  _drawSmallFixed(x, y) {
    const ctx = this.ctx;
    const wx = x - 16;
    ctx.strokeStyle = C.beam; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(wx, y - 35); ctx.lineTo(wx, y + 35); ctx.stroke();
    ctx.lineWidth = 2;
    for (let off = -30; off <= 36; off += 12) {
      ctx.beginPath(); ctx.moveTo(wx - 13, y + off + 8); ctx.lineTo(wx, y + off); ctx.stroke();
    }
  },

  _drawDistribLoad(s, e) {
    const ctx = this.ctx;
    ctx.strokeStyle = C.load; ctx.fillStyle = C.load; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.5) / 5;
      const x = s[0] + (e[0] - s[0]) * t, y = s[1] + (e[1] - s[1]) * t;
      this._arrowLine(x, y - 40, x, y - 8);
    }
    ctx.font = 'bold 13px Helvetica'; ctx.textAlign = 'center';
    ctx.fillText('q', (s[0] + e[0]) / 2, s[1] - 48); ctx.textAlign = 'left';
  },

  _arrowLine(x1, y1, x2, y2) {
    const ctx = this.ctx;
    const dx = x2-x1, dy = y2-y1, len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx/len, uy = dy/len, nx = -uy, ny = ux;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - ux*14 + nx*6, y2 - uy*14 + ny*6);
    ctx.lineTo(x2 - ux*14 - nx*6, y2 - uy*14 - ny*6);
    ctx.closePath(); ctx.fill();
  },

  _diagramColor() {
    if (!this.challenge) return C.text;
    if (this.challenge.diagram_kind === 'N') return C.green;
    if (this.challenge.diagram_kind === 'Q') return C.purple;
    return C.red;
  },

  _loadRatio() {
    const ch = this.challenge;
    if (!ch || !ch.beam || !ch.beam.point_loads.length) return 0.5;
    return ch.beam.point_loads[0].x / ch.beam.length;
  },
});
