/* 3D-Ansicht: Kartenliste, Bedienung und Kontrolltabelle.
 * Mechanik: solver_space.js, Karten: cards_3d.js, Zeichnung: scene_3d.js. */
(function () {
  'use strict';

  const EULER_MAX = 4.3;
  const LABELS = {
    plane: { N: 'N', Qy: 'Q', Mz: 'M' },
    space: { N: 'N', Qy: 'Q<sub>y</sub>', Qz: 'Q<sub>z</sub>', T: 'T', My: 'M<sub>y</sub>', Mz: 'M<sub>z</sub>' },
  };
  const CYCLE = 5.2; // s: belasten, halten, entlasten, Pause
  const $ = (id) => document.getElementById(id);
  const smooth = (t) => t * t * (3 - 2 * t);
  const fmt = (v, digits = 3) => {
    const r = Math.abs(v) < 0.5 * 10 ** -digits ? 0 : v;
    return r.toFixed(digits).replace('-', '−');
  };

  /* "F_krit" → F mit tiefgestelltem krit, als DOM-Knoten */
  function withSubscripts(text) {
    return String(text).split(/_([A-Za-z]+)/).map((part, i) => (
      i % 2 ? Object.assign(document.createElement('sub'), { textContent: part }) : part));
  }

  /* Lastfaktor 0…1 zum Zeitpunkt t (Sekunden) der Animation */
  function loadAt(t) {
    const s = t % CYCLE;
    if (s < 2) return smooth(s / 2);
    if (s < 3.2) return 1;
    if (s < 4.6) return 1 - smooth((s - 3.2) / 1.4);
    return 0;
  }

  class Lab3D {
    /* own: optionale Karte aus dem Builder, steht zuoberst in der Liste */
    constructor(host, own) {
      this.host = host; this.own = own || null;
      this.cards = [...(own ? [own] : []), ...window.Cards3D.CARDS];
      this.time = 0; this.last = null; this.frame = null; this.playing = false; this.closed = false;
      this._tick = this._tick.bind(this);
      this.abort = new AbortController();
      this._wire();
    }

    async start(cardId) {
      this._message('3D wird geladen …');
      const fixtures = fetch('/api/fixtures').then((r) => r.json()).then((d) => d.fixtures || []).catch(() => []);
      this._renderList();
      let module;
      try {
        module = await import(new URL('static/scene_3d.js', document.baseURI).href);
        if (this.closed) return;
        this.scene = new module.Scene3D(this.host);
      } catch (err) {
        console.error(err);
        if (!this.closed) this._message('Die 3D-Ansicht braucht WebGL. In diesem Browser lässt sie sich nicht starten.');
        return;
      }
      this.colors = module.QUANTITY_COLOR;
      this.exam = [];
      for (const fix of await fixtures) {
        try { this.exam.push(window.Cards3D.cardFromFixture(fix)); } catch (err) { console.warn(fix.id, err); }
      }
      if (this.closed) return;
      this.cards.push(...this.exam);
      this._renderList();
      this._message('');
      this.observer = new ResizeObserver(() => { this.scene.resize(); this._draw(); });
      this.observer.observe(this.host);
      this.scene.resize();
      this.playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.time = this.playing ? 0 : 2.5;
      this.open(cardId);
      this.frame = requestAnimationFrame(this._tick);
    }

    destroy() {
      this.closed = true;
      this.abort.abort();
      cancelAnimationFrame(this.frame);
      if (this.observer) this.observer.disconnect();
      if (this.scene) this.scene.destroy();
    }

    _message(text) { const el = $('lab3d-message'); el.textContent = text; el.hidden = !text; }

    _wire() {
      const on = (id, type, fn) => $(id).addEventListener(type, fn, { signal: this.abort.signal });
      on('lab3d-list', 'click', (e) => { const b = e.target.closest('button[data-card]'); if (b) this.open(b.dataset.card); });
      on('lab3d-play', 'click', () => this._play(!this.playing));
      on('lab3d-load', 'input', (e) => { this._play(false); this.load = Number(e.target.value) / 100; this._apply(); });
      on('lab3d-scale', 'input', (e) => { this.scale = Number(e.target.value) / 100; this._apply(); });
      on('lab3d-show', 'click', (e) => { const b = e.target.closest('button'); if (b) { this.show = b.dataset.v || null; this.ribbon = true; if (!this.show && this.color === 'force') this.color = 'sigma'; this._controls(); this._apply(); } });
      on('lab3d-color', 'click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled) { this.color = b.dataset.v; this._controls(); this._apply(); } });
      on('lab3d-cut-on', 'change', (e) => { this.cutOn = e.target.checked; this._controls(); this._apply(); });
      on('lab3d-cut', 'input', (e) => { this.cut = Number(e.target.value); this._apply(); });
      on('lab3d-views', 'click', (e) => { const b = e.target.closest('button'); if (b && this.scene) this.scene.resetView(b.dataset.v); });
    }

    _renderList() {
      const list = $('lab3d-list'); list.textContent = '';
      const group = (title, cards) => {
        if (!cards.length) return;
        const h = document.createElement('h3'); h.textContent = title; list.append(h);
        for (const c of cards) {
          const b = document.createElement('button'); b.type = 'button'; b.dataset.card = c.id;
          b.append(Object.assign(document.createElement('strong'), { textContent: c.title }));
          if (c.source) b.append(Object.assign(document.createElement('small'), { textContent: c.source }));
          list.append(b);
        }
      };
      group('Aus dem Builder', this.own ? [this.own] : []);
      group('Testkarten', window.Cards3D.CARDS);
      group('Prüfungsaufgaben', this.exam || []);
    }

    open(id) {
      if (!this.scene) return;
      const card = this.cards.find((c) => c.id === id) || this.cards[0];
      let result;
      try { result = window.Cards3D.solveCard(card); } catch (err) {
        console.error(card.id, err);
        this._message(`«${card.title}» lässt sich nicht berechnen: ${err.message}`);
        return;
      }
      this._message('');
      this.card = card; this.sol = result.sol;
      // Reine Fachwerke: N je Stab einfärben statt leerer M-Verläufe
      const forces = card.euler ? [] : this.sol.bars.flatMap((b) => [0, 0.5, 1].map((t) => window.SKSpace.forcesAt(b, t * b.len)));
      const most = (keys) => Math.max(0, ...forces.flatMap((f) => keys.map((k) => Math.abs(f[k]))));
      const truss = !card.show && !card.euler && most(['Mz', 'My', 'T']) < 1e-6 * most(['N']);
      this.show = card.euler ? null : (card.show || (truss ? 'N' : most(['My']) > most(['Mz']) ? 'My' : 'Mz'));
      this.ribbon = card.ribbon !== false && !truss;
      this.color = card.color || (truss ? 'force' : 'sigma');
      this.cutOn = card.cut !== undefined; this.cut = card.cut || 0.5; this.scale = 1;
      if (this.playing) this.time = 0;
      this.load = loadAt(this.time);

      $('lab3d-title').textContent = card.title;
      $('lab3d-look').textContent = card.look;
      $('lab3d-source').textContent = card.source || '';
      $('lab3d-note').textContent = card.note
        || 'Gerechnet mit F = q = 1, l = 1 und EI = 1. Die Verformung ist zur Anschauung stark überhöht.';
      $('lab3d-cut').max = card.euler ? 1 : this.sol.bars.length;
      $('lab3d-cut').value = this.cut;
      $('lab3d-scale').value = 100;
      this._checks(result.checks);
      this._controls();
      document.querySelectorAll('#lab3d-list button').forEach((b) => {
        const active = b.dataset.card === card.id;
        b.setAttribute('aria-current', active ? 'true' : 'false');
        if (active) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
      try { history.replaceState(null, '', card.own ? '#' : `#3d-${card.id}`); } catch (err) { /* eingebettete Seite */ }
      this.scene.setCard(card, this.sol);
      this._apply();
      this._draw();
    }

    _checks(checks) {
      const body = $('lab3d-checks'); body.textContent = '';
      for (const c of checks) {
        const tr = document.createElement('tr');
        const name = document.createElement('td');
        name.append(...withSubscripts(c.label));
        if (c.formula !== '0') {
          const small = document.createElement('small'); small.append(...withSubscripts(c.formula)); name.append(small);
        }
        tr.append(name);
        for (const v of [c.got, c.want]) tr.append(Object.assign(document.createElement('td'), { textContent: fmt(v) }));
        const mark = document.createElement('td');
        mark.className = c.ok ? 'ok' : 'bad'; mark.textContent = c.ok ? '✓' : '✗';
        mark.setAttribute('aria-label', c.ok ? 'stimmt' : 'stimmt nicht');
        tr.append(mark); body.append(tr);
      }
      const good = checks.filter((c) => c.ok).length; const sum = $('lab3d-verdict');
      sum.textContent = `${good} von ${checks.length} Kontrollen stimmen`;
      sum.className = good === checks.length ? 'ok' : 'bad';
    }

    _controls() {
      const { card } = this; const names = card.model && card.model.spatial ? LABELS.space : LABELS.plane;
      const segment = (host, items, active) => {
        host.innerHTML = items.map(([v, text]) => `<button type="button" data-v="${v}" aria-pressed="${v === active}"${this.colors[v] ? ` style="--c:${this.colors[v]}"` : ''}>${text}</button>`).join('');
      };
      segment($('lab3d-show'), [['', 'Aus'], ...Object.entries(names)], this.show || '');
      const colors = [['sigma', 'Spannung σ']];
      if (card.section && card.section.round && card.model.spatial) colors.push(['tau', 'Schub τ']);
      if (this.show) colors.push(['force', `Verlauf ${names[this.show]}`]);
      segment($('lab3d-color'), colors, this.color);
      for (const id of ['lab3d-row-show', 'lab3d-row-color', 'lab3d-row-cut']) $(id).hidden = Boolean(card.euler);
      $('lab3d-cut-on').checked = this.cutOn;
      $('lab3d-cut').disabled = !this.cutOn;
      $('lab3d-legend').innerHTML = this.color === 'tau'
        ? '<i style="background:var(--purple)"></i>Schubspannung'
        : this.color === 'force'
          ? '<i style="background:var(--green)"></i>positiv <i style="background:var(--orange)"></i>negativ'
          : '<i style="background:var(--green)"></i>Zug <i style="background:var(--orange)"></i>Druck';
    }

    _play(on) {
      if (on && !this.playing) this.time = this.load >= 0.99 ? 3.2 : 0;
      this.playing = on; this.last = null;
      $('lab3d-play').textContent = on ? 'Pause' : 'Abspielen';
    }

    _apply() {
      if (!this.scene || !this.card) return;
      const { euler } = this.card;
      this.scene.set({
        load: this.load * (euler ? EULER_MAX : 1), scale: this.scale, show: this.show, ribbon: this.ribbon, color: this.color,
        cut: this.cutOn ? this.cut : null,
      });
      $('lab3d-play').textContent = this.playing ? 'Pause' : 'Abspielen';
      $('lab3d-load').value = Math.round(this.load * 100);
      $('lab3d-load-text').textContent = euler
        ? `${fmt(this.load * EULER_MAX, 2)} × Fall 2` : `${Math.round(this.load * 100)} %`;
      $('lab3d-scale-text').textContent = `${Math.round(this.scale * 100)} %`;
      this._readout();
    }

    _readout() {
      const el = $('lab3d-readout');
      if (!this.cutOn || this.card.euler) { el.textContent = ''; return; }
      const { bar, station } = this.scene.cutPosition(this.cut); const s = bar.stations[station];
      const names = this.card.model.spatial ? LABELS.space : LABELS.plane;
      el.innerHTML = Object.entries(names).map(([k, n]) => `<span style="color:${this.colors[k]}">${n} = ${fmt(s.f[k] * this.load, 2)}</span>`).join('');
      el.prepend(Object.assign(document.createElement('b'), { textContent: `Stab ${bar.id}, x = ${fmt(s.x, 2)}` }));
    }

    _draw() { if (this.scene) this.scene.render(); }

    _tick(now) {
      if (this.closed) return;
      if (this.playing) {
        if (this.last !== null) this.time += Math.min(0.1, (now - this.last) / 1000);
        this.last = now;
        const load = loadAt(this.time);
        if (load !== this.load) { this.load = load; this._apply(); }
      }
      this._draw();
      this.frame = requestAnimationFrame(this._tick);
    }
  }

  Lab3D.withSubscripts = withSubscripts;
  window.Lab3D = Lab3D;
})();
