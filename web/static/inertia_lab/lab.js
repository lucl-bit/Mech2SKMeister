'use strict';

// Inertia Lab: Trainer für Flächenträgheitsmomente I_y.
// Ablauf pro Aufgabe (this.view):
//   'part'  ein Teil rechnen: Fläche, Eigenanteil, Steiner-Anteil
//   'sum'   Beiträge zusammenzählen und I_y aus 8 Antworten wählen
//   'done'  Auflösung mit Rechenweg
//   'idea'  Einstieg mit Schieberegler (idea.js)
//
// Läuft ganz im Browser. Aufgaben kommen aus InertiaFixtures und
// generateInertiaChallenge, die Prüfung der Eingaben aus mistakes.js.
(function () {

const FIELDS = ['A', 'I', 'D'];
const IDEA_SEEN_KEY = 'inertia_idea_seen';

class InertiaLab {
  constructor(svg, wrap, level) {
    this.svg = svg;
    this.wrap = wrap;
    this.panel = document.getElementById('inertia-panel');
    this.level = level || 'mid';
    this.points = 0;
    this.streak = 0;
    this.challengeNumber = 0;
    this._draw = this._draw.bind(this);
    window.addEventListener('resize', this._draw);
  }

  start() {
    this.nextChallenge();
    let seen = false;
    try { seen = !!localStorage.getItem(IDEA_SEEN_KEY); } catch (e) { /* Speicher gesperrt */ }
    if (!seen) this.showIdea();
  }

  destroy() {
    window.removeEventListener('resize', this._draw);
    document.getElementById('cheatsheet-panel').classList.remove('open');
    // Session-Ende: Punktestand still in die Bestenliste übernehmen
    if (window.Scoreboard) Scoreboard.submitQuiet('inertia', this.points);
  }

  // ===== Ablauf =====
  nextChallenge() {
    this.challengeNumber++;
    // Zuerst alle festen Aufgaben, danach gemischt mit Zufallsquerschnitten.
    const fix = window.InertiaFixtures;
    const useFixture = this.challengeNumber <= fix.length || Math.random() < 0.35;
    this.challenge = useFixture
      ? fix[(this.challengeNumber - 1) % fix.length]
      : window.generateInertiaChallenge(this.level);
    this.groups = InertiaCheck.groupParts(this.challenge.parts);
    // Eingaben je Teil. Liegt das Teil auf der Achse, ist der Steiner-Anteil 0.
    this.answers = this.groups.map((g) => ({
      A: this._emptyAnswer(), I: this._emptyAnswer(),
      D: g.d < 1e-9 ? { text: '0', state: 'ok', auto: true } : this._emptyAnswer(),
    }));
    this.options = InertiaCheck.buildOptions(this.challenge.parts);
    this.picked = null;
    this.tablePoints = 0;
    this.goToPart(0);
  }

  _emptyAnswer() { return { text: '', state: 'empty', message: '', hint: 0, revealed: false }; }

  goToPart(i) { this.view = 'part'; this.active = i; this.field = null; this._render(); }
  goToSum() { this.view = 'sum'; this.active = null; this.field = null; this._render(); }

  showIdea() {
    this.returnTo = { view: this.view, active: this.active };
    this.view = 'idea';
    this.field = null;
    this._render();
  }

  closeIdea() {
    try { localStorage.setItem(IDEA_SEEN_KEY, '1'); } catch (e) { /* Speicher gesperrt */ }
    this.view = this.returnTo.view;
    this.active = this.returnTo.active;
    this._render();
  }

  groupDone(i) { return FIELDS.every((f) => this.answers[i][f].state === 'ok'); }
  allDone() { return this.groups.every((g, i) => this.groupDone(i)); }

  setAnswer(field, text) {
    const a = this.answers[this.active][field];
    a.text = text;
    const r = InertiaCheck.checkField(this.groups[this.active], field, text);
    a.state = r.state;
    a.message = r.text;
    // Einmal pro Aufgabe: alle Teile selbst gerechnet
    if (!this.tablePoints && this.allDone()
        && this.answers.every((row) => FIELDS.every((f) => !row[f].revealed))) {
      this.tablePoints = 2;
      this.points += 2;
      this._renderHeader();
    }
  }

  pick(i) {
    if (this.picked != null) return;
    this.picked = i;
    if (this.options[i].correct) {
      this.points += 3;
      this.streak++;
    } else {
      this.points = Math.max(0, this.points - 1);
      this.streak = 0;
    }
    this.view = 'done';
    this._render();
  }

  // ===== Ausgabe =====
  _render() {
    this._renderHeader();
    this._renderPanel();
    this._draw();
    this.panel.scrollTop = 0;
  }

  _renderHeader() {
    document.getElementById('inertia-title').textContent = this.view === 'idea'
      ? 'Was ist ein Flächenträgheitsmoment?'
      : `Aufgabe ${this.challengeNumber}: ${this.challenge.title}`;
    document.getElementById('inertia-points').textContent = this.points + ' Punkte';
  }

  groupColor(i) {
    const fills = window.THEME.partFills;
    return fills[i % fills.length];
  }

  groupName(g) {
    const n = g.members.map((m) => m + 1);
    return n.length === 1 ? 'Teil ' + n[0] : 'Teile ' + n.slice(0, -1).join(', ') + ' und ' + n[n.length - 1];
  }
}

InertiaLab.FIELDS = FIELDS;
window.InertiaLab = InertiaLab;
})();
