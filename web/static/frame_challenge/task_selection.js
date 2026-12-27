'use strict';

// Fachwerk Profi: Aufgaben laden und auswählen, zuerst noch nicht Gesehenes.

Object.assign(FrameChallenge.prototype, {
  // ===== Aufgabenauswahl ohne schnelle Wiederholungen =====
  //
  // Merkt sich über Sitzungen hinweg, wann welches System zuletzt dran war.
  // Ungesehene Systeme kommen zuerst; danach die am längsten nicht gezeigten.
  _loadSeen() {
    if (!this._seen) {
      try { this._seen = JSON.parse(localStorage.getItem('mech2.fachwerkSeen')) || {}; }
      catch (e) { this._seen = {}; }
      this._seenCounter = Math.max(0, ...Object.values(this._seen).map(v => Number(v) || 0));
    }
    return this._seen;
  },

  _markSeen(fixture, kind) {
    const seen = this._loadSeen();
    this._seenCounter++;
    seen[fixture.id] = this._seenCounter;
    seen[`${fixture.id}|${kind}`] = this._seenCounter;
    this._recentFamilies = [this._familyOf(fixture), ...(this._recentFamilies || [])].slice(0, 3);
    try { localStorage.setItem('mech2.fachwerkSeen', JSON.stringify(seen)); }
    catch (e) { /* privater Modus: dann nur für diese Sitzung */ }
  },

  // System I/II/III und LF0/LF1 einer Aufgabe sehen ähnlich aus und sollen
  // nicht direkt aufeinander folgen.
  _familyOf(fixture) { return fixture.id.replace(/-(system-i+|lf\d)$/, ''); },

  _pickExamFixture(fixes, excluded) {
    const seen = this._loadSeen();
    let pool = fixes.filter(f => !excluded.has(f.id));
    if (!pool.length) pool = fixes;
    const recent = new Set(this._recentFamilies || []);
    const fresh = pool.filter(f => !recent.has(this._familyOf(f)));
    if (fresh.length) pool = fresh;
    const unseen = pool.filter(f => !seen[f.id]);
    if (!unseen.length) {
      pool = [...pool].sort((x, y) => seen[x.id] - seen[y.id]).slice(0, Math.ceil(pool.length / 2));
    } else {
      pool = unseen;
    }
    return pool[Math.floor(Math.random() * pool.length)];
  },

  async _fetchGeneratedTruss() {
    const seen = this._loadSeen();
    let best = null;
    // Mehrere Versuche: das am längsten nicht gezeigte Fachwerk gewinnt.
    for (let i = 0; i < 8; i++) {
      const resp = await fetch('/api/generate-truss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seed: Math.floor(Math.random() * 1e6) }),
      });
      const data = await resp.json();
      if (!data.ok) continue;
      if (!best || (seen[data.fixture.id] || 0) < (seen[best.id] || 0)) best = data.fixture;
      if (!seen[best.id]) break;
    }
    return best;
  },

  // Beanspruchungen, die in mindestens einem Stab auftreten. Ein Verlauf, der
  // überall null ist, wäre ohne Zeichnen schon richtig.
  _nonZeroKinds() {
    const sol = this._solutionsOf();
    if (!sol) return ['N', 'Q', 'M'];
    return ['N', 'Q', 'M'].filter(k =>
      Object.values(sol[k] || {}).some(v => v !== '0,0') ||
      Object.values(sol[`${k}_mid`] || {}).some(v => v !== '0'));
  },

  // Prüfungsaufgaben aus der Datenbank (exam_fixtures.json, im statischen
  // Betrieb web/data/fixtures.json). Leere Liste = nicht ladbar. Cache in
  // window.__remoteFixtures — der Einstellungen-Tab setzt ihn nach
  // Speichern/Löschen auf null.
  async _getFixtures() {
    if (!window.__remoteFixtures) {
      try {
        const data = await (await fetch('/api/fixtures')).json();
        if (data.ok && Array.isArray(data.fixtures) && data.fixtures.length) {
          window.__remoteFixtures = data.fixtures;
        }
      } catch (e) {
        console.warn('Prüfungsaufgaben nicht ladbar:', e);
      }
    }
    return window.__remoteFixtures || [];
  },

  // Stäbe kanonisch orientieren (lokal-x mit +globaler x-Komponente, vertikal
  // nach unten) — sonst hängen Q-Vorzeichen von der Zeichenreihenfolge der
  // Fixture ab (Kurs-Konvention: lokale Achsen = globale Achsen).
  _canonicalizeFixture(fix) {
    const flipped = new Set();
    const bars = fix.bars.map(b => {
      const n1 = fix.nodes[b.from], n2 = fix.nodes[b.to];
      if (DrawUtils.isCanonicalDir(n2.x - n1.x, n2.y - n1.y)) return b;
      flipped.add(b.id);
      return { ...b, from: b.to, to: b.from };
    });
    if (!flipped.size) return fix;
    // Handgeschriebene Fallback-Lösungen mitspiegeln: "s,e" → "e,s";
    // Q flippt zusätzlich das Vorzeichen (lokale y-Achse dreht mit).
    const solutions = {};
    for (const [kind, perBar] of Object.entries(fix.solutions || {})) {
      solutions[kind] = {};
      for (const [barId, str] of Object.entries(perBar)) {
        if (!flipped.has(barId) || typeof str !== 'string' || !str.includes(',')) {
          solutions[kind][barId] = str;
          continue;
        }
        const [s, e] = str.split(',').map(Number);
        solutions[kind][barId] = kind === 'Q' ? `${-e || 0},${-s || 0}` : `${e},${s}`;
      }
    }
    return { ...fix, bars, solutions: fix.solutions ? solutions : fix.solutions };
  },
});
