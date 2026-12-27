'use strict';

// The Basics und Speed Run: Spielablauf, Punkte, Timer und Leinwand.
// Die übrigen Dateien in diesem Ordner ergänzen die Klasse über den Prototyp und
// müssen danach geladen werden.

const C = window.THEME; // zentrale Palette (theme.js)

const MODE_CONFIG = {
  basics:    { title: 'The Basics',     range: [1, 10],   timer: null, color: '#2F6FED' },
  fachwerk:  { title: 'Fachwerk Profi', range: [11, 20],  timer: null, color: '#7C5CE0' },
  speedrun:  { title: 'Speed Run',      range: [1, 20],   timer: 30,   color: '#D98634' },
};

class DiagramGame {
  constructor(canvas, wrap, mode) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.wrap = wrap;
    this.mode = mode || 'basics';
    this.cfg = MODE_CONFIG[this.mode] || MODE_CONFIG.basics;
    this.challenge = null;
    this.optionBoxes = {};
    this.selectedId = null;
    this.checkedId = null;
    this.points = 0;
    this.streak = 0;
    this.challengeNumber = 1;
    this.timerSeconds = 0;
    this.timerInterval = null;
    this.gameOver = false;
    this._onClick = this._onClick.bind(this);
    this._onResize = this._onResize.bind(this);
    canvas.addEventListener('pointerup', this._onClick);
    window.addEventListener('resize', this._onResize);
  }

  destroy() {
    this._clearTimer();
    this.canvas.removeEventListener('pointerup', this._onClick);
    window.removeEventListener('resize', this._onResize);
    // Session-Ende: Basics-Punktestand still in die Bestenliste übernehmen
    // (Speed Run trägt sich über den Game-Over-Screen ein).
    if (this.mode === 'basics' && window.Scoreboard) {
      Scoreboard.submitQuiet('basics', this.points, { streak: this.streak });
    }
  }

  start() {
    document.getElementById('game-mode-title').textContent = this.cfg.title;
    const timerEl = document.getElementById('game-timer');
    timerEl.style.display = this.cfg.timer ? '' : 'none';
    this._hideExplanation();
    this._hideGameover();
    this._resize();
    this.loadChallenge();
  }

  restart() {
    this.points = 0;
    this.streak = 0;
    this.challengeNumber = 1;
    this.gameOver = false;
    this._hideGameover();
    this._hideExplanation();
    this.loadChallenge();
  }

  _pickChallengeNumber() {
    const [lo, hi] = this.cfg.range;
    return Math.floor(Math.random() * (hi - lo + 1)) + lo;
  }

  async loadChallenge() {
    this._clearTimer();
    this._setFeedback(this.mode === 'speedrun' ? 'Schnell! Klicke den richtigen Verlauf.' : 'Klicke den richtigen Verlauf an.', C.muted);
    this.challenge = await this._fetchFreshChallenge();
    this.selectedId = null;
    this.checkedId = null;
    this.optionBoxes = {};
    this._updateStatus();
    this.draw();
    if (this.cfg.timer) this._startTimer(this.cfg.timer);
  }

  // Zieht neu, solange das gleiche Bild mit der gleichen Frage in den letzten
  // Aufgaben schon vorkam.
  async _fetchFreshChallenge() {
    const recent = this._recentPictures = this._recentPictures || [];
    let challenge = null, key = '';
    for (let i = 0; i < 12; i++) {
      const resp = await fetch('/api/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          convention_id: 'uni',
          challenge_number: this._pickChallengeNumber(),
          seed: Math.floor(Math.random() * 1e9),
        }),
      });
      challenge = await resp.json();
      key = this._pictureKey(challenge);
      if (!recent.includes(key)) break;
    }
    recent.push(key);
    if (recent.length > 30) recent.shift();
    return challenge;
  }

  // Gleiches System, gleiche Lastlage, gleiche Frage. Beträge zählen nicht.
  _pictureKey(ch) {
    const sign = v => Math.sign(v || 0);
    const sys = ch.truss || ch.frame;
    if (sys) {
      return JSON.stringify([ch.diagram_kind, sys.joints, sys.bars, sys.supports,
        sys.loads.map(l => [l.joint_id, sign(l.fx), sign(l.fy)])]);
    }
    const b = ch.beam || {};
    return JSON.stringify([ch.diagram_kind,
      (b.supports || []).map(s => [s.x / b.length, s.support_type]),
      (b.point_loads || []).map(l => [(l.x / b.length).toFixed(1), sign(l.force_y), sign(l.force_x)]),
      (b.distributed_loads || []).map(q => [q.x_start / b.length, q.x_end / b.length, sign(q.q)])]);
  }

  nextChallenge() {
    if (this.gameOver) return;
    this.challengeNumber++;
    this.loadChallenge();
  }

  _startTimer(seconds) {
    this.timerSeconds = seconds;
    this._updateTimerDisplay();
    this.timerInterval = setInterval(() => {
      this.timerSeconds -= 0.1;
      if (this.timerSeconds <= 0) {
        this.timerSeconds = 0;
        this._updateTimerDisplay();
        this._clearTimer();
        this._triggerGameover('Zeit abgelaufen!');
        return;
      }
      this._updateTimerDisplay();
    }, 100);
  }

  _clearTimer() {
    if (this.timerInterval) { clearInterval(this.timerInterval); this.timerInterval = null; }
  }

  _updateTimerDisplay() {
    const el = document.getElementById('game-timer');
    el.textContent = this.timerSeconds.toFixed(1) + 's';
    el.classList.toggle('warn', this.timerSeconds < 8);
  }

  _onClick(e) {
    if (!this.challenge || this.checkedId !== null || this.gameOver) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    for (const [id, b] of Object.entries(this.optionBoxes)) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        this._checkOption(id);
        return;
      }
    }
  }

  _checkOption(optionId) {
    this.selectedId = optionId;
    this.checkedId = optionId;
    const isCorrect = optionId === this.challenge.correct_option_id;
    this._clearTimer();
    if (isCorrect) {
      this.streak++;
      // Streak-Bonus: ab 3 richtigen in Folge gibt es +25 obendrauf
      const bonus = this.streak >= 3 ? 25 : 0;
      this.points += 100 + bonus;
      const bonusText = bonus ? ` (+${100 + bonus}, Streak ×${this.streak} 🔥)` : '';
      this._setFeedback('✓ Richtig!' + bonusText + ' ' + this.challenge.explanation, C.green);
      this._saveProgress(true);
      this.draw();
      if (this.mode === 'speedrun') {
        setTimeout(() => this.nextChallenge(), 900);
      } else {
        setTimeout(() => this.nextChallenge(), 1600);
      }
    } else {
      this.points -= 100;
      this._setFeedback('✗ Falsch.', C.red);
      this._saveProgress(false);
      this.draw();
      if (this.mode === 'speedrun') {
        this._triggerGameover('Falsche Antwort!');
      } else {
        setTimeout(() => this._showExplanation(), 350);
      }
    }
    this._updateStatus();
  }

  _triggerGameover(reason) {
    this.gameOver = true;
    this._clearTimer();
    document.getElementById('gameover-reason').textContent = reason;
    document.getElementById('gameover-score').textContent = this.points + ' Punkte';
    document.getElementById('gameover-streak').textContent =
      'Du hast ' + this.streak + ' Aufgabe' + (this.streak === 1 ? '' : 'n') + ' in Folge richtig gelöst.';
    this._setupHighscoreEntry();
    document.getElementById('gameover-overlay').style.display = 'flex';
  }

  // Highscore-Eintrag im Game-Over-Screen (Speed Run)
  _setupHighscoreEntry() {
    const box = document.getElementById('gameover-highscore');
    if (!box || !window.Scoreboard) return;
    const rankEl = document.getElementById('gameover-rank');
    const nameEl = document.getElementById('gameover-name');
    const submitEl = document.getElementById('gameover-submit');
    const rank = Scoreboard.placement('speedrun', this.points);
    if (rank === null) { box.style.display = 'none'; return; }
    box.style.display = '';
    rankEl.textContent = `Highscore geknackt — Platz ${rank} der Bestenliste!`;
    nameEl.style.display = ''; submitEl.style.display = '';
    nameEl.value = Scoreboard.playerName();
    const finalScore = this.points, finalStreak = this.streak;
    submitEl.onclick = () => {
      Scoreboard.setPlayerName(nameEl.value);
      const placed = Scoreboard.submit('speedrun', nameEl.value, finalScore, { streak: finalStreak });
      rankEl.textContent = placed !== null
        ? `Eingetragen: Platz ${placed} für ${nameEl.value.trim() || 'Anonym'}.`
        : 'Eingetragen.';
      nameEl.style.display = 'none'; submitEl.style.display = 'none';
    };
  }

  _hideGameover() { document.getElementById('gameover-overlay').style.display = 'none'; }

  _updateStatus() {
    const label = this.streak >= 2
      ? `Aufgabe ${this.challengeNumber} • Streak ${this.streak} 🔥`
      : `Aufgabe ${this.challengeNumber}`;
    document.getElementById('game-status').textContent = label;
    const el = document.getElementById('game-points');
    el.textContent = (this.points >= 0 ? '+' : '') + this.points + ' Punkte';
    el.style.color = this.points >= 0 ? this.cfg.color : '#D9534F';
  }

  _setFeedback(msg, color) {
    const el = document.getElementById('game-feedback');
    el.textContent = msg;
    el.style.color = color;
  }

  async _saveProgress(wasCorrect) {
    try {
      await fetch('/api/save-progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'diagram_choice', points: this.points,
          last_answer_correct: wasCorrect, active_convention: 'uni',
        }),
      });
    } catch (e) { /* ignore offline */ }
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

window.DiagramGame = DiagramGame;
