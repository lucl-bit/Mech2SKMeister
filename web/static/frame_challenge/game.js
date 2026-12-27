'use strict';

// Fachwerk Profi: Spielablauf, Filter und Leinwand.
// Die übrigen Dateien in diesem Ordner ergänzen die Klasse über den Prototyp und
// müssen danach geladen werden.

const FC = window.THEME; // zentrale Palette (theme.js)

const LEVEL_STEP = 22;   // pixels per "level" of value
const MAX_LEVEL = 2;     // values snap to {-2,-1,0,1,2}
const HANDLE_RADIUS = 9;

class FrameChallenge {
  constructor(canvas, wrap, mode) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.wrap = wrap;
    this.mode = mode;
    this.fixture = null;
    this.kind = 'M';
    this.scale = 1;
    this.origin = [0, 0];
    this.pixelNodes = {};
    this.answers = {};        // barId -> {start: level, end: level}
    this.results = null;      // barId -> bool (after check)
    this.points = 0;
    this.streak = 0;
    this.challengeNumber = 1;
    this.dragging = null;     // {barId, which: 'start'|'end'}
    this.hovering = null;
    this.showSolution = false;
    this._computedSolution = null;

    this.cutMode = false;
    this.cut = null;
    this.cutLine = null;
    this.cutDragging = false;
    this._forces = null;
    this.showReactions = false;
    this.tutorHighlight = null;

