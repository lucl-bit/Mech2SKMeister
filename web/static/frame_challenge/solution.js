'use strict';

// Fachwerk Profi: Lösung berechnen und Antworten auswerten.

// Vorzeichen-Signatur eines Verlaufs an Stabanfang und -ende, z. B. "1,-1".
const shapeFromValues = (vStart, vEnd) => {
  const sgn = value => value > 0.3 ? 1 : (value < -0.3 ? -1 : 0);
  return [sgn(vStart), sgn(vEnd)].join(',');
};

Object.assign(FrameChallenge.prototype, {
  _resetAnswers() {
    this.answers = {};
    const paraM = this.fixture.parabolicBars?.M || [];
    const paraQ = this.fixture.parabolicBars?.Q || [];
    for (const bar of this.fixture.bars) {
      const ans = { start: 0, end: 0 };
      if (paraM.includes(bar.id) || paraQ.includes(bar.id)) ans.mid = 0;
      this.answers[bar.id] = ans;
    }
  },

  async _computeSolution() {
    const fix = this.fixture;
    // A fixed end transfers moments even if every internal connection is a
    // hinge.  Such systems must use the frame solver, not the ideal-truss
    // solver (BP 2018S / 2021W are examples).
    const isFrame = (fix.welds && fix.welds.length > 0) ||
      Object.values(fix.supports || {}).includes('fixed');
    const distLoads = (fix.loads || []).filter(l => l.kind === 'distributed');
    const hasDistributed = distLoads.length > 0;

    const joints = Object.entries(fix.nodes).map(([id, n]) => ({
      joint_id: id, x: Number(n.x), y: Number(n.y),
    }));
    const bars = fix.bars.map(b => ({ bar_id: b.id, start_id: b.from, end_id: b.to }));
    const supports = Object.entries(fix.supports).map(([id, type]) => ({
      joint_id: id, support_type: type,
    }));
    const loads = [];
    const distributed_loads = [];
    const releases = (fix.releases || []).map(r => ({ bar_id: r.bar, joint_id: r.node }));
    for (const ld of (fix.loads || [])) {
      if (ld.kind === 'point') {
        loads.push({ joint_id: ld.node, fx: Number(ld.fx) || 0, fy: Number(ld.fy) || 0 });
      } else if (ld.kind === 'moment') {
        loads.push({ joint_id: ld.node, fx: 0, fy: 0, mz: Number(ld.mz) || 0 });
      } else if (ld.kind === 'z') {
        const sign = ld.direction === 'into' ? 1 : -1;
        loads.push({ joint_id: ld.node, fx: 0, fy: sign * (Number(ld.fz) || 1) });
      } else if (ld.kind === 'distributed') {
        // Fixture y-down: q=1 means downward (positive local-y for horizontal bar) — pass as-is
        distributed_loads.push({ bar_id: ld.bar, q: Number(ld.q) || 1 });
      }
    }

    try {
      let result;
      // Use truss solver only for pure trusses (no distributed loads, no welds)
      if (!isFrame && !hasDistributed) {
        const resp = await fetch('/api/solve-truss', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ joints, bars, loads, supports }),
        });
        result = await resp.json();
        if (!result.ok) return;

        // Rohwerte fürs Schnitt-Tool/Tutor aufbewahren (N konstant je Stab)
        this._forces = {};
        for (const b of fix.bars) {
          const f = result.bar_forces[b.id] || 0;
          this._forces[b.id] = { N_start: f, N_end: f, Q_start: 0, Q_end: 0, M_start: 0, M_end: 0 };
        }
        this._reactions = result.reactions || {};

        const allN = fix.bars.map(b => Math.abs(result.bar_forces[b.id] || 0));
        const thrN = 0.05 * Math.max(...allN, 1e-6);
        const sgn = (v, thr) => Math.abs(v) < thr ? '0' : v > 0 ? '1' : '-1';
        const sol = { N: {}, Q: {}, M: {} };
        for (const b of fix.bars) {
          const f = result.bar_forces[b.id] || 0;
          sol.N[b.id] = `${sgn(f, thrN)},${sgn(f, thrN)}`;
          sol.Q[b.id] = '0,0';
          sol.M[b.id] = '0,0';
        }
        this._computedSolution = sol;
      } else {
        // Frame solver handles beams with distributed loads, welds, or both
        const resp = await fetch('/api/solve-frame', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ joints, bars, supports, loads, welds: fix.welds || [], distributed_loads, releases }),
        });
        result = await resp.json();
        if (!result.ok) return;

        const bf = result.bar_forces;
        // Rohwerte fürs Schnitt-Tool/Tutor aufbewahren (M hier noch FEM-
        // Konvention; Kurs-Umrechnung bei der Anzeige: M_kurs = −M_fem)
        this._forces = {};
        for (const b of fix.bars) { if (bf[b.id]) this._forces[b.id] = { ...bf[b.id] }; }
        this._reactions = result.reactions || {};

        const pick = (key) => fix.bars.flatMap(b => bf[b.id] ? [Math.abs(bf[b.id][key])] : []);
        const thr = (vals) => 0.05 * Math.max(...vals, 1e-6);
        const thrN = thr(pick('N_start').concat(pick('N_end')));
        const thrQ = thr(pick('Q_start').concat(pick('Q_end')));
        const thrM = thr(pick('M_start').concat(pick('M_end')));
        const sgn = (v, t) => Math.abs(v) < t ? '0' : v > 0 ? '1' : '-1';
        const sol = { N: {}, Q: {}, M: {} };
        for (const b of fix.bars) {
          const f = bf[b.id];
          if (!f) continue;
          sol.N[b.id] = `${sgn(f.N_start, thrN)},${sgn(f.N_end, thrN)}`;
          sol.Q[b.id] = `${sgn(f.Q_start, thrQ)},${sgn(f.Q_end, thrQ)}`;
          // FEM-M (sagging+) → Kurs-Konvention M_z (ETH Mech II, y↓/z⊗): Vorzeichen flippen
          sol.M[b.id] = `${sgn(-f.M_start, thrM)},${sgn(-f.M_end, thrM)}`;
        }

        // Compute midpoint M for parabolic bars: M(L/2) = M_start + Q_start*(L/2) - q*(L/2)²/2
        const parabolicM = fix.parabolicBars?.M || [];
        if (parabolicM.length) {
          sol.M_mid = {};
          for (const b of fix.bars) {
            if (!parabolicM.includes(b.id)) continue;
            const f = bf[b.id]; if (!f) continue;
            const dl = distLoads.find(l => l.bar === b.id);
            const q = dl ? Number(dl.q) : 0;
            const n1 = fix.nodes[b.from], n2 = fix.nodes[b.to];
            const L = Math.hypot(n2.x - n1.x, n2.y - n1.y);
            // FEM-intern berechnen, dann in Kurs-Konvention (M_z = −M_fem) umrechnen
            const M_mid = -(f.M_start + f.Q_start * (L / 2) - q * (L / 2) ** 2 / 2);
            const thrMid = 0.05 * Math.max(Math.abs(M_mid), 1e-6);
            sol.M_mid[b.id] = Math.abs(M_mid) < thrMid ? '0' : M_mid > 0 ? '1' : '-1';
          }
        }
        this._computedSolution = sol;
      }
    } catch (e) {
      console.warn('_computeSolution failed:', e);
    }
  },

  clearAnswers() {
    const paraM = this.fixture.parabolicBars?.M || [];
    const paraQ = this.fixture.parabolicBars?.Q || [];
    for (const bar of this.fixture.bars) {
      const ans = { start: 0, end: 0 };
      if (paraM.includes(bar.id) || paraQ.includes(bar.id)) ans.mid = 0;
      this.answers[bar.id] = ans;
    }
    this.results = null;
    this.draw();
  },

  // Lösungs-Signaturen in Kurs-Konvention. Primär vom Solver (_computeSolution,
  // dort bereits konvertiert); Fallback sind die handgeschriebenen Fixture-
  // Lösungen, die in der alten Element-Konvention (M sagging+) notiert sind
  // und deshalb beim M-Verlauf geflippt werden müssen.
  _solutionsOf() {
    if (this._computedSolution) return this._computedSolution;
    const raw = this.fixture.solutions;
    if (!raw) return null;
    const flip = str => str.split(',').map(v => String(-Number(v) || 0)).join(',');
    const M = {};
    for (const [barId, str] of Object.entries(raw.M || {})) M[barId] = flip(str);
    return { ...raw, M };
  },

  // Erwartete Krümmungsrichtung der M-Parabel im Wertraum (Levels):
  // M_kurs'' = +q  ⇒  sign(S+E−2M) muss sign(q) entsprechen.
  _expectedCurvature(barId) {
    if (this.kind !== 'M') return 0;
    const dl = (this.fixture.loads || []).find(l => l.kind === 'distributed' && l.bar === barId);
    if (!dl) return 0;
    const q = Number(dl.q) || 0;
    return q > 0 ? 1 : q < 0 ? -1 : 0;
  },

  checkAll() {
    this._curvatureWrong = null;
    const fullSol = this._solutionsOf();
    const sol = fullSol[this.kind];
    const solMid = fullSol[this.kind + '_mid'];  // e.g. M_mid, Q_mid
    const paraForKind = this.fixture.parabolicBars?.[this.kind] || [];
    this.results = {};
    let correct = 0;
    for (const bar of this.fixture.bars) {
      const a = this.answers[bar.id];
      const isPara = paraForKind.includes(bar.id) && solMid?.[bar.id];
      let ok;
      if (isPara) {
        // Parabel-Stäbe: Vorzeichen-Tripel (Start, Mitte, Ende) plus
        // Krümmungsrichtung (durch q vorgegeben) prüfen.
        const sgnOf = v => (v > 0 ? '1' : v < 0 ? '-1' : '0');
        const [solVs, solVe] = sol[bar.id].split(',');
        const tripleOk = sgnOf(a.start) === solVs && sgnOf(a.mid) === solMid[bar.id] && sgnOf(a.end) === solVe;
        const userCurv = a.start + a.end - 2 * a.mid;
        const expCurv = this._expectedCurvature(bar.id);
        const curvOk = expCurv === 0 || userCurv === 0 || Math.sign(userCurv) === expCurv;
        ok = tripleOk && curvOk;
        if (tripleOk && !curvOk) this._curvatureWrong = bar.id;
      } else {
        const userShape = shapeFromValues(a.start, a.end);
        const [solVs, solVe] = sol[bar.id].split(',').map(Number);
        const solShape = shapeFromValues(solVs, solVe);
        ok = userShape === solShape;
      }
      this.results[bar.id] = ok;
      if (ok) correct++;
    }
    const total = this.fixture.bars.length;
    const pts = correct * 50 - (total - correct) * 30;
    this.points += pts;
    if (correct === total) {
      this.streak++;
      this._updateStatus(`✓ Alle ${total} Stäbe korrekt! +${pts} Punkte. Streak: ${this.streak}.`);
    } else {
      this.streak = 0;
      // Auto-show solution to clarify what's wrong
      this.showSolution = true;
      const wrongList = this.fixture.bars
        .filter(b => !this.results[b.id])
        .map(b => b.id).join(', ');
      const curvHint = this._curvatureWrong
        ? ` Stab ${this._curvatureWrong}: Vorzeichen ok, aber die Parabel krümmt in die falsche Richtung (q bestimmt die Krümmung).`
        : '';
      this._updateStatus(`${correct}/${total} richtig. Falsche Stäbe: ${wrongList}.${curvHint} Grüne gestrichelte Linie = richtige Lösung. (${pts} Punkte)`);
    }
    document.getElementById('game-points').textContent =
      (this.points >= 0 ? '+' : '') + this.points + ' Punkte';
    document.getElementById('game-points').style.color = this.points >= 0 ? FC.blue : FC.red;
    if (this.tutor) this.tutor.afterCheck(correct, total);
    this.draw();
  },
});
