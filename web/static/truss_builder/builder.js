'use strict';

// Fachwerk-Builder: Zustand, Lebenszyklus, Leinwand und Suche nach Knoten/Stäben.
// Die übrigen Dateien in diesem Ordner ergänzen die Klasse über den Prototyp und
// müssen danach geladen werden.

const TB = window.THEME; // zentrale Palette (theme.js)

class TrussBuilder {
  constructor(canvas, wrap) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.wrap = wrap;
    this.SNAP = 24;

    this.nodes = [];
    this.members = [];
    this.supports = {};
    this.freeEnds = new Set();
    this.welds = new Set();        // node_ids that are rigidly welded
    this.releases = [];            // gelenkige Stabenden an Schweissknoten: {bar_id, joint_id}
    this.loads = {};
    this.loadsZ = {};
    this.distributedLoads = {};  // bar_id → { bar_id, q }
    this.manualSolution = {};   // bar_id → {N:{start,end}, Q:{start,end}, M:{start,end}}
    this.editMode = false;
    this.editDragging = null;   // {bar_id, which: 'start'|'end'}
    this.memberForces = {};
    this.beamResults = {};
    this.reactions = {};
    this.nextNodeId = 1;
    this.activeMemberStart = null;
    this.activeLoadNodeId = null;
    this.previewLoadEnd = null;
    this.tool = 'draw';
    this.mode = 'N';
    this.hoverNode = null;
    this.hoverPos = null;
    this._movingNodeId = null;
    this._movingMoved = false;

    this.undoStack = [];
    this.redoStack = [];

    this._buildToolbar();
    this._buildHistoryControls();
    this._resize();
    this.requestRedraw();

