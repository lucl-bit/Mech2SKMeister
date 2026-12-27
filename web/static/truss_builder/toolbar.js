'use strict';

// Builder: Werkzeugleiste, Werkzeugwahl und geführte Statuszeile.

// Werkzeug-Definitionen: [id, Label, Kürzel, Tooltip, Icon-SVG]
TrussBuilder.TOOLS = (() => {
  const sw = 'stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round"';
  return [
    ['draw',   'Zeichnen', '1', 'Stabzug zeichnen: jeder Klick setzt Knoten + Stab in einem Zug (ESC/Doppelklick beendet).',
      `<svg viewBox="0 0 28 28"><path d="M4 22 L13 8 L24 18" ${sw}/><circle cx="4" cy="22" r="3" ${sw}/><circle cx="13" cy="8" r="3" ${sw}/><circle cx="24" cy="18" r="3" fill="currentColor" stroke="none"/></svg>`],
    ['node',   'Knoten', '2', 'Einzelnen Knoten aufs Raster setzen.',
      `<svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="5" ${sw}/><path d="M14 3v4M14 21v4M3 14h4M21 14h4" ${sw}/></svg>`],
    ['member', 'Stab', '3', 'Stab: zwei vorhandene Knoten nacheinander anklicken.',
      `<svg viewBox="0 0 28 28"><path d="M6 22 L22 6" ${sw}/><circle cx="6" cy="22" r="3.5" ${sw}/><circle cx="22" cy="6" r="3.5" ${sw}/></svg>`],
    ['pin',    'Festlager', '4', 'Festlager (blockiert x und y) auf einen Knoten setzen.',
      `<svg viewBox="0 0 28 28"><path d="M14 5 L7.5 19 H20.5 Z" ${sw}/><circle cx="14" cy="5" r="2.5" fill="#fff" ${sw}/><path d="M4 19 h20" ${sw}/><path d="M9 19 l-4 4 M14 19 l-4 4 M19 19 l-4 4 M24 19 l-4 4" stroke-width="1.4" ${sw}/></svg>`],
    ['roller', 'Loslager', '5', 'Loslager (blockiert nur y) auf einen Knoten setzen.',
      `<svg viewBox="0 0 28 28"><path d="M14 4 L8 14.5 H20 Z" ${sw}/><circle cx="14" cy="4" r="2.5" fill="#fff" ${sw}/><circle cx="10.5" cy="17.3" r="2" stroke-width="1.4" ${sw}/><circle cx="17.5" cy="17.3" r="2" stroke-width="1.4" ${sw}/><path d="M4 20.2 h20" ${sw}/><path d="M9 20.2 l-4 4 M14 20.2 l-4 4 M19 20.2 l-4 4 M24 20.2 l-4 4" stroke-width="1.4" ${sw}/></svg>`],
    ['fixed',  'Einspannung', '6', 'Einspannung (blockiert alles inkl. Moment) auf einen Knoten setzen.',
      `<svg viewBox="0 0 28 28"><path d="M9 3 v22" ${sw}/><path d="M9 14 h13" ${sw}/><path d="M4 8 l5 -4 M4 14 l5 -4 M4 20 l5 -4 M4 26 l5 -4" stroke-width="1.4" ${sw}/></svg>`],
    ['weld',   'Schweissung', '7', 'Knoten biegesteif machen (überträgt Moment). Default ist Gelenk.',
      `<svg viewBox="0 0 28 28"><rect x="9" y="9" width="10" height="10" fill="currentColor" stroke="none"/><path d="M14 2 v5 M14 21 v5 M2 14 h5 M21 14 h5" ${sw}/></svg>`],
    ['free',   'Freies Ende', '8', 'Knoten ausdrücklich als freies Ende markieren.',
      `<svg viewBox="0 0 28 28"><path d="M6 20 L20 8" ${sw}/><circle cx="20" cy="8" r="3.5" ${sw}/><path d="M15 3 l10 0" ${sw} stroke-dasharray="3 2"/></svg>`],
    ['load',   'Last', '9', 'Kraft: vom Knoten in Lastrichtung ziehen.',
      `<svg viewBox="0 0 28 28"><path d="M14 4 v14" ${sw}/><path d="M9 15 l5 7 l5 -7" fill="currentColor" stroke="none"/></svg>`],
    ['loadz',  'Z-Last', '0', 'Z-Last: Klick toggelt ⊗ (hinein) → ⊙ (heraus) → weg.',
      `<svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="9" ${sw}/><path d="M9 9 l10 10 M19 9 l-10 10" ${sw}/></svg>`],
    ['distload', 'Streckenlast', 'Q', 'Streckenlast auf einen Stab (wirkt senkrecht zur Stabachse).',
      `<svg viewBox="0 0 28 28"><path d="M4 6 h20" ${sw}/><path d="M7 6 v9 M14 6 v9 M21 6 v9" ${sw}/><path d="M5 15 l2 4 l2 -4 M12 15 l2 4 l2 -4 M19 15 l2 4 l2 -4" fill="currentColor" stroke="none"/><path d="M4 23 h20" ${sw}/></svg>`],
    ['move',   'Verschieben', 'V', 'Knoten mit gedrückter Maustaste verschieben — Lager und Lasten wandern mit.',
      `<svg viewBox="0 0 28 28"><path d="M14 4 v20 M4 14 h20" ${sw}/><path d="M14 2 l-3.5 4.5 h7 Z M14 26 l-3.5 -4.5 h7 Z M2 14 l4.5 -3.5 v7 Z M26 14 l-4.5 -3.5 v7 Z" fill="currentColor" stroke="none"/></svg>`],
    ['delete', 'Löschen', 'X', 'Knoten, Stab oder Last entfernen. Tipp: Rechtsklick löscht immer, egal welches Werkzeug.',
      `<svg viewBox="0 0 28 28"><path d="M7 9 h14 l-1.5 14 h-11 Z" ${sw}/><path d="M5 9 h18 M11 9 V6 h6 v3 M12 13 v6 M16 13 v6" ${sw}/></svg>`],
  ];
})();

