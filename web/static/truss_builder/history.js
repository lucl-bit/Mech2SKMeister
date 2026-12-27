'use strict';

// Builder: Rückgängig und Wiederholen.

Object.assign(TrussBuilder.prototype, {
  _buildHistoryControls() {
    const container = document.getElementById('tool-buttons');
    // Idempotent: alte Undo/Redo-Zeile entfernen (sonst stapeln sich Zeilen
    // bei jedem Tab-Wechsel, weil destroy() die Toolbar-DOM nicht abräumt).
    const stale = container.parentNode.querySelector('.history-row');
    if (stale) stale.remove();
    const wrap = document.createElement('div');
    wrap.className = 'history-row';
    wrap.innerHTML = `
      <button type="button" class="btn-icon" id="btn-undo" title="Rückgängig (⌘Z)">↶</button>
      <button type="button" class="btn-icon" id="btn-redo" title="Wiederherstellen (⌘⇧Z)">↷</button>
    `;
    container.parentNode.insertBefore(wrap, container);
    document.getElementById('btn-undo').addEventListener('click', () => this.undo());
    document.getElementById('btn-redo').addEventListener('click', () => this.redo());
    this._updateHistoryButtons();
  },

  _updateHistoryButtons() {
    const u = document.getElementById('btn-undo');
    const r = document.getElementById('btn-redo');
    if (u) u.disabled = this.undoStack.length === 0;
    if (r) r.disabled = this.redoStack.length === 0;
  },

  // ===== HISTORY =====
  _snapshot() {
    return JSON.stringify({
      nodes: this.nodes,
      members: this.members,
      supports: this.supports,
      freeEnds: [...this.freeEnds],
      welds: [...this.welds],
      releases: this.releases,
      loads: this.loads,
      loadsZ: this.loadsZ,
      distributedLoads: this.distributedLoads,
      nextNodeId: this.nextNodeId,
    });
  },

  _restore(s) {
    const o = JSON.parse(s);
    this.nodes = o.nodes;
    this.members = o.members;
    this.supports = o.supports;
    this.freeEnds = new Set(o.freeEnds);
    this.welds = new Set(o.welds);
    this.releases = o.releases || [];
    this.loads = o.loads;
    this.loadsZ = o.loadsZ || {};
    this.distributedLoads = o.distributedLoads || {};
    this.nextNodeId = o.nextNodeId;
    this.activeMemberStart = null;
    this.activeLoadNodeId = null;
    this.previewLoadEnd = null;
    this._clearResults();
  },

  _pushUndo() {
    this.undoStack.push(this._snapshot());
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack = [];
    this._updateHistoryButtons();
  },

  undo() {
    if (!this.undoStack.length) return;
    this.redoStack.push(this._snapshot());
    this._restore(this.undoStack.pop());
    this._setStatus('Rückgängig.');
    this._updateHistoryButtons();
    this.requestRedraw();
  },

  redo() {
    if (!this.redoStack.length) return;
    this.undoStack.push(this._snapshot());
    this._restore(this.redoStack.pop());
    this._setStatus('Wiederhergestellt.');
    this._updateHistoryButtons();
    this.requestRedraw();
  },
});
