'use strict';

// Fachwerk Profi: Schnitt-Werkzeug (Ritter-Schnitt).

Object.assign(FrameChallenge.prototype, {
  // ===== Schnitt-Tool (Ritter-Schnitt) =====

  toggleCutMode() {
    this.cutMode = !this.cutMode;
    this.cutLine = null;
    this.cutDragging = false;
    const btn = document.getElementById('fc-cut');
    if (btn) btn.classList.toggle('fc-cut-active', this.cutMode);
    this.canvas.style.cursor = this.cutMode ? 'crosshair' : 'pointer';
    this._updateStatus(this.cutMode
      ? 'Schnitt-Modus: Ziehe eine Linie durch die Stäbe, die du freischneiden willst (ESC beendet).'
      : `Aufgabe ${this.challengeNumber}: Zeichne den ${this.kind}-Verlauf.`);
    this.draw();
  },

  // Geschnittene Stäbe + Seitenzuordnung der Knoten zur Schnittlinie.
  _computeCut(line) {
    const { x1, y1, x2, y2 } = line;
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 20) return null;
    const sideOf = (px, py) => Math.sign((px - x1) * dy - (py - y1) * dx) || 1;
    const nodeSide = {};
    for (const [id, [px, py]] of Object.entries(this.pixelNodes)) nodeSide[id] = sideOf(px, py);
    const cutBars = [];
    for (const bar of this.fixture.bars) {
      const s = this.pixelNodes[bar.from], e = this.pixelNodes[bar.to];
      if (nodeSide[bar.from] === nodeSide[bar.to]) continue;
      // Schnittpunkt Parameter t entlang des Stabes (Linie als unendlich)
      const denom = (e[0] - s[0]) * dy - (e[1] - s[1]) * dx;
      if (Math.abs(denom) < 1e-9) continue;
      const t = ((x1 - s[0]) * dy - (y1 - s[1]) * dx) / denom;
      if (t <= 0.02 || t >= 0.98) continue;
      cutBars.push({ id: bar.id, from: bar.from, to: bar.to, t });
    }
    if (!cutBars.length) return null;
    // Verschiebung: senkrecht zur Schnittlinie. sideOf(p) = sign((p-p1)×d);
    // Punkte mit side +1 liegen auf der Seite von (dy, -dx) — die Normale
    // muss dorthin zeigen, sonst wandern die Hälften aufeinander zu.
    const nx = dy / len, ny = -dx / len;
    return { line, cutBars, nodeSide, nx, ny };
  },

  _drawCutOverlay() {
    const ctx = this.ctx;
    const cut = this.cut;
    const line = this.cutDragging ? this.cutLine : (cut && cut.line);
    const drawCutLine = () => {
      if (!line) return;
      ctx.save();
      ctx.strokeStyle = 'rgba(217,83,79,.18)'; ctx.lineWidth = 12; ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(line.x1, line.y1); ctx.lineTo(line.x2, line.y2); ctx.stroke();
      ctx.strokeStyle = FC.red; ctx.lineWidth = 2.5; ctx.setLineDash([9, 6]);
      ctx.beginPath(); ctx.moveTo(line.x1, line.y1); ctx.lineTo(line.x2, line.y2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '19px Helvetica'; ctx.fillStyle = FC.red;
      ctx.fillText('✂', line.x1 - 10, line.y1 - 9);
      ctx.restore();
    };
    if (!cut) { drawCutLine(); return; }

    // Grosse Schnittfuge, damit die Gegenkräfte an beiden Ufern frei sichtbar
    // sind — nur so weit reduziert, dass kein Knoten aus dem Canvas wandert.
    let OFF = 70;
    const margin = 14;
    for (const [id, [px, py]] of Object.entries(this.pixelNodes)) {
      const s = cut.nodeSide[id];
      const ox = cut.nx * s, oy = cut.ny * s;
      if (ox > 1e-6) OFF = Math.min(OFF, (this._cssW - margin - px) / ox);
      else if (ox < -1e-6) OFF = Math.min(OFF, (margin - px) / ox);
      if (oy > 1e-6) OFF = Math.min(OFF, (this._cssH - margin - py) / oy);
      else if (oy < -1e-6) OFF = Math.min(OFF, (margin - py) / oy);
    }
    OFF = Math.max(30, OFF);
    const shift = id => {
      const s = cut.nodeSide[id];
      return [cut.nx * OFF * s, cut.ny * OFF * s];
    };
    const P = id => {
      const [px, py] = this.pixelNodes[id];
      const [ox, oy] = shift(id);
      return [px + ox, py + oy];
    };
    const shiftedNodes = {};
    for (const id of Object.keys(this.pixelNodes)) shiftedNodes[id] = P(id);
    const cutIds = new Set(cut.cutBars.map(b => b.id));

    // Schnittufer je Hälfte: Original-Schnittpunkt starr mitverschoben
    // (nicht auf der gestreckten Verbindung interpoliert) — so ist die Fuge
    // wirklich 2·OFF breit und die Gegenkräfte liegen frei.
    const faces = {};
    for (const cb of cut.cutBars) {
      const s0 = this.pixelNodes[cb.from], e0 = this.pixelNodes[cb.to];
      const bdx = e0[0] - s0[0], bdy = e0[1] - s0[1], bL = Math.hypot(bdx, bdy) || 1;
      const ux = bdx / bL, uy = bdy / bL;
      const pcx = s0[0] + bdx * cb.t, pcy = s0[1] + bdy * cb.t;
      const shA = shift(cb.from), shB = shift(cb.to);
      faces[cb.id] = {
        ux, uy,
        faceA: [pcx + shA[0] - ux * 6, pcy + shA[1] - uy * 6],
        faceB: [pcx + shB[0] + ux * 6, pcy + shB[1] + uy * 6],
      };
    }

    // Die Eingabe-Verläufe treten zurück; System, Lager und Lasten werden danach
    // vollständig und kontrastreich als zwei echte Freikörper neu gezeichnet.
    ctx.save();
    ctx.fillStyle = 'rgba(251,253,255,0.91)';
    ctx.fillRect(0, 0, this._cssW, this._cssH);
    ctx.restore();

    ctx.strokeStyle = FC.beam; ctx.lineWidth = 5;
    for (const bar of this.fixture.bars) {
      if (cutIds.has(bar.id)) continue;
      const s = P(bar.from), e = P(bar.to);
      ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
    }
    this._drawSupports(shiftedNodes);
    this._drawJoints(shiftedNodes);
    this._drawMarkers(shiftedNodes);
    // Streckenlasten auf geschnittenen Stäben an der Fuge teilen — sonst
    // überbrücken ihre Pfeile den Spalt zwischen den beiden Freikörpern.
    const cutT = {};
    for (const cb of cut.cutBars) cutT[cb.id] = cb.t;
    const savedLoads = this.fixture.loads;
    this.fixture.loads = (savedLoads || []).filter(
      l => !(l.kind === 'distributed' && cutT[l.bar] !== undefined));
    this._drawLoads(shiftedNodes);
    this.fixture.loads = savedLoads;
    for (const ld of savedLoads || []) {
      if (ld.kind !== 'distributed' || cutT[ld.bar] === undefined) continue;
      const bar = this.fixture.bars.find(b => b.id === ld.bar);
      const sN = shiftedNodes[bar.from], eN = shiftedNodes[bar.to];
      const t = cutT[ld.bar];
      const { faceA, faceB } = faces[ld.bar];
      this._drawDistributedLoad(sN, faceA, ld.label, t >= 0.5);
      this._drawDistributedLoad(faceB, eN, ld.label, t < 0.5);
    }

    const isFrameFix = (this.fixture.welds || []).length > 0 ||
      (this.fixture.loads || []).some(l => l.kind === 'distributed');
    const infoRows = [];
    for (const cb of cut.cutBars) {
      const sN = P(cb.from), eN = P(cb.to);
      const f = (this._forces || {})[cb.id];
      const t = cb.t;
      const { faceA, faceB, ux, uy } = faces[cb.id];
      ctx.strokeStyle = FC.beam; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(sN[0], sN[1]); ctx.lineTo(faceA[0], faceA[1]); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(eN[0], eN[1]); ctx.lineTo(faceB[0], faceB[1]); ctx.stroke();
      // Rote Stirnlinien machen die beiden Schnittufer auch ohne Kraftwert klar.
      ctx.strokeStyle = FC.red; ctx.lineWidth = 4;
      for (const face of [faceA, faceB]) {
        ctx.beginPath();
        ctx.moveTo(face[0] - uy * 10, face[1] + ux * 10);
        ctx.lineTo(face[0] + uy * 10, face[1] - ux * 10);
        ctx.stroke();
      }

      if (!f) {
        infoRows.push({ id: cb.id, text: 'Kraftwerte werden berechnet …', color: FC.muted });
        continue;
      }
      const Nval = f.N_start + (f.N_end - f.N_start) * t;
      const sgn = Math.abs(Nval) < 1e-6 ? 0 : Math.sign(Nval);
      const color = sgn > 0 ? FC.green : sgn < 0 ? FC.orange : FC.muted;
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.5;
      ctx.shadowColor = 'rgba(255,255,255,.95)'; ctx.shadowBlur = 4;
      const alen = 34;
      if (sgn !== 0) {
        DrawUtils._arrowOn(ctx, faceA[0], faceA[1], faceA[0] + ux * alen * sgn, faceA[1] + uy * alen * sgn);
        DrawUtils._arrowOn(ctx, faceB[0], faceB[1], faceB[0] - ux * alen * sgn, faceB[1] - uy * alen * sgn);
      }
      ctx.shadowBlur = 0;

      let text = sgn === 0 ? 'N = 0.00 kN · Nullstab' :
        `N = ${Nval > 0 ? '+' : ''}${Nval.toFixed(2)} kN · ${sgn > 0 ? 'Zug' : 'Druck'}`;

      if (isFrameFix) {
        const Qval = f.Q_start + (f.Q_end - f.Q_start) * t;
        const Mval = -(f.M_start + (f.M_end - f.M_start) * t);
        text += `   Q = ${Qval.toFixed(2)}   M ≈ ${Mval.toFixed(2)}`;
      }
      infoRows.push({ id: cb.id, text, color });
    }

    if (this.showReactions) this._drawReactionForces(shiftedNodes);
    if (this.tutorHighlight) this._drawTutorHighlight(shiftedNodes);
    drawCutLine();
    if (line) {
      // Ans Linienende, nicht in die Spaltmitte — dort liegen die Gegenkräfte.
      this._drawCanvasPill('SCHNITT A–A', line.x1, line.y1 - 26, FC.red, 'center');
    }

    // Lesbare Ergebnis-Karte statt kleiner, frei schwebender Texte im System.
    const cardW = Math.min(360, this._cssW - 48);
    const cardX = this._cssW >= 820 ? this._cssW - cardW - 28 : 24;
    const cardY = 88;
    const rowH = 27;
    const cardH = 64 + Math.max(1, infoRows.length) * rowH + 30;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,.97)'; ctx.strokeStyle = FC.red; ctx.lineWidth = 1.8;
    ctx.shadowColor = 'rgba(22,34,47,.16)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(cardX, cardY, cardW, cardH, 9); else ctx.rect(cardX, cardY, cardW, cardH);
    ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = FC.red; ctx.font = 'bold 12px Helvetica';
    ctx.fillText(`✂ FREIKÖRPER · ${cut.cutBars.length} ST${cut.cutBars.length === 1 ? 'AB' : 'ÄBE'} GESCHNITTEN`, cardX + 14, cardY + 22);
    ctx.fillStyle = FC.muted; ctx.font = '11px Helvetica';
    ctx.fillText(cut.cutBars.length <= 3 ? 'Gegenkräfte an beiden Schnittufern' : 'Hinweis: Ritter-Schnitt idealerweise durch max. 3 Stäbe', cardX + 14, cardY + 42);
    const rows = infoRows.length ? infoRows : [{ id: '–', text: 'Noch keinen Kraftwert verfügbar', color: FC.muted }];
    rows.forEach((row, i) => {
      const y = cardY + 66 + i * rowH;
      ctx.fillStyle = row.color; ctx.beginPath(); ctx.arc(cardX + 18, y - 4, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = FC.text; ctx.font = 'bold 11px Helvetica'; ctx.fillText(`Stab ${row.id}`, cardX + 30, y);
      ctx.fillStyle = row.color; ctx.font = '11px Helvetica'; ctx.fillText(row.text, cardX + 85, y);
    });
    ctx.fillStyle = FC.muted; ctx.font = '10px Helvetica';
    ctx.fillText('actio = reactio · gleiche Kraft, entgegengesetzte Richtung', cardX + 14, cardY + cardH - 13);
    ctx.restore();
  },
});
