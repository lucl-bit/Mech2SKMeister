'use strict';

// Builder: System, Lasten, Reaktionen und Verläufe zeichnen.

Object.assign(TrussBuilder.prototype, {
  // ===== DRAWING =====

  redraw() {
    const w = this._cssW || this.canvas.width, h = this._cssH || this.canvas.height;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    if (this._staticLayer) ctx.drawImage(this._staticLayer, 0, 0, w, h);

    // Hover halo on nearest node
    if (this.hoverNode && this.tool !== 'node') {
      ctx.fillStyle = TB.hoverHalo;
      ctx.beginPath(); ctx.arc(this.hoverNode.x, this.hoverNode.y, 18, 0, Math.PI * 2); ctx.fill();
    }
    // Ghost preview for placing nodes
    if ((this.tool === 'node' || (this.tool === 'draw' && !this.hoverNode)) && this.hoverPos) {
      const gx = this._snap(this.hoverPos[0]), gy = this._snap(this.hoverPos[1]);
      ctx.strokeStyle = 'rgba(47,111,237,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.arc(gx, gy, 8, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    // Preview line for member tool
    if ((this.tool === 'member' || this.tool === 'draw') && this.activeMemberStart !== null && this.hoverPos) {
      const s = this._nodeById(this.activeMemberStart);
      // Vorschau snappt auf den Knoten, der beim Klick getroffen würde
      const target = (this.hoverNode && this.hoverNode.node_id !== this.activeMemberStart)
        ? [this.hoverNode.x, this.hoverNode.y]
        : this.hoverPos;
      ctx.strokeStyle = TB.blue; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(target[0], target[1]); ctx.stroke();
      ctx.setLineDash([]);
    }

    for (let i = 0; i < this.members.length; i++) {
      const mem = this.members[i];
      const s = this._nodeById(mem.start_id), e = this._nodeById(mem.end_id);
      ctx.strokeStyle = TB.beam; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y); ctx.stroke();
      const br = this.beamResults[mem.bar_id];
      const nf = this.memberForces[mem.bar_id];
      if (br) this._drawBeamResponse(s, e, br);
      else if (nf !== undefined) this._drawMemberResponse(s, e, nf);
    }

    for (const [id, type] of Object.entries(this.supports)) {
      const n = this._nodeById(Number(id));
      if (n) this._drawSupport(n.x, n.y, type, Number(id));
    }
    for (const id of this.freeEnds) {
      const n = this._nodeById(id);
      if (n) this._drawFreeEnd(n.x, n.y, id);
    }
    for (const load of Object.values(this.loads)) {
      const n = this._nodeById(load.node_id);
      if (n) this._drawLoad(n.x, n.y, load.fx, load.fy);
    }
    for (const lz of Object.values(this.loadsZ)) {
      const n = this._nodeById(lz.node_id);
      if (n) this._drawZLoad(n.x, n.y, lz.direction, lz.node_id);
    }
    for (const dl of Object.values(this.distributedLoads)) {
      const bar = this.members.find(m => m.bar_id === dl.bar_id);
      if (!bar) continue;
      const s = this._nodeById(bar.start_id), e = this._nodeById(bar.end_id);
      if (s && e) this._drawDistributedLoad(s.x, s.y, e.x, e.y);
    }
    this._drawReactions();
    this._drawEditOverlay();

    if (this.activeLoadNodeId !== null && this.previewLoadEnd) {
      const n = this._nodeById(this.activeLoadNodeId);
      ctx.strokeStyle = TB.orange; ctx.fillStyle = TB.orange; ctx.lineWidth = 3;
      this._arrow(n.x, n.y, this.previewLoadEnd[0], this.previewLoadEnd[1]);
    }

    for (const n of this.nodes) {
      const isWeld = this.welds.has(n.node_id);
      const isActive = n.node_id === this.activeMemberStart;
      if (this.supports[n.node_id] === 'fixed') {
        // Der Stab endet an der Wand: kein Gelenkkreis, nur ein Punkt zum Anfassen.
        ctx.fillStyle = isActive ? TB.beam : TB.blue;
        ctx.beginPath(); ctx.arc(n.x, n.y, 5, 0, Math.PI * 2); ctx.fill();
      } else if (isWeld) {
        ctx.fillStyle = isActive ? TB.blue : TB.beam;
        ctx.strokeStyle = TB.beam; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.rect(n.x - 7, n.y - 7, 14, 14); ctx.fill(); ctx.stroke();
      } else {
        const fill = isActive ? TB.blue : TB.paper;
        ctx.strokeStyle = TB.blue; ctx.fillStyle = fill; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(n.x, n.y, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      const [ox, oy] = this._nodeLabelOffset(n);
      ctx.fillStyle = TB.muted; ctx.font = 'bold 10px Helvetica'; ctx.textAlign = 'center';
      ctx.fillText(String(n.node_id), n.x + ox, n.y + oy);
      ctx.textAlign = 'left';
    }
  },

  _drawCoordSystemOn(ctx, x, y) {
    const arrow = (x1, y1, x2, y2) => {
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
      const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - ux * 14 + nx * 6, y2 - uy * 14 + ny * 6);
      ctx.lineTo(x2 - ux * 14 - nx * 6, y2 - uy * 14 - ny * 6);
      ctx.closePath(); ctx.fill();
    };
    ctx.strokeStyle = TB.text; ctx.fillStyle = TB.text; ctx.lineWidth = 3;
    arrow(x, y, x + 72, y);
    arrow(x, y, x, y + 72);
    ctx.font = 'bold 13px Helvetica';
    ctx.fillText('x', x + 80, y + 5);
    ctx.fillText('y', x - 5, y + 90);
  },

  // Wandseite aus der Prüfungsvorlage, solange der Knoten seinen Namen behält.
  _wallSideOf(nodeId) {
    const label = (this._labelByNodeId || {})[nodeId];
    return ((this._passthrough && this._passthrough.wallSide) || {})[label];
  },

  _drawSupport(x, y, type, nodeId) {
    DrawUtils.drawSupport(this.ctx, x, y, type, {
      neighbors: this._neighborsOf(nodeId),
      wallSide: this._wallSideOf(nodeId),
      stroke: TB.blue, fill: '#E8F0FF', scale: 1.15,
      offset: this.welds.has(nodeId) ? 7 : 0,
    });
  },

  // Beschriftung in die freieste Richtung: weg von Stäben, Lager und Kräften.
  _nodeLabelOffset(n) {
    const id = n.node_id, type = this.supports[id];
    const nb = this._neighborsOf(id);
    const blocked = nb.map(([ox, oy]) => {
      const len = Math.hypot(ox - n.x, oy - n.y) || 1;
      return [(ox - n.x) / len, (oy - n.y) / len];
    });
    if (type) blocked.push(DrawUtils.supportDir(type, n.x, n.y, nb, this._wallSideOf(id)));
    for (const load of Object.values(this.loads)) {
      if (load.node_id !== id) continue;
      const len = Math.hypot(load.fx, load.fy) || 1;
      blocked.push([load.fx / len, load.fy / len]);
    }
    for (const [axis, dir] of [['rx', [1, 0]], ['ry', [0, 1]]]) {
      const value = this.reactions[`${axis}:${id}`] || 0;
      if (Math.abs(value) > 1e-6) blocked.push(dir.map(c => c * Math.sign(value)));
    }
    if (this.freeEnds.has(id)) blocked.push(this._awayVec(id) || [0, -1]);
    const d = DrawUtils.freeDirection(blocked);
    const dist = type === 'fixed' ? 42 : 18;
    return [d[0] * dist, d[1] * dist + 3];
  },

  _drawFreeEnd(x, y, nodeId) {
    const ctx = this.ctx;
    const [ax, ay] = this._awayVec(nodeId) || [0, -1];
    // Querstrich senkrecht zur Weg-Richtung, Text dahinter
    const px = -ay, py = ax;
    ctx.strokeStyle = TB.muted; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + ax * 16 - px * 12, y + ay * 16 - py * 12);
    ctx.lineTo(x + ax * 16 + px * 12, y + ay * 16 + py * 12);
    ctx.stroke();
    ctx.fillStyle = TB.muted; ctx.font = 'bold 10px Helvetica'; ctx.textAlign = 'center';
    ctx.fillText('frei', x + ax * 30, y + ay * 30 + 3); ctx.textAlign = 'left';
  },

  // Anzeige-Endpunkt eines Kraftpfeils: Richtung aus (fx, fy), Länge mit
  // Mindestmaß — normierte Kräfte (Betrag ~1) wären sonst unsichtbar klein.
  // Zeichnung und Hit-Test benutzen dieselbe Geometrie.
  _loadArrowEnd(x, y, fx, fy) {
    const scale = this.SNAP / 5.0;
    const mag = Math.hypot(fx, fy) || 1;
    const len = Math.max(mag * scale, 1.5 * this.SNAP);
    return [x + (fx / mag) * len, y + (fy / mag) * len];
  },

  _drawLoad(x, y, fx, fy) {
    const ctx = this.ctx;
    const [ex, ey] = this._loadArrowEnd(x, y, fx, fy);
    ctx.strokeStyle = TB.load; ctx.fillStyle = TB.load; ctx.lineWidth = 3;
    this._arrow(x, y, ex, ey);
    // Label hinter der Pfeilspitze in Pfeilrichtung — überdeckt nie den Schaft,
    // egal in welche Richtung die Kraft zeigt.
    const len = Math.hypot(ex - x, ey - y) || 1;
    const ux = (ex - x) / len, uy = (ey - y) / len;
    ctx.font = 'bold 11px Helvetica';
    ctx.textAlign = ux < -0.35 ? 'right' : (ux > 0.35 ? 'left' : 'center');
    ctx.fillText(`(${fx}, ${fy}) kN`, ex + ux * 14, ey + uy * 14 + (uy > 0.35 ? 10 : uy < -0.35 ? -4 : 4));
    ctx.textAlign = 'left';
  },

  _drawZLoad(x, y, direction, nodeId) {
    const ctx = this.ctx;
    const [ax, ay] = this._awayVec(nodeId) || [0.7, -0.7];
    const r = 13, cx = x + ax * 30, cy = y + ay * 30;
    ctx.strokeStyle = TB.load; ctx.fillStyle = TB.paper; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 2.5;
    if (direction === 'into') {
      ctx.strokeStyle = TB.load;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.6, cy - r * 0.6); ctx.lineTo(cx + r * 0.6, cy + r * 0.6);
      ctx.moveTo(cx + r * 0.6, cy - r * 0.6); ctx.lineTo(cx - r * 0.6, cy + r * 0.6);
      ctx.stroke();
    } else {
      ctx.fillStyle = TB.load;
      ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = TB.load; ctx.font = 'bold 10px Helvetica';
    ctx.fillText(direction === 'into' ? '⊗ Z' : '⊙ Z', cx + r + 4, cy + 4);
    ctx.strokeStyle = TB.load; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cx - r * 0.7, cy + r * 0.7); ctx.stroke();
    ctx.setLineDash([]);
  },

  _drawDistributedLoad(x1, y1, x2, y2) {
    const ctx = this.ctx;
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 1e-9) return;
    const nx = -dy / len, ny = dx / len;  // CCW 90° normal
    const off = 28;
    // offset line (on the -normal side = "above" for horizontal bars going right)
    const ax = nx * (-off), ay = ny * (-off);
    ctx.strokeStyle = TB.load; ctx.fillStyle = TB.load; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x1 + ax, y1 + ay); ctx.lineTo(x2 + ax, y2 + ay); ctx.stroke();
    const N = 6;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const px = x1 + (x2 - x1) * t + ax, py = y1 + (y2 - y1) * t + ay;
      const qx = x1 + (x2 - x1) * t,      qy = y1 + (y2 - y1) * t;
      this._arrow(px, py, qx - nx * 4, qy - ny * 4);
    }
    ctx.fillStyle = TB.load; ctx.font = 'bold 11px Helvetica';
    ctx.fillText('q', (x1 + x2) / 2 + nx * (-off - 12), (y1 + y2) / 2 + ny * (-off - 12));
  },

  _drawReactions() {
    for (const [name, value] of Object.entries(this.reactions)) {
      const [axis, rawId] = name.split(':');
      const n = this._nodeById(Number(rawId));
      if (!n) continue;
      if (axis === 'mz') { this._drawMomentReaction(n.x, n.y, value); continue; }
      const fx = axis === 'rx' ? value : 0;
      const fy = axis === 'ry' ? value : 0;
      if (Math.abs(fx) < 1e-6 && Math.abs(fy) < 1e-6) continue;
      const scale = this.SNAP / 5.0;
      const ex = n.x + fx * scale, ey = n.y + fy * scale;
      const ctx = this.ctx;
      ctx.strokeStyle = TB.blue; ctx.fillStyle = TB.blue; ctx.lineWidth = 3;
      this._arrow(n.x, n.y, ex, ey);
      // Pfeil zeigt die Wirkrichtung, Label den Betrag — kein "-5 nach oben".
      const dirGlyph = axis === 'rx' ? (value > 0 ? '→' : '←') : (value > 0 ? '↓' : '↑');
      ctx.font = 'bold 10px Helvetica';
      ctx.fillText(`${axis === 'rx' ? 'H' : 'V'} = ${Math.abs(value).toFixed(2)} kN ${dirGlyph}`, ex + 8, ey);
    }
  },

  _drawMomentReaction(x, y, value) {
    const ctx = this.ctx;
    ctx.strokeStyle = TB.red; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 42, 0.44, value >= 0 ? 4.80 : -0.80, value < 0);
    ctx.stroke();
    ctx.fillStyle = TB.red; ctx.font = 'bold 10px Helvetica'; ctx.textAlign = 'center';
    ctx.fillText(`MZ=${value >= 0 ? '+' : ''}${value.toFixed(2)}`, x, y - 54); ctx.textAlign = 'left';
  },

  _drawMemberResponse(s, e, force) {
    if (this.mode === 'M' || this.mode === 'Q') { this._drawZeroResponse(s, e, this.mode); return; }
    if (Math.abs(force) < 1e-6) { this._drawZeroResponse(s, e, 'N'); return; }
    const dx = e.x - s.x, dy = e.y - s.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) return;
    // Positive Werte auf der Ordinaten-Seite der Prüfungsdiagramme (−lokal-y)
    const nx = dy / len, ny = -dx / len;
    const sign = force > 0 ? 1 : -1;
    const off = sign * Math.min(62, 18 + Math.abs(force) * 3);
    const sx = s.x + nx * off, sy = s.y + ny * off;
    const ex = e.x + nx * off, ey = e.y + ny * off;
    const fill = force > 0 ? '#E4F4EA' : '#FFF0DF';
    const outline = force > 0 ? TB.green : TB.orange;
    const ctx = this.ctx;
    ctx.fillStyle = fill; ctx.strokeStyle = outline; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y); ctx.lineTo(ex, ey); ctx.lineTo(sx, sy);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    this._responseLabel((s.x + e.x + sx + ex) / 4, (s.y + e.y + sy + ey) / 4, force > 0 ? '+' : '-', outline);
    this._valueLabel((sx + ex) / 2, (sy + ey) / 2, `N=${force >= 0 ? '+' : ''}${force.toFixed(2)}`, outline);
  },

  _drawBeamResponse(s, e, br) {
    if (this.mode === 'N') this._drawLinearResponse(s, e, br.N_start, br.N_end, 'N');
    else if (this.mode === 'Q') this._drawLinearResponse(s, e, br.Q_start, br.Q_end, 'Q');
    else this._drawLinearResponse(s, e, br.M_start, br.M_end, 'M');
  },

  _drawLinearResponse(s, e, v_start, v_end, mode) {
    const colors = { N: TB.green, Q: TB.purple, M: TB.red };
    const fills  = { N: { pos: '#E4F4EA', neg: '#FFF0DF' }, Q: { pos: '#F0EAFE', neg: '#F0EAFE' }, M: { pos: '#FDECEC', neg: '#FDECEC' } };
    const color  = colors[mode];

    if (Math.abs(v_start) < 1e-6 && Math.abs(v_end) < 1e-6) { this._drawZeroResponse(s, e, mode); return; }

    const dx = e.x - s.x, dy = e.y - s.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) return;
    // Positive Werte auf der Ordinaten-Seite der Prüfungsdiagramme (−lokal-y)
    const nx = dy / len, ny = -dx / len;

    const maxAbs = Math.max(Math.abs(v_start), Math.abs(v_end));
    const scale  = Math.min(68, 20 + maxAbs * 2.5) / maxAbs;
    const sx = s.x + nx * v_start * scale, sy = s.y + ny * v_start * scale;
    const ex = e.x + nx * v_end   * scale, ey = e.y + ny * v_end   * scale;

    const dominant = Math.abs(v_start) >= Math.abs(v_end) ? v_start : v_end;
    const fill = mode === 'M' ? fills.M.pos : (dominant >= 0 ? fills[mode].pos : fills[mode].neg);

    const ctx = this.ctx;
    ctx.fillStyle = fill; ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y); ctx.lineTo(ex, ey); ctx.lineTo(sx, sy);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();

    const mid = (v_start + v_end) / 2;
    this._responseLabel((s.x + e.x + sx + ex) / 4, (s.y + e.y + sy + ey) / 4, mid >= 0 ? '+' : '-', color);
    this._valueLabel(sx, sy, `${mode}=${v_start >= 0 ? '+' : ''}${v_start.toFixed(2)}`, color);
    if (Math.abs(v_end - v_start) > 0.05) {
      this._valueLabel(ex, ey, `${mode}=${v_end >= 0 ? '+' : ''}${v_end.toFixed(2)}`, color);
    }
  },

  _drawZeroResponse(s, e, mode) {
    const colors = { M: TB.red, Q: TB.purple, N: TB.green };
    const ctx = this.ctx;
    ctx.strokeStyle = colors[mode]; ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y); ctx.stroke();
    ctx.setLineDash([]);
    this._valueLabel((s.x + e.x) / 2, (s.y + e.y) / 2 - 20, `${mode}=0`, colors[mode]);
  },

  _responseLabel(x, y, text, color) {
    const ctx = this.ctx;
    ctx.strokeStyle = color; ctx.fillStyle = TB.paper; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.font = 'bold 15px Helvetica'; ctx.textAlign = 'center';
    ctx.fillText(text, x, y + 6); ctx.textAlign = 'left';
  },

  _valueLabel(x, y, text, color) {
    const ctx = this.ctx;
    ctx.fillStyle = TB.paper; ctx.strokeStyle = TB.border; ctx.lineWidth = 1;
    ctx.fillRect(x - 44, y - 13, 88, 26);
    ctx.strokeRect(x - 44, y - 13, 88, 26);
    ctx.fillStyle = color; ctx.font = 'bold 10px Helvetica'; ctx.textAlign = 'center';
    ctx.fillText(text, x, y + 4); ctx.textAlign = 'left';
  },

  _arrow(x1, y1, x2, y2) {
    const ctx = this.ctx;
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - ux * 14 + nx * 6, y2 - uy * 14 + ny * 6);
    ctx.lineTo(x2 - ux * 14 - nx * 6, y2 - uy * 14 - ny * 6);
    ctx.closePath(); ctx.fill();
  },
});
