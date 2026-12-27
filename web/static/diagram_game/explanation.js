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
    ctx.fillStyle = EXAM.paper; ctx.fillRect(0, 0, w, h);

    const ch = this.challenge;
    if (!ch) return;

    if (ch.challenge_type !== 'beam' || !ch.beam) {
      this._text(ctx, 'Richtige Antwort markiert ✓', w / 2, h / 2, { size: 17 });
      return;
    }

    // System und richtiger Verlauf untereinander, gleicher Massstab in x.
    const beam = ch.beam;
    const start = 60, end = w - 60;
    const sx = x => start + (x / beam.length) * (end - start);
    this._drawBeamSystem(ctx, start, end, 72, { dimensions: false });
    const correct = ch.options.find(o => o.is_correct);
    if (correct) {
      this._drawBeamDiagram(ctx, correct.shape,
        { left: start - 28, right: end + 24, top: 118, bottom: 236 }, { dimensions: false });
    }

    // ===== Schnittufer-Grafik: warum hat das Vorzeichen dieses Vorzeichen? =====
    const kind = ch.diagram_kind;
    const xCut = this._cutX(beam, kind);
    const v = this._cutValues(beam, xCut);
    const val = kind === 'N' ? v.N : kind === 'Q' ? v.Q : v.M;
    const cutY = 300;
    ctx.fillStyle = EXAM.ink; ctx.font = 'bold 11px Helvetica'; ctx.textAlign = 'left';
    ctx.fillText(`Schnitt bei x = ${(+xCut.toFixed(2))} m — so wirkt ${kind} an den Schnittufern:`, start, cutY - 34);
    DrawUtils.drawCutFaces(ctx, sx(xCut), cutY, Math.min(110, (end - start) / 3), kind, val, C.red);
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
});