TrussBuilder.TOOL_GROUPS = (() => {
  return [['Bauen', ['draw', 'node', 'member']],
          ['Lagern', ['pin', 'roller', 'fixed', 'weld', 'free']],
          ['Belasten', ['load', 'loadz', 'distload']],
          ['Bearbeiten', ['move', 'delete']]];
})();

Object.assign(TrussBuilder.prototype, {
  _buildToolbar() {
    const container = document.getElementById('tool-buttons');
    container.innerHTML = '';
    const byId = Object.fromEntries(TrussBuilder.TOOLS.map(t => [t[0], t]));
    this._toolTiles = {};
    for (const [groupLabel, ids] of TrussBuilder.TOOL_GROUPS) {
      const head = document.createElement('div');
      head.className = 'tool-group-label';
      head.textContent = groupLabel;
      container.appendChild(head);
      const grid = document.createElement('div');
      grid.className = 'tool-grid';
      for (const id of ids) {
        const [value, label, key, tip, icon] = byId[id];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tool-tile' + (value === this.tool ? ' active' : '');
        btn.title = `${tip} [Taste ${key}]`;
        btn.innerHTML = `${icon}<span>${label}</span><kbd>${key}</kbd>`;
        btn.onclick = () => this.setTool(value);
        grid.appendChild(btn);
        this._toolTiles[value] = btn;
      }
      container.appendChild(grid);
    }
  },

  _markActiveTool() {
    for (const [id, btn] of Object.entries(this._toolTiles || {})) {
      btn.classList.toggle('active', id === this.tool);
    }
  },

  setTool(t) {
    this.tool = t;
    this.activeMemberStart = null;
    this._markActiveTool();
    const hints = {
      draw: 'Zeichnen: Klick setzt Knoten und verbindet sie zum Stabzug. ESC oder Doppelklick beendet den Zug.',
      node: 'Raster anklicken, um einen Knoten zu setzen.',
      member: 'Stab: erst Startknoten, dann Endknoten anklicken.',
      pin: 'Festlager: Knoten anklicken.',
      roller: 'Loslager: Knoten anklicken.',
      fixed: 'Einspannung: Knoten anklicken.',
      weld: 'Verschweissung: Knoten anklicken — toggelt zwischen Gelenk und biegesteifem Anschluss.',
      free: 'Freies Ende: Knoten anklicken.',
      load: 'Last: Vom Knoten in Lastrichtung ziehen.',
      loadz: 'Z-Last: Knoten anklicken (⊗ → ⊙ → entfernen).',
      distload: 'Streckenlast: Stab anklicken — Streckenlast ein-/ausschalten.',
      move: 'Verschieben: Knoten anfassen und ziehen — Lager und Lasten wandern mit.',
      delete: 'Löschen: Knoten, Stab oder Last anklicken. Rechtsklick löscht in jedem Werkzeug. Doppelklick auf einen Kraftpfeil ändert die Werte.',
    };
    this._setStatus(hints[t] || ('Werkzeug aktiv: ' + t));
    this.canvas.style.cursor = t === 'move' ? 'grab' : 'crosshair';
    this.requestRedraw();
  },

  // Geführte Statuszeile: nach jeder Modelländerung den nächsten sinnvollen
  // Schritt anzeigen und den Berechnen-Button hervorheben, wenn's passt.
  _guide(prefix) {
    const j = this.nodes.length, m = this.members.length;
    const r = Object.values(this.supports).reduce((s, t) =>
      s + (t === 'fixed' ? 3 : t === 'pin' ? 2 : 1), 0);
    const hasLoad = Object.keys(this.loads).length + Object.keys(this.loadsZ).length
      + Object.keys(this.distributedLoads).length > 0;
    let msg;
    if (j === 0) msg = 'Klick ins Raster setzt den ersten Knoten (Zeichnen-Modus verbindet gleich weiter).';
    else if (m === 0) msg = 'Jetzt Stäbe ziehen — im Zeichnen-Modus einfach weiterklicken.';
    else if (r < 3) msg = `Lagerung fehlt noch (aktuell ${r}/3 Wertigkeiten) — Fest-/Loslager oder Einspannung setzen.`;
    else if (!hasLoad) msg = 'System steht — jetzt eine Last aufbringen (Werkzeug „Last": vom Knoten ziehen).';
    else {
      const bal = this._isFrame()
        ? 3 * m + r - (3 * j + this._hingeCount())
        : m + r - 2 * j;
      if (bal === 0) msg = 'Bereit: statisch bestimmt — Berechnen drücken!';
      else msg = bal < 0 ? 'System ist unterbestimmt (beweglich) — mehr Stäbe oder Lager nötig.'
                         : 'System ist überbestimmt — Stab oder Lagerwertigkeit entfernen.';
    }
    this._setStatus(prefix ? `${prefix} — ${msg}` : msg);
  },

  // Berechnen-Button pulsiert, sobald das System statisch bestimmt + belastet
  // ist. Läuft bei jeder Modelländerung (via _clearResults).
  _updateSolveReady() {
    const j = this.nodes.length, m = this.members.length;
    const r = Object.values(this.supports).reduce((s, t) =>
      s + (t === 'fixed' ? 3 : t === 'pin' ? 2 : 1), 0);
    const hasLoad = Object.keys(this.loads).length + Object.keys(this.loadsZ).length
      + Object.keys(this.distributedLoads).length > 0;
    let ready = false;
    if (j >= 2 && m >= 1 && r >= 3 && hasLoad) {
      const bal = this._isFrame()
        ? 3 * m + r - (3 * j + this._hingeCount())
        : m + r - 2 * j;
      ready = bal === 0;
    }
    const solveBtn = document.querySelector('.btn-solve');
    if (solveBtn) solveBtn.classList.toggle('btn-solve-ready', ready);
    return ready;
  },

  _hingeCount() {
    const barsAtNode = {};
    this.members.forEach(mb => {
      barsAtNode[mb.start_id] = (barsAtNode[mb.start_id] || 0) + 1;
      barsAtNode[mb.end_id] = (barsAtNode[mb.end_id] || 0) + 1;
    });
    let g = 0;
    for (const [nid, cnt] of Object.entries(barsAtNode)) {
      if (!this.welds.has(Number(nid)) && cnt >= 2) g += cnt - 1;
    }
    return g;
  },
});
