'use strict';

// Builder: Knoten, Stäbe, Lager und Lasten setzen, verschieben und löschen.

Object.assign(TrussBuilder.prototype, {
  _addNode(x, y) {
    if (this._nearestNode(x, y, 18)) { this._setStatus('Hier liegt schon ein Knoten.'); this.undoStack.pop(); this._updateHistoryButtons(); return; }
    this.nodes.push({ node_id: this.nextNodeId, x, y });
    this._clearResults();
    this._setStatus(`Knoten ${this.nextNodeId} gesetzt.`);
    this.nextNodeId++;
  },

  // Smart-Zeichnen: Klick setzt Knoten (falls nötig) und verbindet ihn mit
  // dem vorherigen — CAD-artiger Stabzug ohne Werkzeugwechsel.
  _handleDrawTool(mx, my) {
    this._pushUndo();
    let node = this._pickNode(mx, my);
    if (!node) {
      const x = this._snap(mx), y = this._snap(my);
      node = { node_id: this.nextNodeId++, x, y };
      this.nodes.push(node);
    }
    if (this.activeMemberStart !== null && this.activeMemberStart !== node.node_id) {
      const ids = new Set([this.activeMemberStart, node.node_id]);
      const exists = this.members.some(m => ids.has(m.start_id) && ids.has(m.end_id));
      if (!exists) {
        this.members.push(this._canonicalMember(this.members.length + 1, this.activeMemberStart, node.node_id));
      }
    }
    this.activeMemberStart = node.node_id;
    this._clearResults();
    this._guide(`Knoten ${node.node_id} (ESC beendet den Zug).`);
  },

  _handleMemberTool(mx, my) {
    const node = this._pickNode(mx, my);
    if (!node) { this._setStatus('Für einen Stab zuerst einen Knoten anklicken.'); return; }
    if (this.activeMemberStart === null) {
      this.activeMemberStart = node.node_id;
      this._setStatus(`Startknoten ${node.node_id} gewählt. Zweiten Knoten anklicken.`);
      this.requestRedraw(); return;
    }
    if (this.activeMemberStart === node.node_id) { this._setStatus('Start und Ende dürfen nicht derselbe Knoten sein.'); return; }
    const ids = new Set([this.activeMemberStart, node.node_id]);
    const exists = this.members.some(m => new Set([m.start_id, m.end_id]).size === ids.size &&
      [...ids].every(id => m.start_id === id || m.end_id === id));
    if (exists) { this._setStatus('Dieser Stab existiert schon.'); }
    else {
      this._pushUndo();
      const idx = this.members.length + 1;
      this.members.push(this._canonicalMember(idx, this.activeMemberStart, node.node_id));
      this._clearResults();
      this._setStatus(`Stab ${this.activeMemberStart}-${node.node_id} gesetzt.`);
    }
    this.activeMemberStart = null;
  },

  _setSupport(mx, my, type) {
    const node = this._pickNode(mx, my);
    if (!node) { this._setStatus('Lager muss auf einen Knoten gesetzt werden.'); this.undoStack.pop(); this._updateHistoryButtons(); return; }
    this.supports[node.node_id] = type;
    this.freeEnds.delete(node.node_id);
    this._clearResults();
    const labels = { pin: 'Festlager', roller: 'Loslager', fixed: 'Einspannung' };
    this._setStatus(`${labels[type]} an Knoten ${node.node_id} gesetzt.`);
  },

  _toggleWeld(mx, my) {
    const node = this._pickNode(mx, my);
    if (!node) { this._setStatus('Verschweissung muss auf einen Knoten gesetzt werden.'); this.undoStack.pop(); this._updateHistoryButtons(); return; }
    if (this.welds.has(node.node_id)) {
      this.welds.delete(node.node_id);
      this._setStatus(`Knoten ${node.node_id} ist jetzt ein Gelenk (überträgt kein Moment).`);
    } else {
      this.welds.add(node.node_id);
      this._setStatus(`Knoten ${node.node_id} ist jetzt verschweisst (biegesteif, überträgt Moment).`);
    }
    this._clearResults();
  },

  _setFree(mx, my) {
    const node = this._pickNode(mx, my);
    if (!node) { this._setStatus('Freies Ende muss auf einen vorhandenen Knoten gesetzt werden.'); this.undoStack.pop(); this._updateHistoryButtons(); return; }
    delete this.supports[node.node_id];
    this.freeEnds.add(node.node_id);
    this._clearResults();
    this._setStatus(`Knoten ${node.node_id} ist jetzt ein freies Ende.`);
  },

  _startMove(mx, my) {
    const node = this._pickNode(mx, my);
    if (!node) { this._setStatus('Verschieben: einen Knoten anfassen.'); return; }
    this._pushUndo();
    this._movingNodeId = node.node_id;
    this._movingMoved = false;
    this.canvas.style.cursor = 'grabbing';
    this._setStatus(`Knoten ${node.node_id} ziehen — loslassen zum Ablegen, ESC bricht ab.`);
  },

  _startLoad(mx, my) {
    const node = this._pickNode(mx, my);
    if (!node) { this._setStatus('Last muss an einem vorhandenen Knoten starten.'); this.undoStack.pop(); this._updateHistoryButtons(); return; }
    this.activeLoadNodeId = node.node_id;
    this.previewLoadEnd = [node.x, node.y + 48];
    this._setStatus('Ziehe vom Knoten in Richtung der Last.');
  },

  _finishLoad(mx, my) {
    if (this.activeLoadNodeId === null) return;
    const node = this._nodeById(this.activeLoadNodeId);
    const ex = this._snap(mx), ey = this._snap(my);
    let dx = ex - node.x, dy = ey - node.y;
    if (Math.hypot(dx, dy) < this.SNAP) { dx = 0; dy = 2 * this.SNAP; }
    const scale = 5.0 / this.SNAP;
    const fx = Math.round(dx * scale * 100) / 100;
    const fy = Math.round(dy * scale * 100) / 100;
    this.loads[node.node_id] = { node_id: node.node_id, fx, fy };
    this._clearResults();
    this._setStatus(`Last an Knoten ${node.node_id}: Fx=${fx} kN, Fy=${fy} kN.`);
  },

  _toggleZLoad(mx, my) {
    const node = this._pickNode(mx, my);
    if (!node) { this._setStatus('Z-Last muss an einem vorhandenen Knoten gesetzt werden.'); this.undoStack.pop(); this._updateHistoryButtons(); return; }
    const id = node.node_id;
    const existing = this.loadsZ[id];
    if (!existing) {
      this.loadsZ[id] = { node_id: id, fz: 1, direction: 'into' };
      this._setStatus(`Z-Last ⊗ (hinein) an Knoten ${id}.`);
    } else if (existing.direction === 'into') {
      this.loadsZ[id] = { node_id: id, fz: 1, direction: 'out' };
      this._setStatus(`Z-Last ⊙ (heraus) an Knoten ${id}.`);
    } else {
      delete this.loadsZ[id];
      this._setStatus(`Z-Last an Knoten ${id} entfernt.`);
    }
    this._clearResults();
  },

  // Trifft der Klick eine Punktlast (Pfeil/Spitze) oder Z-Last (Kreis)?
  _loadHitTest(mx, my) {
    for (const l of Object.values(this.loads)) {
      const n = this._nodeById(l.node_id);
      if (!n) continue;
      const [ex, ey] = this._loadArrowEnd(n.x, n.y, l.fx, l.fy);
      const dx = ex - n.x, dy = ey - n.y, L2 = dx * dx + dy * dy;
      const t = Math.max(0, Math.min(1, ((mx - n.x) * dx + (my - n.y) * dy) / (L2 || 1)));
      const dSeg = Math.hypot(mx - (n.x + t * dx), my - (n.y + t * dy));
      const dTip = Math.hypot(mx - ex, my - ey);
      if (dSeg <= 12 || dTip <= 22) return { kind: 'load', node_id: l.node_id };
    }
    for (const lz of Object.values(this.loadsZ)) {
      const n = this._nodeById(lz.node_id);
      if (!n) continue;
      const [ax, ay] = this._awayVec(lz.node_id) || [0.7, -0.7];
      if (Math.hypot(mx - (n.x + ax * 30), my - (n.y + ay * 30)) <= 16) {
        return { kind: 'loadz', node_id: lz.node_id };
      }
    }
    return null;
  },

  // Löschziel mit Priorität bestimmen: direkter Knotentreffer gewinnt, danach
  // Lasten (Pfeile setzen am Knoten an und lägen sonst immer im Knotenradius),
  // dann Knoten mit voller Toleranz, zuletzt Stäbe.
  _deleteTargetAt(mx, my) {
    const node = this._pickNode(mx, my);
    if (node && Math.hypot(node.x - mx, node.y - my) <= 10) return { kind: 'node', node };
    const loadHit = this._loadHitTest(mx, my);
    if (loadHit) return loadHit;
    if (node) return { kind: 'node', node };
    const bar = this._barHitTest(mx, my);
    if (bar) return { kind: 'bar', bar };
    return null;
  },

  // Führt das Löschen eines _deleteTargetAt-Treffers aus (delete-Tool und
  // Rechtsklick teilen sich diese Logik).
  _deleteTarget(target) {
    if (target.kind === 'node') { this._deleteNode(target.node); return; }
    if (target.kind === 'load') {
      delete this.loads[target.node_id];
      this._clearResults();
      this._guide(`Last an Knoten ${target.node_id} entfernt.`);
      return;
    }
    if (target.kind === 'loadz') {
      delete this.loadsZ[target.node_id];
      this._clearResults();
      this._guide(`Z-Last an Knoten ${target.node_id} entfernt.`);
      return;
    }
    this.members = this.members.filter(m => m.bar_id !== target.bar.bar_id);
    delete this.distributedLoads[target.bar.bar_id];
    this._clearResults();
    this._guide(`Stab ${target.bar.bar_id} gelöscht.`);
  },

  _deleteNearest(mx, my) {
    const target = this._deleteTargetAt(mx, my);
    if (target) { this._deleteTarget(target); return; }
    this._setStatus('Kein Knoten, Stab oder Last in der Nähe.');
    this.undoStack.pop(); this._updateHistoryButtons();
  },

  _deleteNode(node) {
    const id = node.node_id;
    this.nodes = this.nodes.filter(n => n.node_id !== id);
    for (const m of this.members) {
      if (m.start_id === id || m.end_id === id) delete this.distributedLoads[m.bar_id];
    }
    this.members = this.members.filter(m => m.start_id !== id && m.end_id !== id);
    delete this.supports[id];
    this.freeEnds.delete(id);
    this.welds.delete(id);
    delete this.loads[id];
    delete this.loadsZ[id];
    if (this.activeMemberStart === id) this.activeMemberStart = null;
    this._clearResults();
    this._guide(`Knoten ${id} gelöscht.`);
  },

  _toggleDistLoad(mx, my) {
    const bar = this._barHitTest(mx, my);
    if (!bar) { this._setStatus('Streckenlast: Näher an einen Stab klicken.'); this.undoStack.pop(); this._updateHistoryButtons(); return; }
    if (this.distributedLoads[bar.bar_id]) {
      delete this.distributedLoads[bar.bar_id];
      this._setStatus(`Streckenlast von Stab ${bar.bar_id} entfernt.`);
    } else {
      this.distributedLoads[bar.bar_id] = { bar_id: bar.bar_id, q: 1 };
      this._setStatus(`Streckenlast an Stab ${bar.bar_id} gesetzt — wirkt senkrecht zur Stabachse (bei horizontalen Stäben: nach unten).`);
    }
    this._clearResults();
  },
});