    this._onDown = this._onDown.bind(this);
    this._onMove = this._onMove.bind(this);
    this._onUp = this._onUp.bind(this);
    this._onResize = this._onResize.bind(this);
    this._onKey = this._onKey.bind(this);
    canvas.addEventListener('pointerdown', this._onDown);
    canvas.addEventListener('pointermove', this._onMove);
    canvas.addEventListener('pointerup', this._onUp);
    canvas.addEventListener('pointercancel', this._onUp);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('keydown', this._onKey);
    canvas.style.cursor = 'pointer';
  }

  destroy() {
    if (this.tutor) { this.tutor.detach(); this.tutor = null; }
    // Session-Ende: Punktestand still in die Bestenliste übernehmen
    if (window.Scoreboard) Scoreboard.submitQuiet('fachwerk', this.points, { streak: this.streak });
    this.canvas.removeEventListener('pointerdown', this._onDown);
    this.canvas.removeEventListener('pointermove', this._onMove);
    this.canvas.removeEventListener('pointerup', this._onUp);
    this.canvas.removeEventListener('pointercancel', this._onUp);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('keydown', this._onKey);
    for (const barId of ['game-kind-filter', 'game-source-filter']) {
      const bar = document.getElementById(barId);
      if (bar) {
        bar.style.display = 'none';
        bar.querySelectorAll('button').forEach(b => { b.onclick = null; });
      }
    }
    // Restore bottombar so DiagramGame's original "Neue Aufgabe" button works
    // again. Without this, FC's stale buttons stay in the DOM and their onclick
    // closures (referencing this destroyed FC instance) hijack the shared canvas
    // when the user switches into The Basics / Speed Run mode.
    const bb = document.querySelector('#game-view .bottombar');
    if (bb && this._origBottombarHTML !== undefined) {
      bb.innerHTML = this._origBottombarHTML;
    }
  }

  start() {
    document.getElementById('game-mode-title').textContent = 'Fachwerk Profi — Zeichnen';
    document.getElementById('game-timer').style.display = 'none';
    this.kindFilter = 'mix';
    this.sourceFilter = 'mix';
    this._setupActions();
    this._setupKindFilter();
    this._setupSourceFilter();
    if (window.StatikTutor) {
      this.tutor = new StatikTutor(this);
      this.tutor.attach();
    }
    this._resize();
    this.loadChallenge();
  }

  _setupSourceFilter() {
    const bar = document.getElementById('game-source-filter');
    if (!bar) return;
    bar.style.display = '';
    bar.querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', b.dataset.s === this.sourceFilter);
      b.onclick = () => {
        this.sourceFilter = b.dataset.s;
        bar.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
        this.loadChallenge();
      };
    });
  }

  _setupKindFilter() {
    const bar = document.getElementById('game-kind-filter');
    if (!bar) return;
    bar.style.display = '';
    bar.querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', b.dataset.k === this.kindFilter);
      b.onclick = () => {
        this.kindFilter = b.dataset.k;
        bar.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
        this.loadChallenge();
      };
    });
  }

  _setupActions() {
    const bb = document.querySelector('#game-view .bottombar');
    if (this._origBottombarHTML === undefined) this._origBottombarHTML = bb.innerHTML;
    bb.innerHTML = `
      <button class="btn-back" id="fc-cut">✂ Schnitt</button>
      <button class="btn-back" id="fc-solution">Lösung zeigen</button>
      <button class="btn-back" id="fc-clear">Zurücksetzen</button>
      <button class="btn-accent" id="fc-check" style="background:#7C5CE0">Prüfen</button>
      <button class="btn-accent" id="fc-next">Neue Aufgabe</button>
    `;
    document.getElementById('fc-check').onclick = () => this.checkAll();
    document.getElementById('fc-clear').onclick = () => this.clearAnswers();
    document.getElementById('fc-solution').onclick = () => { this.showSolution = !this.showSolution; this.draw(); };
    document.getElementById('fc-next').onclick = () => this.nextChallenge();
    document.getElementById('fc-cut').onclick = () => this.toggleCutMode();
  }

  async loadChallenge() {
    // Schnelles Klicken: nur der letzte Aufruf darf die Aufgabe setzen.
    const token = this._loadToken = (this._loadToken || 0) + 1;
    // Generierte Fachwerke sind ideale Fachwerke (nur N sinnvoll) — bei
    // Q-/M-Filter bleiben wir bei den Prüfungsaufgaben.
    const filter = this.kindFilter || 'mix';
    const genAllowed = filter === 'mix' || filter === 'N';
    const useGenerator = genAllowed && (
      this.sourceFilter === 'random' ||
      (this.sourceFilter === 'mix' && Math.random() < 0.4)
    );
    let picked = null;
    if (useGenerator) {
      try { picked = await this._fetchGeneratedTruss(); }
      catch (e) { /* Fallback auf Prüfungsaufgaben */ }
    }
    const fixes = picked ? [] : await this._getFixtures();
    if (token !== this._loadToken) return;
    if (!picked && !fixes.length) {
      this._updateStatus('Aufgaben konnten nicht geladen werden. Bitte Seite neu laden.');
      return;
    }

    const excluded = new Set();
    for (;;) {
      this.fixture = this._canonicalizeFixture(picked || this._pickExamFixture(fixes, excluded));
      this._resetAnswers();
      this._computedSolution = null;
      this._forces = null;
      await this._computeSolution();
      if (token !== this._loadToken) return;
      if (this.fixture.generated) { this.kind = 'N'; break; }
      const kinds = this._nonZeroKinds().filter(k => filter === 'mix' || k === filter);
      if (kinds.length) {
        const seen = this._loadSeen();
        const last = k => seen[`${this.fixture.id}|${k}`] || 0;
        const oldest = Math.min(...kinds.map(last));
        const pool = kinds.filter(k => last(k) === oldest);
        this.kind = pool[Math.floor(Math.random() * pool.length)];
        break;
      }
      excluded.add(this.fixture.id);
      if (excluded.size >= fixes.length) { this.kind = filter === 'mix' ? 'M' : filter; break; }
    }
    this._markSeen(this.fixture, this.kind);
    this.results = null;
    this.showSolution = false;
    this.showReactions = false;
    this.tutorHighlight = null;
    if (this.cutMode) this.toggleCutMode();
    this.cut = null;
    const paraHint = (this.fixture.parabolicBars?.[this.kind] || []).length
      ? ` Stäbe mit Streckenlast haben 3 Handles (Anfang/Mitte/Ende) — q bestimmt die Krümmung der Parabel.`
      : '';
    this._updateStatus(`Aufgabe ${this.challengeNumber}: Zeichne den ${this.kind}-Verlauf. Ziehe die Endpunkte ◯ senkrecht zur Stabachse.${paraHint}`);
    if (this.tutor) this.tutor.newTask();
    this.draw();
  }

  nextChallenge() {
    this.challengeNumber++;
    this.loadChallenge();
  }

  _updateStatus(msg) {
    document.getElementById('game-status').textContent = msg;
    document.getElementById('game-feedback').textContent = '';
  }

  _onResize() { this._resize(); this.draw(); }

  _resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = this.wrap.clientWidth, h = this.wrap.clientHeight;
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._cssW = w; this._cssH = h;
  }
}

window.FrameChallenge = FrameChallenge;
