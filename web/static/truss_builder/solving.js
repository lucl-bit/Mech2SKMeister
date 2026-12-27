'use strict';

// Builder: System prüfen und über die Löser berechnen.

Object.assign(TrussBuilder.prototype, {
  // Rahmen-Pfad, sobald geschweißte Knoten oder eine Einspannung existieren —
  // beides kann der reine Fachwerk-Solver (nur Normalkräfte) nicht abbilden.
  _isFrame() {
    return this.welds.size > 0 || Object.values(this.supports).includes('fixed');
  },

  validate() {
    const j = this.nodes.length, m = this.members.length;
    if (this._isFrame()) {
      // Frame formula: 3m + r = 3j + g
      // r: fixed=3, pin=2, roller=1
      // g: internal hinges — non-welded nodes connecting ≥2 members contribute (k−1) each
      const r = Object.values(this.supports).reduce((s, t) =>
        s + (t === 'fixed' ? 3 : t === 'pin' ? 2 : 1), 0);
      const barsAtNode = {};
      this.members.forEach(mb => {
        barsAtNode[mb.start_id] = (barsAtNode[mb.start_id] || 0) + 1;
        barsAtNode[mb.end_id]   = (barsAtNode[mb.end_id]   || 0) + 1;
      });
      let g = 0;
      for (const [nid, cnt] of Object.entries(barsAtNode)) {
        if (!this.welds.has(Number(nid)) && cnt >= 2) g += cnt - 1;
      }
      g += this.releases.length;
      const left = 3 * m + r, right = 3 * j + g;
      if (j < 2) this._setStatus('Noch zu wenige Knoten.');
      else if (m === 0) this._setStatus('Noch keine Stäbe gesetzt.');
      else if (r < 3) this._setStatus('Noch nicht ausreichend gelagert.');
      else if (left === right) this._setStatus(`Rahmen: 3m+r = 3j+g = ${right} ✓ Berechnen möglich.`);
      else if (left < right) this._setStatus(`Rahmen: 3m+r=${left} < 3j+g=${right} → unterbestimmt.`);
      else this._setStatus(`Rahmen: 3m+r=${left} > 3j+g=${right} → überbestimmt.`);
    } else {
      // Truss formula: m + r = 2j
      const r = Object.values(this.supports).reduce((s, t) => s + (t === 'pin' || t === 'fixed' ? 2 : 1), 0);
      const left = m + r, right = 2 * j;
      if (j < 2) this._setStatus('Noch zu wenige Knoten.');
      else if (m === 0) this._setStatus('Noch keine Stäbe gesetzt.');
      else if (r < 3) this._setStatus('Noch nicht ausreichend gelagert.');
      else if (left === right) this._setStatus(`Fachwerk: m+r = 2j = ${right} ✓ Berechnen möglich.`);
      else if (left < right) this._setStatus('System wirkt unterbestimmt.');
      else this._setStatus('System wirkt überbestimmt.');
    }
  },

  async solve() {
    if (this._isFrame() || Object.keys(this.distributedLoads).length > 0) {
      await this._solveFrame();
    } else {
      await this._solveTruss();
    }
  },

  // Merges in-plane loads and z-loads (fz treated as fy — same sign pattern for planar structures)
  _allLoads() {
    const map = {};
    for (const l of Object.values(this.loads))
      map[l.node_id] = { joint_id: l.node_id, fx: l.fx, fy: l.fy };
    for (const lz of Object.values(this.loadsZ)) {
      const sign = lz.direction === 'into' ? 1 : -1;
      if (map[lz.node_id]) map[lz.node_id].fy += sign * lz.fz;
      else map[lz.node_id] = { joint_id: lz.node_id, fx: 0, fy: sign * lz.fz };
    }
    return Object.values(map);
  },

  async _solveTruss() {
    const body = {
      joints: this.nodes.map(n => ({ joint_id: n.node_id, x: n.x / this.SNAP, y: n.y / this.SNAP })),
      bars: this.members.map(m => ({ bar_id: m.bar_id, start_id: m.start_id, end_id: m.end_id })),
      loads: this._allLoads(),
      supports: Object.entries(this.supports).map(([id, t]) => ({ joint_id: Number(id), support_type: t })),
    };
    const resp = await fetch('/api/solve-truss', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const result = await resp.json();
    if (!result.ok) { this._setStatus('Nicht lösbar: ' + result.error); this._clearResults(); this.requestRedraw(); return; }

    this.memberForces = {};
    for (const [k, v] of Object.entries(result.bar_forces)) this.memberForces[Number(k)] = v;
    this.reactions = result.reactions;
    this.beamResults = {};

    const tension     = Object.values(this.memberForces).filter(v => v >  1e-6).length;
    const compression = Object.values(this.memberForces).filter(v => v < -1e-6).length;
    this._setStatus(`Berechnet: ${tension} Zugstäbe, ${compression} Druckstäbe. Wähle N, Q oder M.`);
    this.requestRedraw();
  },

  async _solveFrame() {
    const body = {
      // Grid-Einheiten statt Pixel: Momente skalieren mit der Länge,
      // sonst hängen die M-Werte von der Bildschirmauflösung ab.
      joints:   this.nodes.map(n => ({ joint_id: n.node_id, x: n.x / this.SNAP, y: n.y / this.SNAP })),
      bars:     this.members.map(m => ({ bar_id: m.bar_id, start_id: m.start_id, end_id: m.end_id })),
      loads:    this._allLoads(),
      supports: Object.entries(this.supports).map(([id, t]) => ({ joint_id: Number(id), support_type: t })),
      welds:    [...this.welds],
      distributed_loads: Object.values(this.distributedLoads),
      releases: this.releases,
    };
    const resp = await fetch('/api/solve-frame', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const result = await resp.json();
    if (!result.ok) { this._setStatus('Nicht lösbar: ' + result.error); this._clearResults(); this.requestRedraw(); return; }

    this.memberForces = {};
    this.beamResults  = {};
    for (const [k, v] of Object.entries(result.bar_forces)) {
      const bid = Number(k);
      const bar = this.members.find(m => m.bar_id === bid);
      // FEM liefert M in Element-Konvention (M+ = Zug auf +n-Seite, "sagging").
      // Kurs-Konvention (ETH Mech II, y↓/z⊗): M_z um die z-Achse → Vorzeichen flippen.
      // N (Zug+) und Q sind in beiden Konventionen identisch.
      this.beamResults[bid] = {
        ...v,
        M_start: -v.M_start,
        M_end:   -v.M_end,
        start_id: bar.start_id, end_id: bar.end_id,
      };
    }
    this.reactions = result.reactions;
    this._setStatus('Rahmen berechnet. Wähle N, Q oder M.');
    this.requestRedraw();
  },
});
