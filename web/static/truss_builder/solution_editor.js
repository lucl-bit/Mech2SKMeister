'use strict';

// Builder: Verläufe von Hand einzeichnen (Lösung bearbeiten).

Object.assign(TrussBuilder.prototype, {
  // ===== MANUAL SOLUTION EDIT =====

  toggleEditMode() {
    if (!this.members.length) { this._setStatus('Erst Struktur bauen.'); return; }
    this.editMode = !this.editMode;
    if (this.editMode) {
      // Init manualSolution for every bar that has no entry yet
      for (const m of this.members) {
        if (!this.manualSolution[m.bar_id]) {
          this.manualSolution[m.bar_id] = {
            N: { start: 0, end: 0 },
            Q: { start: 0, end: 0 },
            M: { start: 0, end: 0 },
          };
        }
      }
      this.canvas.style.cursor = 'grab';
      this._setStatus('Beanspruchung bearbeiten: Handles ziehen. N/Q/M wechseln mit den Buttons.');
    } else {
      this.canvas.style.cursor = 'crosshair';
      this._setStatus('Bearbeitungsmodus verlassen.');
    }
    document.getElementById('btn-edit-solution').classList.toggle('btn-mode-active', this.editMode);
    this.requestRedraw();
  },

  _editBarAxes(bar_id) {
    const m = this.members.find(mb => mb.bar_id === bar_id);
    const s = this._nodeById(m.start_id), e = this._nodeById(m.end_id);
    const dx = e.x - s.x, dy = e.y - s.y;
    const len = Math.hypot(dx, dy);
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;
    return { s: [s.x, s.y], e: [e.x, e.y], nx, ny, len };
  },

  _editHandlePos(bar_id, which) {
    const { s, e, nx, ny } = this._editBarAxes(bar_id);
    const val = this.manualSolution[bar_id][this.mode][which];
    const base = which === 'start' ? s : e;
    return [base[0] + nx * val * 22, base[1] + ny * val * 22];
  },

  _editHitTest(mx, my) {
    if (!this.editMode) return null;
    for (const m of this.members) {
      for (const which of ['start', 'end']) {
        const [px, py] = this._editHandlePos(m.bar_id, which);
        if (Math.hypot(px - mx, py - my) < 15) return { bar_id: m.bar_id, which };
      }
    }
    return null;
  },

  _drawEditOverlay() {
    if (!this.editMode) return;
    const colors = { N: TB.green, Q: TB.purple, M: TB.red };
    const color = colors[this.mode];
    const ctx = this.ctx;

    for (const m of this.members) {
      const ms = this.manualSolution[m.bar_id];
      if (!ms) continue;
      const { s, e, nx, ny } = this._editBarAxes(m.bar_id);
      const vs = ms[this.mode].start, ve = ms[this.mode].end;
      const STEP = 22;
      const sx = s[0] + nx * vs * STEP, sy = s[1] + ny * vs * STEP;
      const ex = e[0] + nx * ve * STEP, ey = e[1] + ny * ve * STEP;

      ctx.fillStyle = color + '28'; ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.lineTo(ex, ey); ctx.lineTo(sx, sy);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();

      // Handles
      for (const which of ['start', 'end']) {
        const [px, py] = this._editHandlePos(m.bar_id, which);
        const val = ms[this.mode][which];
        const fill = val === 0 ? TB.paper : (val > 0 ? TB.green : TB.orange);
        ctx.fillStyle = fill; ctx.strokeStyle = color; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (val !== 0) {
          ctx.fillStyle = '#fff'; ctx.font = 'bold 10px Helvetica'; ctx.textAlign = 'center';
          ctx.fillText(val > 0 ? '+' : '−', px, py + 4); ctx.textAlign = 'left';
        }
      }
    }

    // Banner
    ctx.fillStyle = 'rgba(47,111,237,0.10)';
    ctx.fillRect(0, 0, this._cssW, 28);
    ctx.fillStyle = TB.blue; ctx.font = 'bold 12px Helvetica';
    ctx.fillText(`✏ Beanspruchung bearbeiten — ${this.mode}  (Handles ziehen, ±2 Stufen)`, 12, 18);
  },
});
