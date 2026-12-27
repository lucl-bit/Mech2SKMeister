'use strict';

const App = {
  diagramGame: null,
  trussBuilder: null,
  inertiaLab: null,
  lab3d: null,

  init() {
    this._openFromHash();
    window.addEventListener('hashchange', () => this._openFromHash());
  },

  // Direktlinks in die 3D-Ansicht: #3d oder #3d-<Karten-ID>
  _openFromHash() {
    const match = /^#3d(?:-(.+))?$/.exec(location.hash);
    if (match) this.show3D(match[1]);
  },

  _showView(id) {
    for (const vid of ['menu-view', 'game-view', 'builder-view', 'inertia-view', 'lab3d-view', 'settings-view']) {
      const el = document.getElementById(vid);
      if (!el) continue;
      el.style.display = vid === id ? (vid === 'menu-view' ? '' : 'flex') : 'none';
    }
  },

  _destroyAll() {
    if (this.diagramGame)  { this.diagramGame.destroy();  this.diagramGame  = null; }
    if (this.trussBuilder) { this.trussBuilder.destroy(); this.trussBuilder = null; }
    if (this.inertiaLab)   { this.inertiaLab.destroy();   this.inertiaLab   = null; }
    if (this.lab3d)        { this.lab3d.destroy();        this.lab3d        = null; }
  },

  showMenu() {
    this._showView('menu-view');
    this._destroyAll();
    if (location.hash.startsWith('#3d')) history.replaceState(null, '', location.pathname + location.search);
  },

  showDiagramGame(mode) {
    mode = mode || 'basics';
    this._showView('game-view');
    this._destroyAll();
    const canvas = document.getElementById('game-canvas');
    const wrap   = document.getElementById('game-canvas-wrap');
    if (mode === 'fachwerk' && window.FrameChallenge) {
      this.diagramGame = new window.FrameChallenge(canvas, wrap, mode);
    } else {
      this.diagramGame = new DiagramGame(canvas, wrap, mode);
    }
    this.diagramGame.start();
  },

  // fixture/opts optional: aus dem Einstellungen-Tab wird ein bestehendes
  // Fixture zum Bearbeiten geladen und der Speichern-Button eingeblendet.
  showTrussBuilder(fixture, opts) {
    this._showView('builder-view');
    this._destroyAll();
    const canvas = document.getElementById('builder-canvas');
    const wrap   = document.getElementById('builder-canvas-wrap');
    this.trussBuilder = new TrussBuilder(canvas, wrap);
    const fromSettings = !!(opts && opts.fromSettings);
    this._builderFromSettings = fromSettings;
    const saveBtn = document.getElementById('btn-save-fixture');
    if (saveBtn) saveBtn.style.display = fromSettings ? '' : 'none';
    const backBtn = document.getElementById('builder-back');
    if (backBtn) backBtn.textContent = fromSettings ? '← Datenbank' : '← Menü';
    if (fixture) {
      this.trussBuilder.editContext = {
        fixtureId: fixture.id,
        title: fixture.title || '',
        source: fixture.source || '',
        description: fixture.description || '',
      };
      this.trussBuilder.loadFixture(fixture);
    } else {
      this.trussBuilder.editContext = null;
    }
  },

  showInertiaLab(level) {
    const view = document.getElementById('inertia-view');
    if (!view || !window.InertiaLab) return;
    this._showView('inertia-view');
    this._destroyAll();
    const canvas = document.getElementById('inertia-canvas');
    const wrap   = document.getElementById('inertia-canvas-wrap');
    this.inertiaLab = new window.InertiaLab(canvas, wrap, level || 'mid');
    // Resize warten, bis Layout steht
    requestAnimationFrame(() => this.inertiaLab.start());
  },

  show3D(cardId) {
    this._showView('lab3d-view');
    if (this.lab3d) { this.lab3d.open(cardId); return; }
    this._destroyAll();
    this._setBack3D('← Menü');
    this.lab3d = new window.Lab3D(document.getElementById('lab3d-stage'));
    this.lab3d.start(cardId);
  },

  // Modell aus dem Builder in 3D. Der Builder bleibt im Hintergrund erhalten
  // (samt Rückgängig-Verlauf), nur seine Tastenkürzel pausieren.
  simulateBuilder() {
    const builder = this.trussBuilder;
    if (!builder) return;
    let card;
    try {
      card = window.Cards3D.cardFromBuilder(builder);
      window.Cards3D.solveCard(card);
    } catch (err) {
      const singular = /singulär/.test(err.message);
      builder._setStatus(`3D: ${singular ? 'Das System ist verschieblich. Prüfe Lager und Stäbe.' : err.message}`);
      return;
    }
    window.removeEventListener('keydown', builder._onKey);
    this._showView('lab3d-view');
    this._setBack3D('← Builder');
    this.lab3d = new window.Lab3D(document.getElementById('lab3d-stage'), card);
    this.lab3d.start(card.id);
  },

  _setBack3D(text) { document.getElementById('lab3d-back').textContent = text; },

  leave3D() {
    const builder = this.trussBuilder;
    if (!builder) { this.showMenu(); return; }
    this.lab3d.destroy(); this.lab3d = null;
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    this._showView('builder-view');
    window.addEventListener('keydown', builder._onKey);
    builder._onResize();
  },

  // Zurück aus dem Builder: in die Datenbank-Liste, wenn er von dort
  // geöffnet wurde, sonst ins Hauptmenü.
  builderBack() {
    if (this._builderFromSettings) this.showSettings();
    else this.showMenu();
  },

  showSettings() {
    this._showView('settings-view');
    this._destroyAll();
    if (window.Settings) Settings.open();
  },
};

window.App = App;
window.addEventListener('DOMContentLoaded', () => App.init());
