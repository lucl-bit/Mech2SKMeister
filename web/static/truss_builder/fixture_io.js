'use strict';

// Builder: Aufgaben laden, speichern und exportieren (Fixture-Format).

Object.assign(TrussBuilder.prototype, {
  // Lädt ein Fixture (Format exam_fixtures.json, y-down in Grid-Einheiten)
  // in den Builder — Umkehrung von serializeFixture.
  loadFixture(fixture) {
    this._pushUndo();
    const U = 4 * this.SNAP; // 1 Grid-Einheit = Major-Grid (4 Snap-Zellen)
    this._importUnit = 4;

    const labels = Object.keys(fixture.nodes);
    const xs = labels.map(l => fixture.nodes[l].x);
    const ys = labels.map(l => fixture.nodes[l].y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const w = this._cssW || this.canvas.width, h = this._cssH || this.canvas.height;
    const ox = this._snap(Math.max(this.SNAP * 2, (w - (maxX - minX) * U) / 2));
    const oy = this._snap(Math.max(this.SNAP * 2, (h - (maxY - minY) * U) / 2));

    const idByLabel = {};
    this._labelByNodeId = {};
    this.nodes = labels.map((label, i) => {
      const id = i + 1;
      idByLabel[label] = id;
      this._labelByNodeId[id] = label;
      return {
        node_id: id,
        x: ox + (fixture.nodes[label].x - minX) * U,
        y: oy + (fixture.nodes[label].y - minY) * U,
      };
    });
    this.nextNodeId = labels.length + 1;

    const memberIdByBar = {};
    this.members = (fixture.bars || []).map((b, i) => {
      memberIdByBar[b.id] = i + 1;
      return { bar_id: i + 1, start_id: idByLabel[b.from], end_id: idByLabel[b.to] };
    });

    this.supports = {};
    for (const [label, type] of Object.entries(fixture.supports || {})) {
      this.supports[idByLabel[label]] = type;
    }
    this.welds = new Set((fixture.welds || []).map(l => idByLabel[l]).filter(Boolean));
    this.freeEnds = new Set((fixture.freeEnds || []).map(l => idByLabel[l]).filter(Boolean));

    this.loads = {}; this.loadsZ = {}; this.distributedLoads = {};
    this._passthrough = { loads: [] };
    let skipped = 0;
    for (const l of (fixture.loads || [])) {
      if (l.kind === 'point' && idByLabel[l.node] !== undefined) {
        const id = idByLabel[l.node];
        this.loads[id] = {
          node_id: id, fx: l.fx || 0, fy: l.fy || 0, ...(l.pull ? { pull: true } : {}),
        };
      } else if (l.kind === 'z' && idByLabel[l.node] !== undefined) {
        const id = idByLabel[l.node];
        this.loadsZ[id] = { node_id: id, fz: l.fz || 1, direction: l.direction || 'into' };
      } else if (l.kind === 'distributed' && memberIdByBar[l.bar] !== undefined) {
        const bid = memberIdByBar[l.bar];
        this.distributedLoads[bid] = { bar_id: bid, q: l.q || 1 };
      } else {
        this._passthrough.loads.push(l);
        skipped++;
      }
    }
    if (fixture.markers) this._passthrough.markers = fixture.markers;
    if (fixture.wallSide) this._passthrough.wallSide = fixture.wallSide;
    this.releases = (fixture.releases || []).map(r => ({ bar_id: memberIdByBar[r.bar], joint_id: idByLabel[r.node] }));

    this.memberForces = {}; this.beamResults = {}; this.reactions = {};
    this.manualSolution = {};
    this.activeMemberStart = null; this.activeLoadNodeId = null; this.previewLoadEnd = null;
    const hint = skipped
      ? ` ${skipped} Last(en) (z.B. Momente) sind hier nicht editierbar, bleiben beim Speichern aber erhalten.`
      : '';
    this._setStatus(`"${fixture.title || fixture.id}" geladen.${hint}`);
    this.requestRedraw();
  },

  // Speichert den aktuellen Zustand als Fixture in die Server-Datenbank
  // (Einstellungen-Tab). Passwort kommt aus der Settings-Session.
  async saveToServer() {
    if (!this.nodes.length || !this.members.length) {
      this._setStatus('Nichts zu speichern — erst ein System bauen.');
      return;
    }
    const ctx0 = this.editContext || {};
    const title = prompt('Titel der Aufgabe:', ctx0.title || '');
    if (title === null) return; // Abbrechen
    const source = prompt('Quelle (z.B. "Basisprüfung FS 2022 · Teil C"):', ctx0.source || '');
    if (source === null) return;
    const description = prompt('Beschreibung (optional):', ctx0.description || '');
    if (description === null) return;

    const fixture = this.serializeFixture({
      id: ctx0.fixtureId,
      title: title || 'Eigenes Fachwerk',
      source, description,
    });
    try {
      const resp = await fetch('/api/fixtures', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Settings-Password': sessionStorage.getItem('mech2.settingsPw') || '',
        },
        body: JSON.stringify({ fixture }),
      });
      const data = await resp.json();
      if (!data.ok) {
        this._setStatus(`Speichern fehlgeschlagen: ${data.error || resp.status}`);
        return;
      }
      window.__remoteFixtures = null; // Spiel-Cache invalidieren
      this._setStatus(`"${fixture.title}" gespeichert.`);
      if (window.App && typeof App.showSettings === 'function') App.showSettings();
    } catch (e) {
      this._setStatus('Speichern fehlgeschlagen: Server nicht erreichbar.');
    }
  },

  loadExample() {
    this._pushUndo();
    const w = this._cssW || this.canvas.width, h = this._cssH || this.canvas.height;
    const baseY = this._snap(h * 0.62);
    const left = this._snap(w * 0.27), mid = this._snap(w * 0.5), right = this._snap(w * 0.73);
    const topY = this._snap(h * 0.35);
    this.nodes = [
      { node_id: 1, x: left, y: baseY },
      { node_id: 2, x: mid,  y: topY  },
      { node_id: 3, x: right, y: baseY },
    ];
    this.members = [
      { bar_id: 1, start_id: 1, end_id: 2 },
      { bar_id: 2, start_id: 2, end_id: 3 },
      { bar_id: 3, start_id: 1, end_id: 3 },
    ];
    this.supports = { 1: 'pin', 3: 'roller' };
    this.freeEnds = new Set(); this.welds = new Set(); this.releases = [];
    this._labelByNodeId = null; this._importUnit = null; this._passthrough = null;
    this.loads = { 2: { node_id: 2, fx: 0, fy: 10 } };
    this.nextNodeId = 4;
    this.memberForces = {}; this.beamResults = {}; this.reactions = {};
    this._setStatus('Beispiel geladen. Klicke Berechnen für Stabkräfte.');
    this.requestRedraw();
  },

  // ===== EXPORT TO COLLECTION =====

  _fixtureSignStr(v) {
    return Math.abs(v) < 0.001 ? '0' : v > 0 ? '1' : '-1';
  },

  _triggerDownload(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  },

  // Serialisiert den aktuellen Builder-Zustand ins Fixture-Format von
  // exam_fixtures.json (y-down, Grid-Einheiten). meta kann id/title/source/
  // description vorgeben (beim Bearbeiten eines bestehenden Fixtures).
  serializeFixture(meta = {}) {
    const hasTruss  = Object.keys(this.memberForces).length > 0;
    const hasBeam   = Object.keys(this.beamResults).length > 0;
    const hasManual = Object.keys(this.manualSolution).length > 0;

    const SNAP = this.SNAP;
    const unit = this._importUnit || 1;
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

    // Knoten sortiert nach node_id → Labels A, B, C, ... — beim Bearbeiten
    // eines geladenen Fixtures bleiben die Original-Labels stabil.
    const sortedNodes = [...this.nodes].sort((a, b) => a.node_id - b.node_id);
    const nodeLabels = {};
    sortedNodes.forEach((n, i) => {
      nodeLabels[n.node_id] = (this._labelByNodeId && this._labelByNodeId[n.node_id]) || letters[i] || `N${i}`;
    });

    // Koordinaten in Grid-Einheiten. Fixture-Konvention ist y-down wie der
    // Canvas — KEIN Flip (sonst wären fy-Lasten und Geometrie inkonsistent).
    const rawCoords = {};
    sortedNodes.forEach(n => {
      rawCoords[n.node_id] = { x: n.x / (SNAP * unit), y: n.y / (SNAP * unit) };
    });
    const minX = Math.min(...Object.values(rawCoords).map(c => c.x));
    const minY = Math.min(...Object.values(rawCoords).map(c => c.y));

    const nodes = {};
    sortedNodes.forEach(n => {
      const label = nodeLabels[n.node_id];
      nodes[label] = {
        x: Math.round((rawCoords[n.node_id].x - minX) * 100) / 100,
        y: Math.round((rawCoords[n.node_id].y - minY) * 100) / 100,
      };
    });

    // Bars — Stäbe mit Streckenlast bekommen das distributed-Flag
    const barIdByMember = {};
    const bars = this.members.map(m => {
      const id = nodeLabels[m.start_id] + nodeLabels[m.end_id];
      barIdByMember[m.bar_id] = id;
      return {
        id,
        from: nodeLabels[m.start_id],
        to: nodeLabels[m.end_id],
        ...(this.distributedLoads[m.bar_id] ? { distributed: true } : {}),
      };
    });

    // Supports
    const supports = {};
    for (const [nid, type] of Object.entries(this.supports)) {
      supports[nodeLabels[Number(nid)]] = type;
    }

    // Welds + freeEnds
    const welds = [...this.welds].map(nid => nodeLabels[nid]).filter(Boolean);
    const freeEnds = [...this.freeEnds].map(nid => nodeLabels[nid]).filter(Boolean);

    // Loads
    const loads = Object.values(this.loads).map(l => ({
      kind: 'point',
      node: nodeLabels[l.node_id],
      fx: Math.round(l.fx * 1000) / 1000,
      fy: Math.round(l.fy * 1000) / 1000,
      label: 'F',
      ...(l.pull ? { pull: true } : {}),
    }));
    for (const lz of Object.values(this.loadsZ)) {
      loads.push({
        kind: 'z',
        node: nodeLabels[lz.node_id],
        fz: lz.fz,
        direction: lz.direction,
        label: 'P',
      });
    }
    const parabolicM = [];
    for (const dl of Object.values(this.distributedLoads)) {
      const barId = barIdByMember[dl.bar_id];
      if (!barId) continue;
      loads.push({ kind: 'distributed', bar: barId, q: dl.q, label: 'q' });
      parabolicM.push(barId);
    }
    // Vom Builder nicht editierbare Lasten (z.B. Momentlasten) unverändert
    // aus dem geladenen Fixture übernehmen.
    for (const l of (this._passthrough?.loads || [])) loads.push(l);

    // Solutions
    const ss = this._fixtureSignStr.bind(this);
    const N_sol = {}, Q_sol = {}, M_sol = {};

    for (const bar of bars) {
      const m = this.members.find(mb =>
        nodeLabels[mb.start_id] + nodeLabels[mb.end_id] === bar.id);

      const ms = this.manualSolution[m.bar_id];
      if (ms) {
        // Manual solution takes priority
        const sgn = v => v > 0 ? '1' : v < 0 ? '-1' : '0';
        N_sol[bar.id] = `${sgn(ms.N.start)},${sgn(ms.N.end)}`;
        Q_sol[bar.id] = `${sgn(ms.Q.start)},${sgn(ms.Q.end)}`;
        M_sol[bar.id] = `${sgn(ms.M.start)},${sgn(ms.M.end)}`;
      } else if (hasTruss) {
        const f = this.memberForces[m.bar_id] ?? 0;
        const s = ss(f);
        N_sol[bar.id] = `${s},${s}`; Q_sol[bar.id] = '0,0'; M_sol[bar.id] = '0,0';
      } else {
        const br = this.beamResults[m.bar_id];
        if (!br) { N_sol[bar.id] = '0,0'; Q_sol[bar.id] = '0,0'; M_sol[bar.id] = '0,0'; continue; }
        if ('N_start' in br) {
          N_sol[bar.id] = `${ss(br.N_start)},${ss(br.N_end)}`;
          Q_sol[bar.id] = `${ss(br.Q_start)},${ss(br.Q_end)}`;
          M_sol[bar.id] = `${ss(br.M_start)},${ss(br.M_end)}`;
        } else {
          const nS = ss(br.normal); N_sol[bar.id] = `${nS},${nS}`;
          const qS = ss(br.shear);  Q_sol[bar.id] = `${qS},${qS}`;
          const fromIsFixed = m.start_id === br.fixed_id;
          const mFixed = ss(br.moment);
          M_sol[bar.id] = fromIsFixed ? `${mFixed},0` : `0,${mFixed}`;
        }
      }
    }

    // BBox
    const xs = Object.values(nodes).map(n => n.x);
    const ys = Object.values(nodes).map(n => n.y);
    const bbox = {
      w: Math.max(...xs) + 2,
      h: Math.max(...ys) + 2,
    };

    return {
      id: meta.id || `custom_${Date.now()}`,
      title: meta.title || 'Eigenes Fachwerk',
      ...(meta.description ? { description: meta.description } : {}),
      ...(meta.source ? { source: meta.source } : {}),
      bbox,
      nodes,
      bars,
      supports,
      ...(welds.length > 0 ? { welds } : {}),
      ...(freeEnds.length > 0 ? { freeEnds } : {}),
      loads,
      ...(parabolicM.length > 0 ? { parabolicBars: { M: parabolicM } } : {}),
      ...(this._passthrough?.markers ? { markers: this._passthrough.markers } : {}),
      ...(this._passthrough?.wallSide ? { wallSide: this._passthrough.wallSide } : {}),
      ...(this.releases.length ? {
        releases: this.releases.map(r => ({ bar: barIdByMember[r.bar_id], node: nodeLabels[r.joint_id] })),
      } : {}),
      // Lösungen nur mitgeben, wenn tatsächlich gerechnet/gezeichnet wurde —
      // das Spiel rechnet sonst serverseitig selbst.
      ...(hasTruss || hasBeam || hasManual ? { solutions: { N: N_sol, Q: Q_sol, M: M_sol } } : {}),
    };
  },

  exportToCollection() {
    const hasResults = Object.keys(this.memberForces).length > 0
      || Object.keys(this.beamResults).length > 0
      || Object.keys(this.manualSolution).length > 0;
    if (!hasResults) {
      alert('Bitte erst "Berechnen" klicken oder Beanspruchung manuell einzeichnen!');
      return;
    }
    const title = prompt('Titel der Aufgabe (z.B. "Dachfachwerk HS 2022"):');
    if (title === null) return; // Abbrechen
    const source = prompt('Quelle (z.B. "Prüfung HS 2022, Aufgabe 3"):') ?? '';

    const fixture = this.serializeFixture({ title, source });

    const col = JSON.parse(localStorage.getItem('examCollection') || '[]');
    col.push(fixture);
    localStorage.setItem('examCollection', JSON.stringify(col));

    this._triggerDownload(fixture, `fixture_${fixture.id}.json`);
    this._setStatus(`"${fixture.title}" zur Sammlung hinzugefügt (${col.length} total).`);
  },

  downloadCollection() {
    const col = JSON.parse(localStorage.getItem('examCollection') || '[]');
    if (!col.length) { alert('Sammlung ist leer – erst "Zur Sammlung hinzufügen" klicken.'); return; }
    this._triggerDownload(col, 'exam_collection.json');
    this._setStatus(`${col.length} Fixture(s) heruntergeladen.`);
  },
});
