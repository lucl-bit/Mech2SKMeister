'use strict';

// The Basics und Speed Run: Antwortkarten mit den Verläufen zeichnen.

Object.assign(DiagramGame.prototype, {
  _drawOptions(w, h) {
    if (!this.challenge) return;
    const boxW = Math.min(480, w * 0.52);
    const x0 = (w - boxW) / 2;
    // Unter Fachwerk und Rahmen stehen Lager und hängende Lasten: Platz lassen,
    // damit kein Kasten sie verdeckt. Kästen und Abstände teilen sich den Rest,
    // so bleibt auch Antwort C auf niedrigen Bildschirmen sichtbar.
    const isBeam = this.challenge.challenge_type === 'beam';
    const count = this.challenge.options.length;
    const startY = isBeam ? Math.min(Math.max(240, h * 0.36), Math.max(200, h - 320)) : 284;
    const space = Math.max(180, h - startY - 14);
    const boxH = Math.min(isBeam ? 78 : 110, (space - (count - 1) * 12) / count);
    const gap = Math.min(64, (space - count * boxH) / Math.max(1, count - 1));
    // Niedriges, breites Fenster: nebeneinander statt gestapelt, sonst werden
    // die Kästen zu flach oder ragen unten hinaus.
    if (boxH < 72 && w >= 720) {
      const left = 150, col = (w - left - 24) / count;
      const rowH = Math.max(80, Math.min(120, h - startY - 14));
      this.challenge.options.forEach((opt, idx) => {
        this._drawOption(opt, left + idx * col + 48, startY, col - 60, rowH);
      });
      return;
    }
    this.challenge.options.forEach((opt, idx) => {
      this._drawOption(opt, x0, startY + idx * (boxH + gap), boxW, boxH);
    });
  },

  _drawOption(opt, x, y, w, h) {
    const ctx = this.ctx;
    const selected = opt.option_id === this.selectedId;
    const checked = this.checkedId !== null;
    let outline = C.border, lw = 2;
    if (checked && opt.is_correct) { outline = C.green; lw = 5; }
    else if (checked && selected && !opt.is_correct) { outline = C.red; lw = 5; }
    else if (selected) { outline = C.blue; lw = 4; }

    this.optionBoxes[opt.option_id] = { x, y, w, h };

    ctx.strokeStyle = outline; ctx.lineWidth = lw;
    ctx.fillStyle = C.paper;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 6); ctx.fill(); ctx.stroke();

    ctx.fillStyle = C.text; ctx.font = 'bold 20px Helvetica'; ctx.textAlign = 'center';
    ctx.fillText(opt.label, x - 34, y + h / 2 + 7); ctx.textAlign = 'left';

    const midY = y + h / 2;
    ctx.strokeStyle = C.muted; ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(x + 10, midY); ctx.lineTo(x + w - 10, midY); ctx.stroke();
    ctx.setLineDash([]);

    this._drawShape(opt.shape, x, y, w, h);
  },

  _drawShape(shape, x, y, w, h) {
    const ctx = this.ctx;
    const left = x + 12, right = x + w - 12;
    const center = y + h / 2, top = y + 10, bottom = y + h - 10;
    const color = this._diagramColor();
    const loadRatio = this._loadRatio();
    const loadAt = left + (right - left) * loadRatio;
    const halfAt = (left + right) / 2;

    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3;

    if (shape.startsWith('truss:')) { this._drawLineSystemOption(shape, x, y, w, h, 'truss'); return; }
    if (shape.startsWith('frame:')) { this._drawLineSystemOption(shape, x, y, w, h, 'frame'); return; }

    const line = (...pts) => {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        if (i === 0) ctx.moveTo(pts[i], pts[i+1]);
        else ctx.lineTo(pts[i], pts[i+1]);
      }
      ctx.stroke();
    };

    switch (shape) {
      case 'zero':
        line(left, center, right, center); break;

      case 'constant_positive':
        line(left, center, left, top, right, top, right, center);
        this._signBadge(halfAt, top + 16, '+', color); break;

      case 'constant_negative':
        line(left, center, left, bottom, right, bottom, right, center);
        this._signBadge(halfAt, bottom - 16, '-', color); break;

      case 'n_left_positive':
        line(left, center, left, top, loadAt, top, loadAt, center, right, center);
        this._signBadge((left + loadAt) / 2, top + 16, '+', color); break;

      case 'n_left_negative':
        line(left, center, left, bottom, loadAt, bottom, loadAt, center, right, center);
        this._signBadge((left + loadAt) / 2, bottom - 16, '-', color); break;

      case 'shear_positive_then_negative':
        line(left, top, loadAt, top); line(loadAt, top, loadAt, bottom); line(loadAt, bottom, right, bottom);
        this._signBadge((left + loadAt) / 2, top + 16, '+', color);
        this._signBadge((loadAt + right) / 2, bottom - 16, '-', color); break;

      case 'shear_negative_then_positive':
        line(left, bottom, loadAt, bottom); line(loadAt, bottom, loadAt, top); line(loadAt, top, right, top);
        this._signBadge((left + loadAt) / 2, bottom - 16, '-', color);
        this._signBadge((loadAt + right) / 2, top + 16, '+', color); break;

      case 'shear_positive_then_zero':
        line(left, top, loadAt, top); line(loadAt, top, loadAt, center); line(loadAt, center, right, center);
        this._signBadge((left + loadAt) / 2, top + 16, '+', color); break;

      case 'shear_negative_then_zero':
        line(left, bottom, loadAt, bottom); line(loadAt, bottom, loadAt, center); line(loadAt, center, right, center);
        this._signBadge((left + loadAt) / 2, bottom - 16, '-', color); break;

      case 'moment_triangle_positive':
        line(left, center, halfAt, top, right, center);
        this._signBadge(halfAt, top + 16, '+', color); break;

      case 'moment_triangle_negative':
        line(left, center, halfAt, bottom, right, center);
        this._signBadge(halfAt, bottom - 16, '-', color); break;

      case 'moment_peak_left_positive':
      case 'moment_peak_right_positive':
        line(left, center, loadAt, top, right, center);
        this._signBadge(loadAt, top + 16, '+', color); break;

      case 'moment_peak_left_negative':
      case 'moment_peak_right_negative':
        line(left, center, loadAt, bottom, right, center);
        this._signBadge(loadAt, bottom - 16, '-', color); break;

      case 'moment_cantilever_positive':
        line(left, top, loadAt, center, right, center);
        this._signBadge((left + loadAt) / 2, top + 16, '+', color); break;

      case 'moment_cantilever_negative':
        line(left, bottom, loadAt, center, right, center);
        this._signBadge((left + loadAt) / 2, bottom - 16, '-', color); break;

      case 'triangle_positive':
        line(left, center, right, top, right, center);
        this._signBadge((left + right) / 2, top + 16, '+', color); break;

      case 'shear_linear_pos_to_neg':
        line(left, top, right, bottom);
        this._signBadge(left + (right - left) * 0.25, top + 16, '+', color);
        this._signBadge(left + (right - left) * 0.75, bottom - 16, '-', color); break;

      case 'shear_linear_neg_to_pos':
        line(left, bottom, right, top);
        this._signBadge(left + (right - left) * 0.25, bottom - 16, '-', color);
        this._signBadge(left + (right - left) * 0.75, top + 16, '+', color); break;

      case 'moment_parabola_positive':
        this._drawParabola(ctx, left, right, center, top);
        this._signBadge(halfAt, top + 16, '+', color); break;

      case 'moment_parabola_negative':
        this._drawParabola(ctx, left, right, center, bottom);
        this._signBadge(halfAt, bottom - 16, '-', color); break;
    }
  },

  _drawParabola(ctx, left, right, center, peakY) {
    const steps = 24;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;            // 0..1
      const x = left + (right - left) * t;
      // Parabolic shape: y = peak * 4 t (1 - t); zero at ends, max at midspan.
      const peakOffset = peakY - center;
      const y = center + 4 * t * (1 - t) * peakOffset;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  },

  _drawLineSystemOption(shape, x, y, w, h, system) {
    const visual = system === 'truss' ? this.challenge.truss : this.challenge.frame;
    if (!visual) return;
    const encoded = shape.split(':')[1];
    const signs = encoded.split('').map(c => c === 'p' ? 1 : c === 'm' ? -1 : 0);
    const pts = this._visualPoints(visual, x + 34, y + 14, x + w - 34, y + h - 14);
    const ctx = this.ctx;
    ctx.strokeStyle = C.beam; ctx.lineWidth = system === 'frame' ? 4 : 3;
    for (const bar of visual.bars) {
      const s = pts[bar.start_id], e = pts[bar.end_id];
      ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
    }
    visual.bars.forEach((bar, idx) => {
      this._drawMemberArea(pts[bar.start_id], pts[bar.end_id], idx < signs.length ? signs[idx] : 0);
    });
    for (const joint of visual.joints) {
      const [px, py] = pts[joint.joint_id];
      ctx.strokeStyle = C.blue; ctx.fillStyle = C.paper; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  },

  _drawMemberArea(s, e, sign) {
    if (sign === 0) {
      const ctx = this.ctx;
      ctx.strokeStyle = C.green; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
      ctx.setLineDash([]); return;
    }
    const dx = e[0]-s[0], dy = e[1]-s[1], len = Math.hypot(dx, dy);
    if (len < 1e-9) return;
    const nx = -dy/len, ny = dx/len, off = sign * 13;
    const sx = s[0]+nx*off, sy = s[1]+ny*off, ex = e[0]+nx*off, ey = e[1]+ny*off;
    const color = sign > 0 ? C.green : C.orange;
    const ctx = this.ctx;
    ctx.fillStyle = sign > 0 ? '#E4F4EA' : '#FFF0DF'; ctx.strokeStyle = color; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.lineTo(ex, ey); ctx.lineTo(sx, sy);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    this._signBadge((s[0]+e[0]+sx+ex)/4, (s[1]+e[1]+sy+ey)/4, sign > 0 ? '+' : '-', color);
  },

  _visualPoints(visual, left, top, right, bottom) {
    const xs = visual.joints.map(j => j.x), ys = visual.joints.map(j => j.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const spanX = Math.max(maxX-minX, 1), spanY = Math.max(maxY-minY, 1);
    const pts = {};
    for (const j of visual.joints) {
      pts[j.joint_id] = [
        left + (j.x-minX)/spanX*(right-left),
        top  + (j.y-minY)/spanY*(bottom-top),
      ];
    }
    return pts;
  },

  _signBadge(x, y, text, color) {
    const ctx = this.ctx;
    ctx.strokeStyle = color; ctx.fillStyle = C.paper; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI*2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.font = 'bold 10px Helvetica'; ctx.textAlign = 'center';
    ctx.fillText(text, x, y + 4); ctx.textAlign = 'left';
  },
});
