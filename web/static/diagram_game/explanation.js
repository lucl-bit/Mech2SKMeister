'use strict';

// The Basics und Speed Run: Erklärung nach einer falschen Antwort.

Object.assign(DiagramGame.prototype, {
  // ===== EXPLANATION OVERLAY =====
  _showExplanation() {
    const ch = this.challenge;
    document.getElementById('explanation-title').textContent =
      'Warum ist das die richtige Antwort? (' + ch.diagram_kind + '-Verlauf)';
    document.getElementById('explanation-text').textContent =
      this._enhanceExplanation(ch.explanation);
    document.getElementById('explanation-overlay').style.display = 'flex';
    this._drawExplanationCanvas();
  },

  _enhanceExplanation(base) {
    const ch = this.challenge;
    if (!ch || !ch.beam || ch.challenge_type !== 'beam') return base;
    const load = ch.beam.point_loads[0];
    const kind = ch.diagram_kind;
    const fx = load && load.force_x || 0;
    const fy = load && load.force_y || 0;
    const sys = ch.system_type === 'cantilever_left' ? 'Kragträger' : 'Einfeldträger';
    if (kind === 'N') {
      if (Math.abs(fx) < 1e-6) return base + ' Da keine horizontale Kraft wirkt, ist N überall null.';
      return base + ' Die horizontale Kraft F_x = ' + fx + ' kN greift an der Lasteinleitung an. Links davon nimmt das Auflager die Reaktion auf → dort ist N ≠ 0. Rechts der Last gibt es keine horizontale Kraft mehr → N = 0.';
    }
    if (kind === 'Q') {
      return base + ' Q springt an der Lasteinleitung um den Betrag der Last (' + Math.abs(fy) + ' kN). ' + sys + ': beachte das Vorzeichen entsprechend der Auflagerreaktionen.';
    }
    if (kind === 'M') {
      return base + ' Das Biegemoment ist an gelenkigen Auflagern null und hat sein Maximum/Extremum unter der Lasteinleitung. Im ' + sys + ' steigt M linear bis zur Last.';
    }
    return base;
  },

  dismissExplanation() {
    this._hideExplanation();
    this.nextChallenge();
  },

  _hideExplanation() {
    document.getElementById('explanation-overlay').style.display = 'none';
  },

  _drawExplanationCanvas() {
    const cvs = document.getElementById('explanation-canvas');
    cvs.style.height = '392px';
    cvs.style.maxHeight = '55vh';
    const dpr = window.devicePixelRatio || 1;
    const rect = cvs.getBoundingClientRect();
    const w = Math.max(rect.width || 640, 320);
    const h = Math.max(rect.height || 392, 160);
    cvs.width = Math.round(w * dpr);
    cvs.height = Math.round(h * dpr);
    const ctx = cvs.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = C.paper; ctx.fillRect(0, 0, w, h);

    const ch = this.challenge;
    if (!ch) return;
    const color = this._diagramColor();

    if (ch.challenge_type !== 'beam' || !ch.beam) {
      ctx.fillStyle = C.text; ctx.font = 'bold 16px Helvetica'; ctx.textAlign = 'center';
      ctx.fillText('Richtige Antwort markiert ✓', w / 2, h / 2);
      return;
    }

    const beam = ch.beam;
    const start = 60, end = w - 60;
    const beamY = 70;
    const scale = (end - start) / beam.length;
    const sx = xv => start + xv * scale;

    // Title
    ctx.fillStyle = color; ctx.font = 'bold 22px Helvetica'; ctx.textAlign = 'left';
    ctx.fillText(ch.diagram_kind, 14, 30);
    ctx.fillStyle = C.text; ctx.font = 'bold 13px Helvetica';
    ctx.fillText('-Verlauf am ' + (ch.system_type === 'cantilever_left' ? 'Kragträger' : 'Einfeldträger'), 36, 30);

    // Beam
    ctx.strokeStyle = C.beam; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(start, beamY); ctx.lineTo(end, beamY); ctx.stroke();

    // Supports
    for (const sup of beam.supports) {
      this._drawMiniSupport(ctx, sx(sup.x), beamY, sup.support_type);
    }

    // Loads
    for (const load of beam.point_loads) {
      const lx = sx(load.x);
      if (Math.abs(load.force_y) > 1e-6) {
        ctx.strokeStyle = C.load; ctx.fillStyle = C.load; ctx.lineWidth = 2.5;
        this._miniArrow(ctx, lx, beamY - 50, lx, beamY - 8);
        ctx.font = 'bold 11px Helvetica'; ctx.textAlign = 'left';
        ctx.fillText(Math.abs(load.force_y) + ' kN', lx + 6, beamY - 42);
      }
      if (Math.abs(load.force_x) > 1e-6) {
        ctx.strokeStyle = C.orange; ctx.fillStyle = C.orange; ctx.lineWidth = 2.5;
        const dir = load.force_x > 0 ? 1 : -1;
        this._miniArrow(ctx, lx - dir * 42, beamY, lx - dir * 6, beamY);
        ctx.font = 'bold 11px Helvetica';
        ctx.fillText(Math.abs(load.force_x) + ' kN', lx + (dir > 0 ? -68 : 10), beamY - 5);
      }
    }

    // Correct diagram below beam
    const correctOpt = ch.options.find(o => o.is_correct);
    if (correctOpt) {
      const dY = 130, dH = 90;
      ctx.fillStyle = color + '18';
      ctx.fillRect(start - 6, dY - 6, end - start + 12, dH + 12);
      ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
      ctx.strokeRect(start - 6, dY - 6, end - start + 12, dH + 12);
      ctx.setLineDash([]);
      ctx.fillStyle = color; ctx.font = 'bold 11px Helvetica'; ctx.textAlign = 'left';
      ctx.fillText('Korrekter ' + ch.diagram_kind + '-Verlauf:', start, dY - 12);

      const left = start, right = end;
      const top = dY + 8, bottom = dY + dH - 8, center = dY + dH / 2;
      const loadAt = sx(beam.point_loads[0] ? beam.point_loads[0].x : beam.length / 2);
      const halfAt = (left + right) / 2;
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3;
      this._drawShapeOn(ctx, correctOpt.shape, left, right, top, bottom, center, loadAt, halfAt, color);

      // Center reference line
      ctx.strokeStyle = C.muted; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(left, center); ctx.lineTo(right, center); ctx.stroke();
      ctx.setLineDash([]);
    }

    // ===== Schnittufer-Grafik: warum hat das Vorzeichen dieses Vorzeichen? =====
    const kind = ch.diagram_kind;
    const xCut = this._cutX(beam, kind);
    const v = this._cutValues(beam, xCut);
    const val = kind === 'N' ? v.N : kind === 'Q' ? v.Q : v.M;
    const cutY = 300;
    ctx.fillStyle = color; ctx.font = 'bold 11px Helvetica'; ctx.textAlign = 'left';
    ctx.fillText(`Schnitt bei x = ${(+xCut.toFixed(2))} m — so wirkt ${kind} an den Schnittufern:`, start, cutY - 34);
    DrawUtils.drawCutFaces(ctx, sx(xCut), cutY, Math.min(110, (end - start) / 3), kind, val, color);
    // Begründungstext
    ctx.fillStyle = C.text; ctx.font = '11px Helvetica';
    const words = this._cutExplainText(kind, v).split(' ');
    let line = '', ty = cutY + (kind === 'Q' ? 72 : 56);
    for (const word of words) {
      if (ctx.measureText(line + word).width > w - 2 * start) {
        ctx.fillText(line, start, ty); ty += 14; line = '';
      }
      line += word + ' ';
    }
    ctx.fillText(line, start, ty);
  },

  // Schnittgrößen an der Stelle x, in uni-Konvention (N Zug+, Q links-oben+,
  // M hogging+). Rechnung im y↑-Basismodell wie das Backend (force_y<0 = ↓),
  // am Ende M geflippt (uni = hogging+ = −sagging).
  _cutValues(beam, x) {
    const loads = beam.point_loads || [];
    const dists = beam.distributed_loads || [];
    const isCant = (beam.supports || []).some(s => s.support_type === 'fixed');

    let ay = 0, momA = 0, xa = 0;
    if (isCant) {
      const sumFy = loads.reduce((s, l) => s + l.force_y, 0)
        + dists.reduce((s, q) => s + q.q * (q.x_end - q.x_start), 0);
      ay = -sumFy;
      momA = -(loads.reduce((s, l) => s + l.force_y * l.x, 0)
        + dists.reduce((s, q) => s + q.q * (q.x_end - q.x_start) * (q.x_start + q.x_end) / 2, 0));
    } else {
      xa = beam.supports[0].x;
      const xb = beam.supports[1].x, span = xb - xa;
      let sumFy = 0, sumM = 0;
      for (const l of loads) { sumFy += l.force_y; sumM += l.force_y * (l.x - xa); }
      for (const q of dists) {
        const R = q.q * (q.x_end - q.x_start);
        sumFy += R; sumM += R * ((q.x_start + q.x_end) / 2 - xa);
      }
      const by = -sumM / span;
      ay = -sumFy - by;
    }

    let Q = ay, M = momA + ay * (x - xa), N = 0;
    for (const l of loads) {
      if (l.x <= x) { Q += l.force_y; M += l.force_y * (x - l.x); }
      else N += (l.force_x || 0); // N = Summe der Horizontalkräfte rechts vom Schnitt
    }
    for (const q of dists) {
      if (q.x_start >= x) continue;
      const end = Math.min(q.x_end, x);
      const R = q.q * (end - q.x_start);
      Q += R; M += R * (x - (q.x_start + end) / 2);
    }
    return { N, Q, M: -M, ay, isCant };
  },

  // Sinnvolle Schnittstelle für die Erklärgrafik: dort, wo die gefragte
  // Größe nicht trivial null ist.
  _cutX(beam, kind) {
    const L = beam.length;
    const load = (beam.point_loads || [])[0];
    if (!load) return kind === 'Q' ? 0.25 * L : 0.5 * L; // UDL
    if (kind === 'M') return load.x;
    return load.x * 0.5; // Q/N: zwischen linkem Rand und Last
  },

  _cutExplainText(kind, v) {
    const dir = v.ay > 0 ? 'nach oben' : 'nach unten';
    if (kind === 'Q') {
      const s = v.Q > 0 ? 'positiv' : v.Q < 0 ? 'negativ' : 'null';
      return `Links vom Schnitt wirkt die Auflagerkraft (${Math.abs(v.ay).toFixed(1)} kN ${dir}). `
        + `Q ist hier ${s}: am linken Schnittufer zählt "nach oben" positiv.`;
    }
    if (kind === 'M') {
      const side = v.M > 0 ? 'oben (M positiv)' : v.M < 0 ? 'unten (M negativ)' : '—';
      return v.M === 0 ? 'An dieser Stelle ist das Biegemoment null.'
        : `Der Balken wird hier so gebogen, dass die Zugseite ${side.split(' ')[0]} liegt → M ${v.M > 0 ? '> 0' : '< 0'} (Konvention: M um die +z-Achse, z zeigt in die Ebene).`;
    }
    const s = v.N > 0 ? 'Zug (+)' : v.N < 0 ? 'Druck (−)' : 'null';
    return `N am Schnitt = Summe der Horizontalkräfte auf einer Seite → hier ${s}.`;
  },

  _drawShapeOn(ctx, shape, left, right, top, bottom, center, loadAt, halfAt, color) {
    const line = (...pts) => {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        if (i === 0) ctx.moveTo(pts[i], pts[i+1]);
        else ctx.lineTo(pts[i], pts[i+1]);
      }
      ctx.stroke();
    };
    const badge = (x, y, t) => {
      ctx.save();
      ctx.strokeStyle = color; ctx.fillStyle = C.paper; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI*2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = color; ctx.font = 'bold 12px Helvetica'; ctx.textAlign = 'center';
      ctx.fillText(t, x, y + 4); ctx.restore();
    };
    switch (shape) {
      case 'zero': line(left, center, right, center); break;
      case 'constant_positive': line(left, center, left, top, right, top, right, center); badge(halfAt, top + 14, '+'); break;
      case 'constant_negative': line(left, center, left, bottom, right, bottom, right, center); badge(halfAt, bottom - 14, '−'); break;
      case 'n_left_positive': line(left, center, left, top, loadAt, top, loadAt, center, right, center); badge((left+loadAt)/2, top + 14, '+'); break;
      case 'n_left_negative': line(left, center, left, bottom, loadAt, bottom, loadAt, center, right, center); badge((left+loadAt)/2, bottom - 14, '−'); break;
      case 'shear_positive_then_negative': line(left, top, loadAt, top); line(loadAt, top, loadAt, bottom); line(loadAt, bottom, right, bottom); badge((left+loadAt)/2, top+14, '+'); badge((loadAt+right)/2, bottom-14, '−'); break;
      case 'shear_negative_then_positive': line(left, bottom, loadAt, bottom); line(loadAt, bottom, loadAt, top); line(loadAt, top, right, top); badge((left+loadAt)/2, bottom-14, '−'); badge((loadAt+right)/2, top+14, '+'); break;
      case 'shear_positive_then_zero': line(left, top, loadAt, top); line(loadAt, top, loadAt, center); line(loadAt, center, right, center); badge((left+loadAt)/2, top+14, '+'); break;
      case 'shear_negative_then_zero': line(left, bottom, loadAt, bottom); line(loadAt, bottom, loadAt, center); line(loadAt, center, right, center); badge((left+loadAt)/2, bottom-14, '−'); break;
      case 'moment_triangle_positive': line(left, center, halfAt, top, right, center); badge(halfAt, top+14, '+'); break;
      case 'moment_triangle_negative': line(left, center, halfAt, bottom, right, center); badge(halfAt, bottom-14, '−'); break;
      case 'moment_peak_left_positive':
      case 'moment_peak_right_positive': line(left, center, loadAt, top, right, center); badge(loadAt, top+14, '+'); break;
      case 'moment_peak_left_negative':
      case 'moment_peak_right_negative': line(left, center, loadAt, bottom, right, center); badge(loadAt, bottom-14, '−'); break;
      case 'moment_cantilever_positive': line(left, top, loadAt, center, right, center); badge((left+loadAt)/2, top+14, '+'); break;
      case 'moment_cantilever_negative': line(left, bottom, loadAt, center, right, center); badge((left+loadAt)/2, bottom-14, '−'); break;
      case 'shear_linear_pos_to_neg': line(left, top, right, bottom); badge(left + (right-left)*0.25, top+14, '+'); badge(left + (right-left)*0.75, bottom-14, '−'); break;
      case 'shear_linear_neg_to_pos': line(left, bottom, right, top); badge(left + (right-left)*0.25, bottom-14, '−'); badge(left + (right-left)*0.75, top+14, '+'); break;
      case 'moment_parabola_positive': this._drawParabola(ctx, left, right, center, top); badge(halfAt, top+14, '+'); break;
      case 'moment_parabola_negative': this._drawParabola(ctx, left, right, center, bottom); badge(halfAt, bottom-14, '−'); break;
    }
  },

  _drawMiniSupport(ctx, x, y, type) {
    if (type === 'fixed') {
      const wx = x - 12;
      ctx.strokeStyle = C.beam; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(wx, y - 26); ctx.lineTo(wx, y + 26); ctx.stroke();
      ctx.lineWidth = 1.5;
      for (let off = -22; off <= 26; off += 8) {
        ctx.beginPath(); ctx.moveTo(wx - 10, y + off + 6); ctx.lineTo(wx, y + off); ctx.stroke();
      }
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(wx, y); ctx.lineTo(x + 10, y); ctx.stroke();
      return;
    }
    ctx.strokeStyle = C.beam; ctx.fillStyle = '#F8FAFE'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y + 5); ctx.lineTo(x - 10, y + 24); ctx.lineTo(x + 10, y + 24);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (type === 'roller') {
      ctx.beginPath(); ctx.arc(x - 6, y + 30, 3, 0, Math.PI*2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + 6, y + 30, 3, 0, Math.PI*2); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(x - 14, y + 28); ctx.lineTo(x + 14, y + 28); ctx.stroke();
    }
  },

  _miniArrow(ctx, x1, y1, x2, y2) {
    const dx = x2-x1, dy = y2-y1, len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx/len, uy = dy/len, nx = -uy, ny = ux;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - ux*10 + nx*4, y2 - uy*10 + ny*4);
    ctx.lineTo(x2 - ux*10 - nx*4, y2 - uy*10 - ny*4);
    ctx.closePath(); ctx.fill();
  },
});