    this._onPress = this._onPress.bind(this);
    this._onMove = this._onMove.bind(this);
    this._onRelease = this._onRelease.bind(this);
    this._onResize = this._onResize.bind(this);
    this._onKey = this._onKey.bind(this);
    this._onContext = this._onContext.bind(this);
    this._onDblClick = this._onDblClick.bind(this);
    canvas.addEventListener('pointerdown', this._onPress);
    canvas.addEventListener('pointermove', this._onMove);
    canvas.addEventListener('pointerup', this._onRelease);
    canvas.addEventListener('pointercancel', this._onRelease);
    canvas.addEventListener('contextmenu', this._onContext);
    canvas.addEventListener('dblclick', this._onDblClick);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('keydown', this._onKey);
    canvas.style.cursor = 'crosshair';
    this._guide();
  }

  destroy() {
    if (this._rafId) { cancelAnimationFrame(this._rafId); this._rafId = null; }
    this.canvas.removeEventListener('pointerdown', this._onPress);
    this.canvas.removeEventListener('pointermove', this._onMove);
    this.canvas.removeEventListener('pointerup', this._onRelease);
    this.canvas.removeEventListener('pointercancel', this._onRelease);
    this.canvas.removeEventListener('contextmenu', this._onContext);
    this.canvas.removeEventListener('dblclick', this._onDblClick);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('keydown', this._onKey);
  }

  // Redraw höchstens einmal pro Frame (rAF), statt synchron bei jedem Event.
  requestRedraw() {
    if (this._rafId) return;
    this._rafId = requestAnimationFrame(() => {
      this._rafId = null;
      this.redraw();
    });
  }

  setMode(m) {
    this.mode = m;
    document.querySelectorAll('.btn-mode').forEach(b => b.classList.remove('btn-mode-active'));
    document.getElementById('mode-' + m).classList.add('btn-mode-active');
    if (m === 'N') this._setStatus('N-Modus: Normalkraft. Positive N = Zug.');
    else this._setStatus(`${m}-Modus: Beanspruchungsverlauf anzeigen.`);
    this.requestRedraw();
  }

  _setStatus(msg) { document.getElementById('builder-status').textContent = msg; }

  _snap(v) { return Math.round(v / this.SNAP) * this.SNAP; }

  _onResize() { this._resize(); this.requestRedraw(); }

  _resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = this.wrap.clientWidth, h = this.wrap.clientHeight;
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._cssW = w; this._cssH = h;
    this._rebuildStaticLayer(w, h, dpr);
  }

  // Grid + Koordinatensystem sind statisch: einmal pro Resize auf ein
  // Offscreen-Canvas rendern und im redraw() nur noch blitten.
  _rebuildStaticLayer(w, h, dpr) {
    if (w <= 0 || h <= 0) { this._staticLayer = null; return; }
    const layer = document.createElement('canvas');
    layer.width = Math.round(w * dpr);
    layer.height = Math.round(h * dpr);
    const ctx = layer.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const minor = this.SNAP, major = minor * 4;
    ctx.lineWidth = 1;
    // Alle Linien einer Farbe in einem einzigen Path
    for (const [style, isMajor] of [[TB.gridMinor, false], [TB.gridMajor, true]]) {
      ctx.strokeStyle = style;
      ctx.beginPath();
      for (let x = 0; x <= w + minor; x += minor) {
        if ((x % major === 0) !== isMajor) continue;
        ctx.moveTo(x, 0); ctx.lineTo(x, h);
      }
      for (let y = 0; y <= h + minor; y += minor) {
        if ((y % major === 0) !== isMajor) continue;
        ctx.moveTo(0, y); ctx.lineTo(w, y);
      }
      ctx.stroke();
    }
    this._drawCoordSystemOn(ctx, 44, h - 130);
    this._staticLayer = layer;
  }

  _nearestNode(x, y, maxDist = 20) {
    let best = null, bestD = maxDist;
    for (const n of this.nodes) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d <= bestD) { best = n; bestD = d; }
    }
    return best;
  }

  // Einheitliche Knotenauswahl für alle Werkzeuge: großzügige Toleranz um die
  // rohe Mausposition, sonst Fallback auf den gesnappten Rasterpunkt. Damit
  // trifft ein Klick "in die Nähe" zuverlässig — und der Hover-Halo zeigt
  // exakt den Knoten, den der Klick treffen würde.
  _pickNode(mx, my) {
    return this._nearestNode(mx, my, this.SNAP * 0.9)
        || this._nearestNode(this._snap(mx), this._snap(my), 1);
  }

  _nodeById(id) { return this.nodes.find(n => n.node_id === id); }

  // Stab kanonisch orientieren (Kurs-Konvention: lokale Achsen = globale
  // Achsen) — sonst hängen Q/M-Vorzeichen von der Klick-Reihenfolge ab.
  _canonicalMember(barId, aId, bId) {
    const a = this._nodeById(aId), b = this._nodeById(bId);
    if (a && b && !DrawUtils.isCanonicalDir(b.x - a.x, b.y - a.y)) {
      return { bar_id: barId, start_id: bId, end_id: aId };
    }
    return { bar_id: barId, start_id: aId, end_id: bId };
  }

  _barHitTest(mx, my, threshold = 14) {
    let best = null, bestD = threshold;
    for (const m of this.members) {
      const s = this._nodeById(m.start_id), e = this._nodeById(m.end_id);
      if (!s || !e) continue;
      const dx = e.x - s.x, dy = e.y - s.y, L2 = dx * dx + dy * dy;
      if (L2 < 1e-9) continue;
      const t = Math.max(0, Math.min(1, ((mx - s.x) * dx + (my - s.y) * dy) / L2));
      const d = Math.hypot(mx - (s.x + t * dx), my - (s.y + t * dy));
      if (d < bestD) { best = m; bestD = d; }
    }
    return best;
  }

  _clearResults() {
    // Läuft nach jeder Änderung am System: Gelenkenden gelöschter Stäbe entfernen,
    // bevor eine neue Stab-ID denselben Wert bekommt.
    this.releases = this.releases.filter(r => this.members.some(m =>
      m.bar_id === r.bar_id && (m.start_id === r.joint_id || m.end_id === r.joint_id)));
    this.memberForces = {}; this.beamResults = {}; this.reactions = {};
    this._updateSolveReady();
  }

  clear() {
    this._pushUndo();
    this.nodes = []; this.members = []; this.supports = {};
    this.freeEnds = new Set(); this.welds = new Set(); this.releases = []; this.loads = {}; this.loadsZ = {}; this.distributedLoads = {};
    this.memberForces = {}; this.beamResults = {}; this.reactions = {};
    this.nextNodeId = 1; this.activeMemberStart = null;
    this.activeLoadNodeId = null; this.previewLoadEnd = null;
    this._labelByNodeId = null; this._importUnit = null; this._passthrough = null;
    this._setStatus('Leere Zeichenfläche.'); this.requestRedraw();
  }

  // Mittlere Richtung "vom Stabwerk weg" (für Label-/Symbol-Platzierung).
  _awayVec(nodeId) {
    const n = this._nodeById(nodeId);
    if (!n) return null;
    return DrawUtils.awayVec(n.x, n.y, this._neighborsOf(nodeId));
  }

  // Nachbarknoten-Positionen (für DrawUtils-Orientierungslogik).
  _neighborsOf(nodeId) {
    const out = [];
    for (const m of this.members) {
      let other = null;
      if (m.start_id === nodeId) other = this._nodeById(m.end_id);
      else if (m.end_id === nodeId) other = this._nodeById(m.start_id);
      if (other) out.push([other.x, other.y]);
    }
    return out;
  }
}

window.TrussBuilder = TrussBuilder;
