'use strict';

// Builder: Maus-, Touch- und Tastatur-Ereignisse.

Object.assign(TrussBuilder.prototype, {
  _onKey(e) {
    const mod = e.metaKey || e.ctrlKey;
    if (mod) {
      if (e.key === 'z' && !e.shiftKey) { e.preventDefault(); this.undo(); }
      else if ((e.key === 'z' && e.shiftKey) || e.key === 'y') { e.preventDefault(); this.redo(); }
      return;
    }
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'Escape') {
      if (this._movingNodeId !== null && this._movingNodeId !== undefined) {
        // Drag abbrechen: Undo-Snapshot vom Drag-Start wiederherstellen
        this._movingNodeId = null;
        this._movingMoved = false;
        this.canvas.style.cursor = 'grab';
        this.undo();
        return;
      }
      this.activeMemberStart = null;
      this.activeLoadNodeId = null;
      this.previewLoadEnd = null;
      this._guide('Aktion abgebrochen.');
      this.requestRedraw();
      return;
    }
    const keyMap = {
      '1': 'draw', '2': 'node', '3': 'member', '4': 'pin', '5': 'roller',
      '6': 'fixed', '7': 'weld', '8': 'free', '9': 'load', '0': 'loadz',
      'q': 'distload', 'v': 'move', 'x': 'delete',
    };
    const tool = keyMap[e.key.toLowerCase()];
    if (tool) { e.preventDefault(); this.setTool(tool); }
  },

  _pos(e) {
    const r = this.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  },

  _onPress(e) {
    if (e.pointerId !== undefined) this.canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
    const [mx, my] = this._pos(e);
    if (this.editMode) {
      const hit = this._editHitTest(mx, my);
      if (hit) { this.editDragging = hit; this.canvas.style.cursor = 'grabbing'; }
      return;
    }
    const x = this._snap(mx), y = this._snap(my);
    if (this.tool === 'draw')        { this._handleDrawTool(mx, my); }
    else if (this.tool === 'node')   { this._pushUndo(); this._addNode(x, y); }
    else if (this.tool === 'member') { this._handleMemberTool(mx, my); }
    else if (['pin','roller','fixed'].includes(this.tool)) { this._pushUndo(); this._setSupport(mx, my, this.tool); }
    else if (this.tool === 'weld')   { this._pushUndo(); this._toggleWeld(mx, my); }
    else if (this.tool === 'free')   { this._pushUndo(); this._setFree(mx, my); }
    else if (this.tool === 'load')   { this._pushUndo(); this._startLoad(mx, my); }
    else if (this.tool === 'loadz')    { this._pushUndo(); this._toggleZLoad(mx, my); }
    else if (this.tool === 'distload') { this._pushUndo(); this._toggleDistLoad(mx, my); }
    else if (this.tool === 'move')     { this._startMove(mx, my); }
    else if (this.tool === 'delete')   { this._pushUndo(); this._deleteNearest(mx, my); }
    if (this.tool !== 'load') this.requestRedraw();
  },

  _onMove(e) {
    const [mx, my] = this._pos(e);
    if (this.editMode) {
      if (this.editDragging) {
        const { bar_id, which } = this.editDragging;
        const { nx, ny, s, e: en } = this._editBarAxes(bar_id);
        const base = which === 'start' ? s : en;
        const proj = (mx - base[0]) * nx + (my - base[1]) * ny;
        const level = Math.max(-2, Math.min(2, Math.round(proj / 22)));
        this.manualSolution[bar_id][this.mode][which] = level;
      } else {
        this.canvas.style.cursor = this._editHitTest(mx, my) ? 'grab' : 'default';
      }
      this.requestRedraw(); return;
    }
    if (this._movingNodeId !== null && this._movingNodeId !== undefined) {
      const n = this._nodeById(this._movingNodeId);
      if (n) {
        const nx = this._snap(mx), ny = this._snap(my);
        if (nx !== n.x || ny !== n.y) {
          n.x = nx; n.y = ny;
          this._movingMoved = true;
          this._clearResults();
        }
      }
      this.requestRedraw(); return;
    }
    this.hoverPos = [mx, my];
    const prevHover = this.hoverNode;
    this.hoverNode = this._pickNode(mx, my);
    if (this.tool === 'load' && this.activeLoadNodeId !== null) {
      this.previewLoadEnd = [this._snap(mx), this._snap(my)];
    }
    // Nur neu zeichnen, wenn sich sichtbar etwas ändert: Hover-Wechsel oder
    // eine aktive Vorschau (Knoten-Ghost, Stab-Linie, Last-Pfeil).
    const hasPreview =
      this.tool === 'node' || this.tool === 'draw' ||
      (this.tool === 'member' && this.activeMemberStart !== null) ||
      (this.tool === 'load' && this.activeLoadNodeId !== null);
    if (hasPreview || this.hoverNode !== prevHover) this.requestRedraw();
  },

  _onRelease(e) {
    if (this.editMode) {
      if (this.editDragging) { this.editDragging = null; this.canvas.style.cursor = 'grab'; this.requestRedraw(); }
      return;
    }
    if (this._movingNodeId !== null && this._movingNodeId !== undefined) {
      const id = this._movingNodeId;
      this._movingNodeId = null;
      this.canvas.style.cursor = 'grab';
      if (this._movingMoved) {
        this._guide(`Knoten ${id} verschoben.`);
      } else {
        this.undoStack.pop(); this._updateHistoryButtons();
      }
      this.requestRedraw();
      return;
    }
    if (this.tool !== 'load' || this.activeLoadNodeId === null) return;
    const [mx, my] = this._pos(e);
    this._finishLoad(mx, my);
    this.activeLoadNodeId = null;
    this.previewLoadEnd = null;
    this.requestRedraw();
  },

  // Rechtsklick: kontextabhängig löschen (Knoten/Last/Stab), egal welches Tool.
  _onContext(e) {
    e.preventDefault();
    if (this.editMode) return;
    const [mx, my] = this._pos(e);
    const target = this._deleteTargetAt(mx, my);
    if (target) {
      this._pushUndo();
      this._deleteTarget(target);
      this.requestRedraw();
    }
  },

  _onDblClick(e) {
    e.preventDefault();
    if (this.editMode) return;
    // Doppelklick auf einen Kraftpfeil: Werte direkt editieren
    const [mx, my] = this._pos(e);
    const hit = this._loadHitTest(mx, my);
    if (hit && hit.kind === 'load') {
      const l = this.loads[hit.node_id];
      const input = prompt(`Kraft an Knoten ${hit.node_id} — fx, fy in kN:`, `${l.fx}, ${l.fy}`);
      if (input === null) return;
      const parts = input.split(/[,;]/).map(s => parseFloat(s.trim()));
      if (parts.length !== 2 || parts.some(v => !isFinite(v)) || (parts[0] === 0 && parts[1] === 0)) {
        this._setStatus('Ungültige Eingabe — erwartet z.B. "-1, 1" (nicht 0, 0).');
        return;
      }
      this._pushUndo();
      this.loads[hit.node_id] = { node_id: hit.node_id, fx: parts[0], fy: parts[1] };
      this._clearResults();
      this._setStatus(`Last an Knoten ${hit.node_id}: Fx=${parts[0]} kN, Fy=${parts[1]} kN.`);
      this.requestRedraw();
      return;
    }
    if (this.activeMemberStart !== null) {
      this.activeMemberStart = null;
      this._guide('Stabzug beendet.');
      this.requestRedraw();
    }
  },
});
