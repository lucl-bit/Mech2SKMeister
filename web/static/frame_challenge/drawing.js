'use strict';

// Fachwerk Profi: System, Lasten, Antworten und Lösung zeichnen.

Object.assign(FrameChallenge.prototype, {
  // ===== Drawing =====

  draw() {
    if (!this.fixture) return;
    this._layout();
    const w = this._cssW, h = this._cssH;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    this._drawGrid(w, h);
    this._drawHeader(w);
    this._drawCoordSystem(44, h - 110);
    this._drawSupports();
    this._drawBars();
    this._drawJoints();
    this._drawMarkers();
    this._drawAnswers();
    if (this.showSolution) this._drawSolutionGhost();
    this._drawHandles();
    // Lasten zuletzt: Kraftpfeile dürfen nie hinter Stäben oder Verläufen verschwinden.
    this._drawLoads();
    if (!(this.cutMode && this.cut)) {
      if (this.showReactions) this._drawReactionForces();
      if (this.tutorHighlight) this._drawTutorHighlight();
    }
    if (this.cutMode) this._drawCutOverlay();
  },

  _drawGrid(w, h) {
    const ctx = this.ctx, minor = 24, major = 96;
    ctx.lineWidth = 1;
    for (let x = 0; x <= w + minor; x += minor) {
      ctx.strokeStyle = (x % major === 0) ? FC.gridMajor : FC.gridMinor;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y <= h + minor; y += minor) {
      ctx.strokeStyle = (y % major === 0) ? FC.gridMajor : FC.gridMinor;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  },

  _drawHeader(w) {
    const ctx = this.ctx;
    const color = this._diagramColor();
    ctx.fillStyle = color; ctx.font = 'bold 40px Helvetica'; ctx.textAlign = 'left';
    ctx.fillText(this.kind, 42, 50);
    ctx.fillStyle = FC.text; ctx.font = 'bold 16px Helvetica';
    ctx.fillText(`-Verlauf zeichnen — ${this.fixture.title}`, 92, 45);
    ctx.fillStyle = FC.muted; ctx.font = '12px Helvetica';
    const desc = this.fixture.source
      ? `${this.fixture.description}  [${this.fixture.source}]`
      : this.fixture.description;
    ctx.fillText(desc, 92, 64);
    ctx.fillStyle = FC.muted; ctx.font = 'bold 11px Helvetica'; ctx.textAlign = 'right';
    ctx.fillText('Ziehe die Endpunkte der Verläufe ◯ senkrecht zur Stabachse.', w - 42, 50);
    ctx.textAlign = 'left';
  },

  _drawCoordSystem(x, y) {
    const ctx = this.ctx;
    ctx.strokeStyle = FC.text; ctx.fillStyle = FC.text; ctx.lineWidth = 3;
    this._arrow(x, y, x + 60, y);
    this._arrow(x, y, x, y + 60);
    ctx.font = 'bold 13px Helvetica';
    ctx.fillText('x', x + 68, y + 5);
    ctx.fillText('y', x - 5, y + 75);
  },

  _drawBars() {
    const ctx = this.ctx;
    for (const bar of this.fixture.bars) {
      const s = this.pixelNodes[bar.from], e = this.pixelNodes[bar.to];
      ctx.strokeStyle = FC.beam; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
      const mx = (s[0] + e[0]) / 2, my = (s[1] + e[1]) / 2;
      ctx.fillStyle = FC.paper; ctx.strokeStyle = FC.muted; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(mx, my, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = FC.muted; ctx.font = 'bold 11px Helvetica'; ctx.textAlign = 'center';
      ctx.fillText(bar.id, mx, my + 4); ctx.textAlign = 'left';
    }
  },

  // Nachbarknoten-Pixelpositionen für Orientierungslogik (DrawUtils).
  _neighborsOf(id, nodes = this.pixelNodes) {
    const out = [];
    for (const bar of this.fixture.bars || []) {
      let other = null;
      if (bar.from === id) other = bar.to;
      else if (bar.to === id) other = bar.from;
      if (other && nodes[other]) out.push(nodes[other]);
    }
    return out;
  },

  // Richtung vom Knoten zum Lagersymbol. Bei seitlichen Lagern steht die Wand
  // gegenüber der Struktur; läuft diese senkrecht weg, links, ausser die
  // Aufgabe gibt mit wallSide die Seite der Vorlage vor.
  _supportDir(id, nodes = this.pixelNodes) {
    const type = (this.fixture.supports || {})[id];
    if (!type) return null;
    const [x, y] = nodes[id];
    const nb = this._neighborsOf(id, nodes);
    if (type === 'fixed') {
      const angle = DrawUtils.fixedAngle(x, y, nb);
      return [-Math.cos(angle), -Math.sin(angle)];
    }
    if (type === 'pin_wall' || type === 'roller_x') {
      const side = (this.fixture.wallSide || {})[id];
      if (side) return [side === 'right' ? 1 : -1, 0];
      const away = DrawUtils.awayVec(x, y, nb) || [-1, 0];
      return [away[0] > 0.1 ? 1 : -1, 0];
    }
    return [0, DrawUtils.supportSide(x, y, nb)];
  },

  // Beschriftung in die freieste von acht Richtungen setzen: weg von Stäben,
  // Lagersymbol und Kraftpfeil.
  _nodeLabelOffset(id, nodes, dist) {
    const [x, y] = nodes[id];
    const blocked = this._neighborsOf(id, nodes).map(([ox, oy]) => {
      const len = Math.hypot(ox - x, oy - y) || 1;
      return [(ox - x) / len, (oy - y) / len];
    });
    const sup = this._supportDir(id, nodes);
    if (sup) blocked.push(sup);
    for (const ld of (this.fixture.loads || [])) {
      if (ld.kind === 'point' && ld.node === id) {
        const len = Math.hypot(ld.fx || 0, ld.fy || 0) || 1;
        const sign = ld.pull ? 1 : -1;
        blocked.push([sign * (ld.fx || 0) / len, sign * (ld.fy || 0) / len]);
      } else if (ld.kind === 'moment' && ld.node === id) {
        blocked.push([0, -1]);
      } else if (ld.kind === 'distributed') {
        const bar = this.fixture.bars.find(b => b.id === ld.bar);
        if (!bar || (bar.from !== id && bar.to !== id)) continue;
        const s = nodes[bar.from], e = nodes[bar.to];
        const len = Math.hypot(e[0] - s[0], e[1] - s[1]) || 1;
        blocked.push([(e[1] - s[1]) / len, -(e[0] - s[0]) / len]);
      }
    }
    let best = null;
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 4;
      const d = [Math.cos(a), Math.sin(a)];
      const closest = Math.max(-1, ...blocked.map(b => b[0] * d[0] + b[1] * d[1]));
      if (!best || closest < best.closest - 1e-6) best = { d, closest };
    }
    return [best.d[0] * dist, best.d[1] * dist + 4];
  },

  _drawJoints(nodes = this.pixelNodes) {
    const ctx = this.ctx;
    const welds = new Set(this.fixture.welds || []);
    const supported = new Set(Object.keys(this.fixture.supports || {}));
    for (const [id, [px, py]] of Object.entries(nodes)) {
      if (supported.has(id)) {
        // Gelenklager: Gelenkkreis am Knoten; läuft der Balken biegesteif
        // durch, sitzt das Gelenk darunter zwischen Balken und Lager.
        if (this.fixture.supports[id] !== 'fixed') {
          const dir = this._supportDir(id, nodes);
          const off = welds.has(id) ? 7 : 0;
          ctx.fillStyle = FC.paper; ctx.strokeStyle = FC.beam; ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(px + dir[0] * off, py + dir[1] * off, 5, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke();
        }
      } else {
        if (welds.has(id)) {
          ctx.fillStyle = FC.beam; ctx.strokeStyle = FC.beam; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.rect(px - 6, py - 6, 12, 12); ctx.fill(); ctx.stroke();
        } else {
          ctx.fillStyle = FC.paper; ctx.strokeStyle = FC.beam; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }
      // Gelenkig angeschlossene Stabenden am durchgehenden Balken: Gelenkkreis
      // auf dem Stab, knapp neben dem Knoten.
      for (const rel of (this.fixture.releases || [])) {
        if (rel.node !== id) continue;
        const bar = this.fixture.bars.find(b => b.id === rel.bar);
        if (!bar) continue;
        const other = nodes[bar.from === id ? bar.to : bar.from];
        const rl = Math.hypot(other[0] - px, other[1] - py) || 1;
        ctx.fillStyle = FC.paper; ctx.strokeStyle = FC.beam; ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(px + (other[0] - px) / rl * 9, py + (other[1] - py) / rl * 9, 6, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      // Label auf der stabfreien Seite, damit kein Stab es überdeckt
      const [ox, oy] = this._nodeLabelOffset(id, nodes, 20);
      ctx.fillStyle = FC.text; ctx.font = 'bold 12px Helvetica'; ctx.textAlign = 'center';
      ctx.fillText(id, px + ox, py + oy); ctx.textAlign = 'left';
    }
  },

  // Lagersymbole physikalisch korrekt (Logik in DrawUtils):
  // pin/roller nur Boden/Decke, Einspannung rechtwinklig zum Stab.
  _drawSupports(nodes = this.pixelNodes) {
    const ctx = this.ctx;
    for (const [id, type] of Object.entries(this.fixture.supports || {})) {
      const [x, y] = nodes[id];
      const nb = this._neighborsOf(id, nodes);
      if (type === 'fixed') {
        DrawUtils.drawFixed(ctx, x, y, DrawUtils.fixedAngle(x, y, nb),
          { stroke: FC.beam, lineWidth: 4, scale: 0.95 });
      } else {
        const opts = { stroke: FC.beam, fill: '#F0F4FA', scale: 0.9 };
        if (type === 'pin_wall' || type === 'roller_x') {
          // Horizontal reaction: rollers bear against a vertical wall.
          opts.angle = this._supportDir(id, nodes)[0] < 0 ? Math.PI / 2 : -Math.PI / 2;
          if (type === 'pin_wall') DrawUtils.drawPin(ctx, x, y, 1, opts);
          else DrawUtils.drawRoller(ctx, x, y, 1, opts);
        } else {
          const side = DrawUtils.supportSide(x, y, nb);
          if (type === 'roller' || type === 'roller_y') DrawUtils.drawRoller(ctx, x, y, side, opts);
          else DrawUtils.drawPin(ctx, x, y, side, opts);
        }
      }
    }
  },

  // Named reference points that lie inside a continuous member (for example
  // point E at midspan in BP 2021W).  They are labels, not artificial joints.
  _drawMarkers(nodes = this.pixelNodes) {
    const ctx = this.ctx;
    for (const marker of (this.fixture.markers || [])) {
      const bar = this.fixture.bars.find(item => item.id === marker.bar);
      if (!bar) continue;
      const s = nodes[bar.from], e = nodes[bar.to];
      const t = Number(marker.t ?? 0.5);
      const x = s[0] + (e[0] - s[0]) * t, y = s[1] + (e[1] - s[1]) * t;
      const dx = e[0] - s[0], dy = e[1] - s[1], len = Math.hypot(dx, dy) || 1;
      const side = Number(marker.side || 1);
      const nx = -dy / len * side, ny = dx / len * side;
      ctx.fillStyle = FC.text; ctx.font = 'bold 12px Helvetica'; ctx.textAlign = 'center';
      ctx.fillText(marker.id, x + nx * 19, y + ny * 19 + 4);
      ctx.textAlign = 'left';
    }
  },

  _drawLoads(nodes = this.pixelNodes) {
    const ctx = this.ctx;
    for (const load of this.fixture.loads) {
      if (load.kind === 'point') {
        const [x, y] = nodes[load.node];
        const dx = load.fx || 0, dy = load.fy || 0;
        const len = Math.hypot(dx, dy);
        const ux = dx / len, uy = dy / len;
        // Wie in der Vorlage: drückende Lasten enden am Knoten, ziehende
        // (load.pull) beginnen dort.
        const off = load.pull ? 8 : -56;
        const sx = x + ux * off, sy = y + uy * off;
        const tx = sx + ux * 46, ty = sy + uy * 46;
        // Heller Halo trennt den Pfeil auch dann vom System, wenn beides kollinear ist.
        ctx.strokeStyle = FC.paper; ctx.fillStyle = FC.paper; ctx.lineWidth = 7;
        this._arrow(sx, sy, tx, ty);
        ctx.strokeStyle = FC.load; ctx.fillStyle = FC.load; ctx.lineWidth = 3.5;
        this._arrow(sx, sy, tx, ty);
        ctx.font = 'bold 13px Helvetica';
        if (load.pull) {
          // Beschriftung vor der Pfeilspitze, ausserhalb des Systems
          ctx.textAlign = 'center';
          ctx.fillText(load.label || 'F', tx + ux * 17, ty + uy * 14 + 5);
          ctx.textAlign = 'left';
        } else {
          ctx.fillText(load.label || 'F', sx + (ux > 0 ? -36 : 8), sy + (uy > 0 ? -8 : 14));
        }
      } else if (load.kind === 'moment') {
        const [x, y] = nodes[load.node];
        const clockwise = Number(load.mz) > 0;
        ctx.strokeStyle = FC.load; ctx.fillStyle = FC.load; ctx.lineWidth = 3;
        DrawUtils._momentArc(ctx, x, y, 30, clockwise);
        ctx.font = 'bold 13px Helvetica';
        ctx.fillText(load.label || 'M', x - 43, y - 31);
      } else if (load.kind === 'z') {
        const [x, y] = nodes[load.node];
        this._drawOutOfPlaneLoad(x, y, load.label, load.direction);
      } else if (load.kind === 'distributed') {
        const bar = this.fixture.bars.find(b => b.id === load.bar);
        const s = nodes[bar.from], e = nodes[bar.to];
        this._drawDistributedLoad(s, e, load.label);
      }
    }
  },

  _drawOutOfPlaneLoad(x, y, label, direction) {
    const ctx = this.ctx;
    const r = 14;
    const cx = x + 22, cy = y - 22;
    ctx.strokeStyle = FC.load; ctx.fillStyle = FC.paper; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 2.5;
    if (direction === 'into') {
      // ⊗ X mark
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.6, cy - r * 0.6); ctx.lineTo(cx + r * 0.6, cy + r * 0.6);
      ctx.moveTo(cx + r * 0.6, cy - r * 0.6); ctx.lineTo(cx - r * 0.6, cy + r * 0.6);
      ctx.stroke();
    } else {
      // ⊙ dot
      ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = FC.load; ctx.font = 'bold 13px Helvetica';
    ctx.fillText(label || 'P', cx + r + 4, cy + 4);
    // small line connecting load symbol to the node
    ctx.strokeStyle = FC.load; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(cx - r * 0.7, cy + r * 0.7); ctx.stroke();
    ctx.setLineDash([]);
  },

  _drawDistributedLoad(s, e, label, showLabel = true) {
    const ctx = this.ctx;
    const dx = e[0] - s[0], dy = e[1] - s[1], len = Math.hypot(dx, dy);
    const nx = -dy / len, ny = dx / len;
    const off = 30;
    const ax = nx * (-off), ay = ny * (-off);
    ctx.strokeStyle = FC.load; ctx.fillStyle = FC.load; ctx.lineWidth = 2;
    // top line
    ctx.beginPath(); ctx.moveTo(s[0] + ax, s[1] + ay); ctx.lineTo(e[0] + ax, e[1] + ay); ctx.stroke();
    // arrows
    const N = 6;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const px = s[0] + (e[0] - s[0]) * t + ax;
      const py = s[1] + (e[1] - s[1]) * t + ay;
      const qx = s[0] + (e[0] - s[0]) * t;
      const qy = s[1] + (e[1] - s[1]) * t;
      this._arrow(px, py, qx - (nx * 4), qy - (ny * 4));
    }
    if (showLabel) {
      ctx.fillStyle = FC.load; ctx.font = 'bold 13px Helvetica';
      ctx.fillText(label || 'q', (s[0] + e[0]) / 2 + nx * (-off - 14), (s[1] + e[1]) / 2 + ny * (-off - 14));
    }
  },

  _drawAnswers() {
    const defaultColor = this._diagramColor();
    const paraForKind = this.fixture.parabolicBars?.[this.kind] || [];
    for (const bar of this.fixture.bars) {
      const a = this.answers[bar.id];
      const { s, e, nx, ny } = this._barAxes(bar.id);
      const isPara = paraForKind.includes(bar.id) && a.mid !== undefined;

      let color = defaultColor, fillAlpha = '22';
      if (this.results && this.results[bar.id] !== undefined) {
        color = this.results[bar.id] ? FC.green : FC.red;
        fillAlpha = '38';
      }
      const ctx = this.ctx;

      if (isPara) {
        // Parabel exakt durch alle drei Handle-Punkte (Start, Mitte, Ende):
        // Kontrollpunkt cp = 2·PM − (P0+P2)/2 lässt die Bezier durch PM laufen.
        const p0x = s[0] + nx * a.start * LEVEL_STEP, p0y = s[1] + ny * a.start * LEVEL_STEP;
        const p2x = e[0] + nx * a.end * LEVEL_STEP,   p2y = e[1] + ny * a.end * LEVEL_STEP;
        const pmx = (s[0] + e[0]) / 2 + nx * a.mid * LEVEL_STEP;
        const pmy = (s[1] + e[1]) / 2 + ny * a.mid * LEVEL_STEP;
        const cpX = 2 * pmx - (p0x + p2x) / 2, cpY = 2 * pmy - (p0y + p2y) / 2;
        ctx.fillStyle = color + fillAlpha;
        ctx.beginPath();
        ctx.moveTo(s[0], s[1]); ctx.lineTo(p0x, p0y);
        ctx.quadraticCurveTo(cpX, cpY, p2x, p2y);
        ctx.lineTo(e[0], e[1]); ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(p0x, p0y); ctx.quadraticCurveTo(cpX, cpY, p2x, p2y); ctx.stroke();
      } else {
        const sx = s[0] + nx * a.start * LEVEL_STEP, sy = s[1] + ny * a.start * LEVEL_STEP;
        const ex = e[0] + nx * a.end * LEVEL_STEP,   ey = e[1] + ny * a.end * LEVEL_STEP;
        ctx.fillStyle = color + fillAlpha;
        ctx.beginPath();
        ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.lineTo(ex, ey); ctx.lineTo(sx, sy);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = color + '88'; ctx.lineWidth = 1;
        for (let i = 0; i <= 5; i++) {
          const t = i / 5;
          const bx = s[0] + (e[0] - s[0]) * t, by = s[1] + (e[1] - s[1]) * t;
          const cx2 = sx + (ex - sx) * t, cy2 = sy + (ey - sy) * t;
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(cx2, cy2); ctx.stroke();
        }
      }

      // After check: badge on bar midpoint
      if (this.results && this.results[bar.id] !== undefined) {
        const ok = this.results[bar.id];
        const mb = [(s[0] + e[0]) / 2, (s[1] + e[1]) / 2];
        const sign = (isPara ? a.mid : a.start + a.end) >= 0 ? -1 : 1;
        const bx = mb[0] + nx * (-28) * sign, by = mb[1] + ny * (-28) * sign;
        ctx.fillStyle = ok ? FC.green : FC.red;
        ctx.strokeStyle = '#FFF'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(bx, by, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFF'; ctx.font = 'bold 16px Helvetica'; ctx.textAlign = 'center';
        ctx.fillText(ok ? '✓' : '✗', bx, by + 6); ctx.textAlign = 'left';
      }
    }
  },

  _drawSolutionGhost() {
    const fullSol = this._solutionsOf();
    const sol = fullSol[this.kind];
    const solMid = fullSol[this.kind + '_mid'];
    const paraForKind = this.fixture.parabolicBars?.[this.kind] || [];
    const ctx = this.ctx;
    const GS = LEVEL_STEP * 1.6;  // ghost scale

    const tag = (px, py, v) => {
      const txt = v > 0 ? '+' : (v < 0 ? '−' : '0');
      ctx.fillStyle = FC.paper; ctx.strokeStyle = FC.green; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = FC.green; ctx.font = 'bold 11px Helvetica'; ctx.textAlign = 'center';
      ctx.fillText(txt, px, py + 4); ctx.textAlign = 'left';
    };

    for (const bar of this.fixture.bars) {
      const shape = sol[bar.id];
      const { s, e, nx, ny } = this._barAxes(bar.id);
      const isPara = paraForKind.includes(bar.id) && solMid?.[bar.id];

      if (isPara) {
        // Ghost-Parabel durch alle drei Lösungspunkte (Start, Mitte, Ende)
        const [gvs, gve] = shape.split(',').map(Number);
        const vm = Number(solMid[bar.id]);  // -1, 0, or 1
        const p0x = s[0] + nx * gvs * GS, p0y = s[1] + ny * gvs * GS;
        const p2x = e[0] + nx * gve * GS, p2y = e[1] + ny * gve * GS;
        const pmx = (s[0] + e[0]) / 2 + nx * vm * GS;
        const pmy = (s[1] + e[1]) / 2 + ny * vm * GS;
        const cpX = 2 * pmx - (p0x + p2x) / 2, cpY = 2 * pmy - (p0y + p2y) / 2;
        ctx.fillStyle = '#2E9D6233';
        ctx.beginPath();
        ctx.moveTo(s[0], s[1]); ctx.lineTo(p0x, p0y);
        ctx.quadraticCurveTo(cpX, cpY, p2x, p2y);
        ctx.lineTo(e[0], e[1]); ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = FC.green; ctx.lineWidth = 3; ctx.setLineDash([7, 4]);
        ctx.beginPath(); ctx.moveTo(p0x, p0y); ctx.quadraticCurveTo(cpX, cpY, p2x, p2y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = FC.green;
        ctx.beginPath(); ctx.arc(pmx, pmy, 6, 0, Math.PI * 2); ctx.fill();
        tag(p0x, p0y, gvs); tag(pmx, pmy, vm); tag(p2x, p2y, gve);
      } else {
        const [vs, ve] = shape.split(',').map(Number);
        const sx = s[0] + nx * vs * GS, sy = s[1] + ny * vs * GS;
        const ex = e[0] + nx * ve * GS, ey = e[1] + ny * ve * GS;
        ctx.fillStyle = '#2E9D6233';
        ctx.beginPath();
        ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.lineTo(ex, ey); ctx.lineTo(sx, sy);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = FC.green; ctx.lineWidth = 3; ctx.setLineDash([7, 4]);
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = FC.green;
        ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(ex, ey, 5, 0, Math.PI * 2); ctx.fill();
        tag(sx, sy, vs); tag(ex, ey, ve);
      }
    }
  },

  _drawHandles() {
    const color = this._diagramColor();
    const paraForKind = this.fixture.parabolicBars?.[this.kind] || [];
    for (const bar of this.fixture.bars) {
      const hasMid = paraForKind.includes(bar.id) && this.answers[bar.id].mid !== undefined;
      const whichList = hasMid ? ['start', 'mid', 'end'] : ['start', 'end'];
      for (const which of whichList) {
        const [px, py] = this._handlePos(bar.id, which);
        const val = this.answers[bar.id][which];
        const isMid = which === 'mid';
        const fill = val === 0 ? FC.paper : (val > 0 ? FC.green : FC.orange);
        const ctx = this.ctx;
        const r = isMid ? HANDLE_RADIUS + 2 : HANDLE_RADIUS;
        ctx.fillStyle = fill; ctx.strokeStyle = isMid ? FC.red : color; ctx.lineWidth = isMid ? 3 : 2.5;
        ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (val !== 0) {
          ctx.fillStyle = '#FFF'; ctx.font = 'bold 10px Helvetica'; ctx.textAlign = 'center';
          ctx.fillText(val > 0 ? '+' : '−', px, py + 3); ctx.textAlign = 'left';
        } else if (isMid) {
          ctx.fillStyle = FC.red; ctx.font = 'bold 9px Helvetica'; ctx.textAlign = 'center';
          ctx.fillText('mid', px, py + 3); ctx.textAlign = 'left';
        }
      }
    }
  },

  _drawReactionForces(nodes = this.pixelNodes) {
    const reactions = this._reactions || {};
    const entries = Object.entries(reactions).filter(([, value]) => Math.abs(Number(value) || 0) > 1e-6);
    if (!entries.length) return;
    const ctx = this.ctx;
    const color = FC.blue;
    for (const [key, raw] of entries) {
      const [axis, id] = key.split(':');
      const p = nodes[id];
      if (!p) continue;
      const value = Number(raw) || 0;
      if (axis === 'mz') {
        const glyph = value > 0 ? '↻' : '↺';
        ctx.fillStyle = FC.paper; ctx.strokeStyle = FC.paper; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(p[0], p[1], 31, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = color; ctx.font = 'bold 27px Helvetica'; ctx.textAlign = 'center';
        ctx.fillText(glyph, p[0] + 34, p[1] - 17);
        this._drawCanvasPill(`M${id} = ${Math.abs(value).toFixed(2)} kN·m`, p[0] + 47, p[1] - 51, color);
        ctx.textAlign = 'left';
        continue;
      }
      const ux = axis === 'rx' ? Math.sign(value) : 0;
      const uy = axis === 'ry' ? Math.sign(value) : 0;
      const start = [p[0] + ux * 12, p[1] + uy * 12];
      const end = [p[0] + ux * 58, p[1] + uy * 58];
      ctx.strokeStyle = FC.paper; ctx.fillStyle = FC.paper; ctx.lineWidth = 8;
      this._arrow(start[0], start[1], end[0], end[1]);
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3.5;
      this._arrow(start[0], start[1], end[0], end[1]);
      const name = axis === 'rx' ? `H${id}` : `V${id}`;
      const lx = end[0] + (ux < 0 ? -8 : ux > 0 ? 8 : 10);
      const ly = end[1] + (uy < 0 ? -15 : uy > 0 ? 22 : -9);
      this._drawCanvasPill(`${name} = ${Math.abs(value).toFixed(2)} kN`, lx, ly, color, ux < 0 ? 'right' : 'left');
    }
    this._drawCanvasPill('AUFLAGERKRÄFTE', this._cssW - 34, 92, color, 'right');
  },

  _drawTutorHighlight(nodes = this.pixelNodes) {
    const hi = this.tutorHighlight;
    if (!hi) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = FC.purple;
    ctx.shadowColor = 'rgba(124,92,224,.45)';
    ctx.shadowBlur = 12;
    for (const barId of (hi.bars || [])) {
      const bar = this.fixture.bars.find(b => b.id === barId);
      if (!bar || !nodes[bar.from] || !nodes[bar.to]) continue;
      const s = nodes[bar.from], e = nodes[bar.to];
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
    }
    for (const id of (hi.nodes || [])) {
      const p = nodes[id];
      if (!p) continue;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(p[0], p[1], 22, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    if (hi.label) this._drawCanvasPill(hi.label, this._cssW - 34, 122, FC.purple, 'right');
  },

  _drawCanvasPill(text, x, y, color, align = 'left') {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = 'bold 11px Helvetica';
    const padX = 8, h = 22, w = ctx.measureText(text).width + padX * 2;
    const left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    ctx.fillStyle = FC.paper;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(left, y - h + 5, w, h, 5);
    else ctx.rect(left, y - h + 5, w, h);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = 'left';
    ctx.fillText(text, left + padX, y - 2);
    ctx.restore();
  },

  _arrow(x1, y1, x2, y2) {
    const ctx = this.ctx;
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - ux * 12 + nx * 5, y2 - uy * 12 + ny * 5);
    ctx.lineTo(x2 - ux * 12 - nx * 5, y2 - uy * 12 - ny * 5);
    ctx.closePath(); ctx.fill();
  },

  _diagramColor() {
    if (this.kind === 'N') return FC.green;
    if (this.kind === 'Q') return FC.purple;
    return FC.red;
  },
});
