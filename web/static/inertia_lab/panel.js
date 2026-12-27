'use strict';

// Inertia Lab: Frage und Antworttabelle auf dem Prüfungsblatt, daneben die
// Rechenhilfe mit Rechenschritten und Auflösung.
(function () {

const M = window.InertiaMath;
const num = M.formatNum;

function shapeName(p) {
  if (p.type === 'rect') return p.b === p.h ? 'Quadrat' : 'Rechteck';
  return {
    triangle: 'Dreieck', circle: 'Kreis', square45: 'Gedrehtes Quadrat', strip: 'Dünner Streifen',
    tilted: 'Geneigtes Rechteck', lens: 'Integral über die Höhe',
  }[p.type];
}

Object.assign(InertiaLab.prototype, {
  // ===== Prüfungsblatt =====
  _renderSheet() {
    const t = this.challenge;
    document.getElementById('inertia-question').innerHTML = `
      <div class="inertia-q-head"><u>${t.question ? `Frage ${t.question} (${t.points}):` : 'Übungsaufgabe:'}</u>
        <span>${t.exam || ''}</span></div>
      <p>${t.text}</p>`;
    const symbol = `<i>I<sub>${t.symbol}</sub></i>`, unit = `<i>${this.units.I}</i>`;
    const done = this.view === 'done', n = this.options.length, columns = n === 9 ? 3 : n === 5 ? 5 : 4;
    const host = document.getElementById('inertia-answers');
    host.style.setProperty('--columns', columns);
    host.innerHTML = `
      <div class="inertia-answers-head">${t.question ? `<b>${t.question}.</b>` : ''}<span>${n} mögliche Antworten</span></div>
      <div class="inertia-answers-grid">${this.options.map((o, i) => `
        <button class="inertia-choice${done && o.correct ? ' correct' : ''}${done && i === this.picked && !o.correct ? ' wrong' : ''}"${done ? ' disabled' : ''}>
          <span class="inertia-letter">${String.fromCharCode(65 + i)}</span>
          <span>${symbol} = ${o.text === '1' ? '' : M.fractionHtml(o.text)}${unit}</span>
        </button>`).join('')}</div>`;
    host.querySelectorAll('.inertia-choice').forEach((b, i) => b.addEventListener('click', () => this.pick(i)));
  },

  // ===== Rechenhilfe =====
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
    this._on('[data-act="next"]', 'click', () => this.nextChallenge());
    if (this.view === 'part') this._wireFields();
  },

  _stepsHtml() {
    const step = (key, text, on, done, color) => `
      <button class="inertia-step${on ? ' on' : ''}" data-step="${key}" style="--c:${color}"${on ? ' aria-current="step"' : ''}>
        ${text}${done ? ' ✓' : ''}</button>`;
    return `<nav class="inertia-steps" aria-label="Rechenschritte">${this.groups.map((g, i) =>
      step(i, this.groupName(g), this.active === i, this.groupDone(i), this.groupColor(i))).join('')}
      ${step('sum', this._sumTitle(), this.view === 'sum', false, window.THEME.teal)}</nav>`;
  },

  // Ein einzelnes Teil hat nichts zum Zusammenzählen
  _sumTitle() {
    return this.challenge.parts.length === 1 ? 'Ergebnis' : 'Zusammenzählen';
  },

  // ===== Ein Teil rechnen =====
  _partHtml() {
    const g = this.groups[this.active], n = g.members.length, t = this.challenge;
    const notes = [];
    if (this.active === 0) notes.push(t.note, this._centroidNote());
    if (g.sign < 0) notes.push((n > 1 ? 'Diese Teile sind Aussparungen.' : 'Dieses Teil ist eine Aussparung.') + ' Rechne ganz normal, abgezogen wird erst am Schluss.');
    if (n > 1) notes.push(`${n === 2 ? 'Beide' : `Alle ${n}`} Teile sind gleich gross und gleich weit von der Bezugsachse weg. Einmal rechnen genügt.`);
    const name = t.parts.length === 1 ? '' : this.groupName(g) + ': ';
    return `
      <section class="inertia-card" style="--c:${this.groupColor(this.active)}">
        <h3>${name}${shapeName(g.part)} <small>${this._sizeText(g.part)}</small></h3>
        ${notes.filter(Boolean).map((x) => `<p class="inertia-note">${x}</p>`).join('')}
        ${g.fields.map((f) => this._fieldHtml(f)).join('')}
        <div class="inertia-contrib" id="inertia-contrib" aria-live="polite"></div>
      </section>
      <div class="inertia-actions">
        <button class="btn-accent" id="inertia-continue"></button>
      </div>
      <p class="inertia-note">Du kannst jederzeit direkt in der Tabelle antworten, wie in der Prüfung.</p>`;
  },

  _sizeText(p) {
    const u = this.units, len = M.formatLength;
    switch (p.type) {
      case 'circle': return `r = ${len(p.r, u.perp)}`;
      case 'square45': return p.given ? `Seite ${p.given}` : `s = ${len(p.s, u.perp)}`;
      case 'strip': return `L = ${len(p.L, u.perp)}, h = ${len(p.h, u.perp)}, Dicke t`;
      case 'lens': return '';
      default: return `${this.challenge.widthName || 'b'} = ${len(p.b, u.along)}, h = ${len(p.h, u.perp)}`;
    }
  },

  _fieldHtml(f) {
    return `
      <div class="inertia-field" data-f="${f.key}">
        <div class="inertia-field-text">
          <strong>${f.name}</strong>
          <span>${f.explain}</span>
        </div>
        <div class="inertia-field-calc">
          <label for="inertia-in-${f.key}">${f.symbol}${f.formula && ` = ${f.formula}`} =</label>
          ${f.auto ? '<b>0</b>' : `<span class="inertia-entry"><input id="inertia-in-${f.key}" class="inertia-input" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="inertia-msg-${f.key}"> ${f.unit}</span>
          <button class="inertia-help" type="button"></button>`}
        </div>
        <div class="inertia-msg" id="inertia-msg-${f.key}" aria-live="polite"></div>
      </div>`;
  },

  _centroidNote() {
    const { parts, turn } = this.challenge;
    const moment = this.groups.reduce((s, g) => s + Math.abs(g.members.reduce((x, m) => x + parts[m].cz, 0)), 0);
    if (moment < 1e-9) return '';
    // Unsymmetrisch: zeigen, woher die Lage der Bezugsachse kommt
    const start = Math.min(...parts.map((p) => M.partExtents(p).minZ));
    const signed = (text, p, i) => (p.sign < 0 ? ' − ' : i ? ' + ' : '') + text;
    const top = parts.map((p, i) => signed(`${num(M.partArea(p))}·${num(p.cz - start)}`, p, i)).join('');
    const area = parts.map((p, i) => signed(num(M.partArea(p)), p, i)).join('');
    return `Die Achse geht durch den Schwerpunkt des ganzen Querschnitts. Von ${turn ? 'links' : 'der Unterkante'} aus liegt er bei <span class="frac"><span>${top}</span><span>${area}</span></span> a = ${num(-start)}a.`;
  },

  _wireFields() {
    const g = this.groups[this.active];
    this.panel.querySelectorAll('.inertia-field').forEach((row) => {
      const field = g.fields.find((x) => x.key === row.dataset.f), f = field.key;
      const a = this.answers[this.active][f];
      const input = row.querySelector('input');
      row.addEventListener('mouseenter', () => { this.field = f; this._draw(); });
      row.addEventListener('mouseleave', () => { this.field = this._focusedField(); this._draw(); });
      if (!input) return;
      input.value = a.text;
      input.addEventListener('focus', () => { this.field = f; this._draw(); });
      input.addEventListener('blur', () => { this.field = null; this._draw(); });
      input.addEventListener('input', () => {
        // Richtig sofort zeigen, Fehler erst nach Enter oder Verlassen
        this.setAnswer(field, input.value);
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
          input.value = num(field.value);
          this.setAnswer(field, input.value);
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
    const field = this.groups[this.active].fields.find((x) => x.key === row.dataset.f);
    const input = row.querySelector('input'), help = row.querySelector('.inertia-help');
    const ok = a.state === 'ok', bad = a.state === 'bad' && !typing;
    input.classList.toggle('ok', ok);
    input.classList.toggle('bad', bad);
    input.setAttribute('aria-invalid', bad);
    help.hidden = ok;
    help.textContent = a.hint ? 'Lösung' : 'Tipp';
    const lines = [];
    if (a.hint && !ok) lines.push(`Eingesetzt: ${field.insert}`);
    if (bad) lines.push(`<span class="bad">${a.message}</span>`);
    if (ok) {
      // Bei eingetippter Rechnung das Ergebnis dazu zeigen
      const typed = /[^\d.,\s]/.test(a.text) && num(field.value) !== a.text.replace(/\s/g, '');
      lines.push(`<span class="ok">Richtig${typed ? `, das sind ${num(field.value)} ${field.unit}` : ''}.</span>`);
    }
    row.querySelector('.inertia-msg').innerHTML = lines.join('<br>');
  },

  _updateContribution() {
    const i = this.active, g = this.groups[i], done = this.groupDone(i), u = this.units.I;
    const total = `<b>${num(g.total)} ${u}</b>`;
    document.getElementById('inertia-contrib').innerHTML = !done
      ? 'Beitrag = Eigenanteil + Steiner-Anteil'
      : `Beitrag${g.members.length > 1 ? ' pro Teil' : ''}: ${g.d ? `${num(g.I)} + ${num(g.D)} = ` : ''}${total}`;
    this.panel.querySelector(`[data-step="${i}"]`).textContent = this.groupName(g) + (done ? ' ✓' : '');
    const next = document.getElementById('inertia-continue'), target = this._nextOpen();
    next.textContent = `${target == null ? this._sumTitle() : `Weiter zu ${this.groupName(this.groups[target])}`} →`;
    next.hidden = !done;
  },

  _nextOpen() {
    const open = this.groups.findIndex((g, i) => i !== this.active && !this.groupDone(i));
    return open < 0 ? null : open;
  },

  _continue() {
    const target = this._nextOpen();
    if (target == null) { this.goToSum(); return; }
    this.goToPart(target);
    // Mit Tastatur direkt weiterrechnen; auf dem Handy keine Tastatur aufklappen
    if (window.matchMedia('(hover: hover)').matches) this.panel.querySelector('.inertia-input').focus();
  },

  // ===== Zusammenzählen =====
  _sumHtml() {
    const u = this.units.I;
    const rows = this.groups.map((g, i) => {
      const n = g.members.length;
      const value = this.groupDone(i)
        ? `${n > 1 ? n + ' · ' : ''}${/[+−]/.test(num(g.total)) ? `(${num(g.total)})` : num(g.total)} ${u}`
        : `<button class="inertia-link" data-step="${i}">noch ausrechnen</button>`;
      return `<li style="--c:${this.groupColor(i)}"><span>${this.groupName(g)}</span><span class="v">${g.sign < 0 ? '−' : '+'} ${value}</span></li>`;
    }).join('');
    return `
      <section class="inertia-card" style="--c:${window.THEME.teal}">
        <h3>${this._sumTitle()}</h3>
        <ul class="inertia-sum">${rows}</ul>
        <p class="inertia-total">${this.challenge.parts.length > 1 ? 'Zähl die Beiträge zusammen und wähle' : 'Wähle'} deine Antwort in der Tabelle auf dem Blatt.</p>
      </section>`;
  },

  // ===== Auflösung =====
  _doneHtml() {
    const o = this.options[this.picked], u = this.units.I, t = this.challenge;
    const letter = (x) => String.fromCharCode(65 + this.options.indexOf(x));
    const verdict = o.correct
      ? `<div class="inertia-verdict ok"><strong>Richtig, +3 Punkte.</strong>${this.streak > 1 ? ` ${this.streak} in Folge.` : ''}</div>`
      : `<div class="inertia-verdict bad"><strong>${letter(o)} stimmt nicht, richtig ist ${letter(this.options.find((x) => x.correct))}.</strong> ${o.why}</div>`;
    const biggest = Math.max(...this.groups.map((g) => g.members.length * g.total));
    const rows = this.groups.map((g, i) => {
      const n = g.members.length, w = (v) => (100 * n * v / biggest).toFixed(1), sign = g.sign < 0 ? '−' : '';
      const sum = g.d ? `(${num(g.I)} + ${num(g.D)})` : num(g.I);
      const calc = g.d || n > 1 ? `${sign}${n > 1 ? `${n} · ` : ''}${sum} = ` : '';
      const steps = g.fields.filter((f) => !f.auto)
        .map((f) => `<li>${f.symbol} = ${f.insert} = ${num(f.value)} ${f.unit}</li>`).join('');
      return `
        <li style="--c:${this.groupColor(i)}">
          <div class="inertia-line"><span>${t.parts.length > 1 ? this.groupName(g) : shapeName(g.part)}</span>
            <span class="v">${calc}<b>${sign}${num(n * g.total)} ${u}</b></span></div>
          ${t.parts.length > 1 ? `<div class="inertia-bar" aria-hidden="true"><i style="width:${w(g.I)}%"></i><i class="steiner" style="width:${w(g.D)}%"></i></div>` : ''}
          <ul class="inertia-steps-list">${steps}</ul>
        </li>`;
    }).join('');
    const eigen = this.groups.reduce((s, g) => s + g.sign * g.members.length * g.I, 0);
    const truth = M.totalIy(t.parts), share = Math.round(100 * (truth - eigen) / truth);
    const steiner = this.groups.some((g) => g.d);
    const lesson = !steiner ? '' : share > 0 && share < 100
      ? `${share} % kommen vom Steiner-Anteil. Material weit weg von der Achse bringt am meisten.` : '';
    return `
      ${verdict}
      <div class="inertia-actions"><button class="btn-accent" data-act="next">Neue Aufgabe →</button></div>
      <section class="inertia-card" style="--c:${window.THEME.teal}">
        <h3>Rechenweg</h3>
        ${t.note ? `<p class="inertia-note">${t.note}</p>` : ''}
        <ul class="inertia-result">${rows}</ul>
        ${steiner ? '<p class="inertia-legend"><i></i> Eigenanteil <i class="steiner"></i> Steiner-Anteil</p>' : ''}
        <p class="inertia-total">I<sub>${t.symbol}</sub> = <b>${M.fractionHtml(truth)} ${u}</b></p>
        ${lesson ? `<p class="inertia-note">${lesson}</p>` : ''}
      </section>`;
  },
});
})();
