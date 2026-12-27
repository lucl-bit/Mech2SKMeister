'use strict';

// Inertia Lab: Trainer für Flächenträgheitsmomente, gestaltet wie die
// Prüfungsblätter: links Frage, Zeichnung und Antworttabelle, rechts die
// Rechenhilfe. Ablauf pro Aufgabe (this.view):
//   'part'  ein Teil rechnen
//   'sum'   Beiträge zusammenzählen
//   'done'  Auflösung mit Rechenweg, nachdem eine Antwort angekreuzt ist
//   'idea'  Einstieg mit Schieberegler (idea.js)
// Die Antworttabelle ist in 'part' und 'sum' immer offen.
(function () {

const IDEA_SEEN_KEY = 'inertia_idea_seen';
const COUNTS_KEY = 'inertia_task_counts';

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* Speicher gesperrt */ }
}

class InertiaLab {
  constructor(svg, wrap) {
    this.svg = svg;
    this.wrap = wrap;
    this.panel = document.getElementById('inertia-panel');
    this.points = 0;
    this.streak = 0;
    this.challengeNumber = 0;
    this.source = 'mix';
    this.counts = load(COUNTS_KEY, {});
    this._draw = this._draw.bind(this);
    window.addEventListener('resize', this._draw);
    document.querySelectorAll('#inertia-source-filter button').forEach((b) => {
      b.classList.toggle('active', b.dataset.s === this.source);
      b.onclick = () => this.setSource(b.dataset.s);
    });
  }

  start() {
    this.nextChallenge();
    if (!load(IDEA_SEEN_KEY, 0)) this.showIdea();
  }

  destroy() {
    window.removeEventListener('resize', this._draw);
    document.getElementById('cheatsheet-panel').classList.remove('open');
    // Session-Ende: Punktestand still in die Bestenliste übernehmen
    if (window.Scoreboard) Scoreboard.submitQuiet('inertia', this.points);
  }

  // ===== Ablauf =====
  setSource(source) {
    this.source = source;
    document.querySelectorAll('#inertia-source-filter button')
      .forEach((b) => b.classList.toggle('active', b.dataset.s === source));
    if (this.view === 'idea') this.closeIdea();
    this.nextChallenge();
  }

  // Selten gesehene Aufgaben zuerst, davon die leichteren. So kommt jede
  // Aufgabe einmal dran, bevor sich eine wiederholt, auch über Sitzungen hinweg.
  _chooseTask() {
    if (this.source === 'random') return window.generateInertiaChallenge();
    const pool = window.InertiaTasks.filter((t) => this.source === 'mix' || t.source === 'exam');
    const rank = (t) => 10 * (this.counts[t.id] || 0) + t.level + (t === this.challenge ? 1000 : 0);
    const best = Math.min(...pool.map(rank));
    const candidates = pool.filter((t) => rank(t) === best);
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  nextChallenge() { this.loadTask(this._chooseTask()); }

  loadTask(task) {
    this.challengeNumber++;
    this.challenge = task;
    if (task.id !== 'random') {
      this.counts[task.id] = (this.counts[task.id] || 0) + 1;
      save(COUNTS_KEY, this.counts);
    }
    this.units = task.units || InertiaCheck.UNITS;
    this.groups = InertiaCheck.groupParts(task);
    this.answers = this.groups.map((g) => {
      const row = {};
      for (const f of g.fields) {
        row[f.key] = { text: '', state: f.auto ? 'ok' : 'empty', message: '', hint: 0, revealed: false };
      }
      return row;
    });
    this.options = InertiaCheck.buildOptions(task);
    this.picked = null;
    this.tablePoints = 0;
    this.goToPart(0);
    document.querySelector('.inertia-body').scrollTop = 0;
  }

  goToPart(i) { this.view = 'part'; this.active = i; this.field = null; this._render(); }
  goToSum() { this.view = 'sum'; this.active = null; this.field = null; this._render(); }

  showIdea() {
    this.returnTo = { view: this.view, active: this.active };
    this.view = 'idea';
    this.field = null;
    this._render();
  }

  closeIdea() {
    save(IDEA_SEEN_KEY, 1);
    this.view = this.returnTo.view;
    this.active = this.returnTo.active;
    this._render();
  }

  groupDone(i) { return Object.values(this.answers[i]).every((a) => a.state === 'ok'); }
  allDone() { return this.groups.every((g, i) => this.groupDone(i)); }

  setAnswer(field, text) {
    const g = this.groups[this.active], a = this.answers[this.active][field.key];
    a.text = text;
    const r = InertiaCheck.checkField(g, field, text);
    a.state = r.state;
    a.message = r.text;
    // Einmal pro Aufgabe: alle Teile selbst gerechnet
    if (!this.tablePoints && this.allDone()
        && !this.answers.some((row) => Object.values(row).some((x) => x.revealed))) {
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
    this.active = null;
    this.field = null;
    this._render();
    // Schmale Fenster scrollen als Ganzes: Auflösung in den Blick holen
    const body = document.querySelector('.inertia-body');
    if (body.scrollHeight > body.clientHeight) {
      body.scrollTop = this.panel.offsetTop - body.offsetTop - this.wrap.offsetHeight;
    }
  }

  // ===== Ausgabe =====
  _render() {
    document.getElementById('inertia-view').classList.toggle('idea', this.view === 'idea');
    this._renderHeader();
    this._renderSheet();
    this._renderPanel();
    this._draw();
    this.panel.scrollTop = 0;
  }

  _renderHeader() {
    document.getElementById('inertia-title').textContent = this.view === 'idea'
      ? 'Was ist ein Flächenträgheitsmoment?' : this.challenge.title;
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

window.InertiaLab = InertiaLab;
})();
