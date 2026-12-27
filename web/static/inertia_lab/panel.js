'use strict';

// Inertia Lab: rechte Seite mit Rechenschritten, Antwortwahl und Auflösung.
(function () {

const FIELDS = InertiaLab.FIELDS;
const M = window.InertiaMath;
const UNIT = { A: 'a²', I: 'a⁴', D: 'a⁴' };
const IY = 'I<sub>y</sub>';

// Zahl kurz und exakt: 3, 0.25, 1/3, sonst drei Nachkommastellen
function num(x) {
  if (Math.abs(x * 100 - Math.round(x * 100)) < 1e-7) return String(Math.round(x * 100) / 100);
  for (let den = 3; den <= 144; den++) {
    const n = Math.round(x * den);
    if (Math.abs(n / den - x) < 1e-7) return n + '/' + den;
  }
  return x.toFixed(3);
}
function frac(top, bottom) { return `<span class="frac"><span>${top}</span><span>${bottom}</span></span>`; }

const lying = (p) => p.orient === 'left' || p.orient === 'right';

function shapeName(p) {
  if (p.type === 'rect') return p.b === p.h ? 'Quadrat' : 'Rechteck';
  return p.type === 'triangle' ? 'Dreieck' : 'Kreis';
}

// Formel eines Feldes, allgemein und mit eingesetzten Zahlen
function formula(g, field, numbers) {
  const p = g.part;
  const val = (key) => (numbers && p[key] != null ? num(p[key]) : key);
  const b = val('b'), h = val('h'), r = val('r');
  if (field === 'D') return numbers ? `${wrap(num(g.d))}² · ${wrap(num(g.A))}` : 'd² · A';
  if (field === 'A') {
    if (p.type === 'circle') return `π · ${wrap(r)}²`;
    return p.type === 'triangle' ? frac(`${b} · ${h}`, 2) : `${b} · ${h}`;
  }
  if (p.type === 'circle') return frac(`π · ${wrap(r)}⁴`, 4);
  return frac(`${b} · ${wrap(h)}³`, p.type === 'rect' ? 12 : lying(p) ? 48 : 36);
}
function wrap(s) { return s.includes('/') ? `(${s})` : s; }

function explain(g, field) {
  const p = g.part;
  if (field === 'A') return 'Wie viel Material ist es?';
  if (field === 'I') {
    if (p.type === 'circle') return 'Widerstand um die eigene Mitte des Teils.';
    if (p.type === 'triangle' && lying(p)) return 'Um die eigene Mitte. Hier geht die Achse durch die Spitze, darum 48 statt 36.';
    return 'Um die eigene Mitte des Teils. h steht senkrecht zur y-Achse und zählt darum hoch drei.';
  }
  if (g.d > 1e-9) return 'Zuschlag, weil die Mitte des Teils um d neben der y-Achse liegt.';
  return Math.abs(p.cy) > 1e-9
    ? 'Die Mitte liegt auf Höhe der y-Achse, also d = 0. Der seitliche Versatz zählt für I<sub>y</sub> nicht.'
    : 'Die Mitte liegt auf der y-Achse, also d = 0. Kein Zuschlag.';
}

const FIELD_NAME = { A: 'Fläche', I: 'Eigenanteil', D: 'Steiner-Anteil' };
const FIELD_SYMBOL = { A: 'A', I: 'I<sub>eigen</sub>', D: 'd² · A' };

Object.assign(InertiaLab.prototype, {
  _renderPanel() {
    if (this.view === 'idea') return this._renderIdea();
    const body = this.view === 'part' ? this._partHtml() : this.view === 'sum' ? this._sumHtml() : this._doneHtml();
    this.panel.innerHTML = (this.view === 'done' ? '' : this._stepsHtml()) + body;
    this._wirePanel();
  },

  _on(selector, event, fn) {
    this.panel.querySelectorAll(selector).forEach((e) => e.addEventListener(event, () => fn(e)));
  },

  _wirePanel() {
    this._on('[data-step]', 'click', (e) => {
      if (e.dataset.step === 'sum') this.goToSum(); else this.goToPart(+e.dataset.step);
    });
    this._on('.inertia-choice', 'click', (e) => this.pick(+e.dataset.i));
    this._on('[data-act="next"]', 'click', () => this.nextChallenge());
    if (this.view === 'part') this._wireFields();
  },

  _stepsHtml() {
    const step = (key, text, on, done, color) => `
      <button class="inertia-step${on ? ' on' : ''}" data-step="${key}" style="--c:${color}"${on ? ' aria-current="step"' : ''}>
        ${text}${done ? ' ✓' : ''}</button>`;
    return `<nav class="inertia-steps" aria-label="Rechenschritte">${this.groups.map((g, i) =>
      step(i, this.groupName(g), this.active === i, this.groupDone(i), this.groupColor(i))).join('')}
      ${step('sum', 'Zusammenzählen', this.view === 'sum', false, window.THEME.teal)}</nav>`;
  },

  // ===== Ein Teil rechnen =====
  _partHtml() {
    const g = this.groups[this.active], p = g.part, n = g.members.length;
    const size = p.type === 'circle' ? `r = ${num(p.r)}a` : `b = ${num(p.b)}a, h = ${num(p.h)}a`;
    const notes = [];
    if (g.sign < 0) notes.push((n > 1 ? 'Diese Teile sind Aussparungen.' : 'Dieses Teil ist eine Aussparung.') + ' Rechne ganz normal, abgezogen wird erst am Schluss.');
    if (n > 1) notes.push(`${n === 2 ? 'Beide' : `Alle ${n}`} Teile sind gleich gross und gleich weit von der y-Achse weg. Einmal rechnen genügt.`);
    if (this.active === 0) notes.push(this._centroidNote());
    return `
      <section class="inertia-card" style="--c:${this.groupColor(this.active)}">
        <h3>${this.groupName(g)}: ${shapeName(p)} <small>${size}</small></h3>
        ${notes.filter(Boolean).map((t) => `<p class="inertia-note">${t}</p>`).join('')}
        ${FIELDS.map((f) => this._fieldHtml(g, f)).join('')}
        <div class="inertia-contrib" id="inertia-contrib" aria-live="polite"></div>
      </section>
      <div class="inertia-actions">
        <button class="btn-accent" id="inertia-continue"></button>
      </div>`;
  },

  _fieldHtml(g, f) {
    const auto = this.answers[this.active][f].auto;
    return `
      <div class="inertia-field" data-f="${f}">
        <div class="inertia-field-text">
          <strong>${FIELD_NAME[f]}</strong>
          <span>${explain(g, f)}</span>
        </div>
        <div class="inertia-field-calc">
          <label for="inertia-in-${f}">${FIELD_SYMBOL[f]}${auto || f === 'D' ? '' : ` = ${formula(g, f)}`} =</label>
          ${auto ? '<b>0</b>' : `<span class="inertia-entry"><input id="inertia-in-${f}" class="inertia-input" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="inertia-msg-${f}"> ${UNIT[f]}</span>
          <button class="inertia-help" type="button"></button>`}
        </div>
        <div class="inertia-msg" id="inertia-msg-${f}" aria-live="polite"></div>
      </div>`;
  },

  _centroidNote() {
    const parts = this.challenge.parts;
    const moment = parts.reduce((s, p) => s + p.sign * Math.abs(p.cz) * M.partArea(p), 0);
    const signed = this.groups.every((g) => g.d < 1e-9
      || g.members.reduce((s, m) => s + parts[m].cz, 0) === 0);
    if (signed || !moment) return '';
    // Unsymmetrisch: zeigen, woher die Lage der y-Achse kommt
    const bottom = Math.min(...parts.map((p) => M.partExtents(p).minZ));
    const top = parts.map((p) => `${p.sign < 0 ? '−' : ''}${num(M.partArea(p))}·${num(p.cz - bottom)}`).join(' + ');
    const area = parts.map((p) => `${p.sign < 0 ? '−' : ''}${num(M.partArea(p))}`).join(' + ');
    return `Die y-Achse geht durch den Schwerpunkt des ganzen Querschnitts. Von der Unterkante aus: z<sub>S</sub> = ${frac(top, area)} a = ${num(-bottom)}a.`;
  },

  _wireFields() {
    const g = this.groups[this.active];
    this.panel.querySelectorAll('.inertia-field').forEach((row) => {
      const f = row.dataset.f, a = this.answers[this.active][f];
      const input = row.querySelector('input');
      row.addEventListener('mouseenter', () => { this.field = f; this._draw(); });
      row.addEventListener('mouseleave', () => { this.field = this._focusedField(); this._draw(); });
      if (!input) return;
      input.value = a.text;
      input.addEventListener('focus', () => { this.field = f; this._draw(); });
      input.addEventListener('blur', () => { this.field = null; this._draw(); });
      input.addEventListener('input', () => {
        // Richtig sofort zeigen, Fehler erst nach Enter oder Verlassen
        this.setAnswer(f, input.value);
        this._updateField(row, a, a.state !== 'ok');
        this._updateContribution();
      });
      input.addEventListener('change', () => this._updateField(row, a));
      input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        this._updateField(row, a);
        if (a.state === 'ok') this._focusNext();
      });
      row.querySelector('.inertia-help').addEventListener('click', () => {
        if (a.hint === 0) {
          a.hint = 1;
        } else {
          a.revealed = true;
          input.value = num(g[f]);
          this.setAnswer(f, input.value);
          this._updateContribution();
        }
        this._updateField(row, a);
      });
      this._updateField(row, a);
    });
    document.getElementById('inertia-continue').addEventListener('click', () => this._continue());
    this._updateContribution();
  },

  _focusedField() {
    const e = document.activeElement, row = e && e.closest && e.closest('.inertia-field');
    return row ? row.dataset.f : null;
  },

  _focusNext() {
    const open = [...this.panel.querySelectorAll('.inertia-field')]
      .find((r) => this.answers[this.active][r.dataset.f].state !== 'ok');
    (open ? open.querySelector('input') : document.getElementById('inertia-continue')).focus();
  },

  // typing: noch am Tippen, darum keinen Fehler melden
  _updateField(row, a, typing) {
    const g = this.groups[this.active], f = row.dataset.f;
    const input = row.querySelector('input'), help = row.querySelector('.inertia-help');
    const ok = a.state === 'ok', bad = a.state === 'bad' && !typing;
    input.classList.toggle('ok', ok);
    input.classList.toggle('bad', bad);
    input.setAttribute('aria-invalid', bad);
    help.hidden = ok;
    help.textContent = a.hint ? 'Lösung' : 'Tipp';
    const lines = [];
    if (a.hint && !ok) lines.push(`Eingesetzt: ${formula(g, f, true)}`);
    if (bad) lines.push(`<span class="bad">${a.message}</span>`);
    if (ok) {
      // Bei eingetippter Rechnung das Ergebnis dazu zeigen
      const typed = /[-+*·×/^²³⁴()πp]/.test(a.text) && num(g[f]) !== a.text.trim();
      lines.push(`<span class="ok">Richtig${typed ? `, das sind ${num(g[f])} ${UNIT[f]}` : ''}.</span>`);
    }
    row.querySelector('.inertia-msg').innerHTML = lines.join('<br>');
  },

  _updateContribution() {
    const i = this.active, g = this.groups[i], done = this.groupDone(i);
    document.getElementById('inertia-contrib').innerHTML = done
      ? `Beitrag${g.members.length > 1 ? ' pro Teil' : ''}: ${num(g.I)} + ${num(g.D)} = <b>${num(g.I + g.D)} a⁴</b>`
      : 'Beitrag = Eigenanteil + Steiner-Anteil';
    const btn = this.panel.querySelector(`[data-step="${i}"]`);
    btn.textContent = this.groupName(g) + (done ? ' ✓' : '');
    const next = document.getElementById('inertia-continue');
    const target = this._nextOpen();
    next.textContent = !done ? 'Direkt zur Antwortwahl'
      : target == null ? 'Zusammenzählen →' : `Weiter zu ${this.groupName(this.groups[target])} →`;
    next.className = done ? 'btn-accent' : 'btn-back';
  },

  _nextOpen() {
    const open = this.groups.findIndex((g, i) => i !== this.active && !this.groupDone(i));
    return open < 0 ? null : open;
  },

  _continue() {
    const target = this.groupDone(this.active) ? this._nextOpen() : null;
    if (target == null) { this.goToSum(); return; }
    this.goToPart(target);
    // Mit Tastatur direkt weiterrechnen; auf dem Handy keine Tastatur aufklappen
    if (window.matchMedia('(hover: hover)').matches) this.panel.querySelector('.inertia-input').focus();
  },

  // ===== Zusammenzählen =====
  _sumHtml() {
    const rows = this.groups.map((g, i) => {
      const done = this.groupDone(i), n = g.members.length;
      const value = done
        ? `${n > 1 ? n + ' · ' : ''}${num(g.I + g.D)} a⁴`
        : `<button class="inertia-link" data-step="${i}">noch ausrechnen</button>`;
      return `<li style="--c:${this.groupColor(i)}"><span>${this.groupName(g)}</span><span class="v">${g.sign < 0 ? '−' : '+'} ${value}</span></li>`;
    }).join('');
    return `
      <section class="inertia-card" style="--c:${window.THEME.teal}">
        <h3>Beiträge zusammenzählen</h3>
        <ul class="inertia-sum">${rows}</ul>
      </section>
      <h3 class="inertia-question">Wie gross ist ${IY}?</h3>
      <div class="inertia-choices">${this._choicesHtml(false)}</div>`;
  },

  _choicesHtml(done) {
    return this.options.map((o, i) => `
      <button class="inertia-choice${done && o.correct ? ' correct' : ''}${done && i === this.picked && !o.correct ? ' wrong' : ''}" data-i="${i}"${done ? ' disabled' : ''}>
        <span class="choice-letter">${String.fromCharCode(65 + i)}</span>
        <span class="choice-label">${o.label}</span>
      </button>`).join('');
  },

  // ===== Auflösung =====
  _doneHtml() {
    const o = this.options[this.picked];
    const verdict = o.correct
      ? `<div class="inertia-verdict ok"><strong>Richtig, +3 Punkte.</strong>${this.streak > 1 ? ` ${this.streak} in Folge.` : ''}</div>`
      : `<div class="inertia-verdict bad"><strong>${o.label} stimmt nicht.</strong> ${o.why}</div>`;
    const biggest = Math.max(...this.groups.map((g) => g.members.length * (g.I + g.D)));
    const rows = this.groups.map((g, i) => {
      const n = g.members.length, w = (v) => (100 * n * v / biggest).toFixed(1);
      const total = num(n * (g.I + g.D));
      return `
        <li style="--c:${this.groupColor(i)}">
          <div class="inertia-line"><span>${this.groupName(g)}</span>
            <span class="v">${g.sign < 0 ? '− ' : ''}${n > 1 ? `${n} · ` : ''}(${num(g.I)} + ${num(g.D)}) = <b>${g.sign < 0 ? '−' : ''}${total} a⁴</b></span></div>
          <div class="inertia-bar" aria-hidden="true"><i style="width:${w(g.I)}%"></i><i class="steiner" style="width:${w(g.D)}%"></i></div>
        </li>`;
    }).join('');
    const eigen = this.groups.reduce((s, g) => s + g.sign * g.members.length * g.I, 0);
    const truth = M.totalIy(this.challenge.parts);
    const share = Math.round(100 * (truth - eigen) / truth);
    const steiner = this.groups.some((g) => g.d > 1e-9);
    const lesson = !steiner
      ? 'Alle Teile liegen mit ihrer Mitte auf der y-Achse. Darum gibt es hier keinen Steiner-Anteil.'
      : `${share} % von ${IY} kommen vom Steiner-Anteil. Material weit weg von der Achse bringt am meisten.`;
    return `
      ${verdict}
      <section class="inertia-card" style="--c:${window.THEME.teal}">
        <h3>Rechenweg</h3>
        <ul class="inertia-result">${rows}</ul>
        ${steiner ? '<p class="inertia-legend"><i></i> Eigenanteil <i class="steiner"></i> Steiner-Anteil</p>' : ''}
        <p class="inertia-total">${IY} = <b>${M.formatIaPow4(truth)}</b></p>
        <p class="inertia-note">${lesson}</p>
      </section>
      <div class="inertia-actions"><button class="btn-accent" data-act="next">Neue Aufgabe →</button></div>
      <div class="inertia-choices">${this._choicesHtml(true)}</div>`;
  },
});

InertiaLab.num = num;
InertiaLab.frac = frac;
})();
