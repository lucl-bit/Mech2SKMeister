'use strict';

// Gemeinsame Zeichen-/Geometrie-Helfer für Builder und Zeichnen-Modus.
// Lädt nach theme.js, vor den Modul-Skripten.
//
// Physik-Prinzip der Lagersymbole: Die Orientierung zeigt die
// Reaktionsrichtung des Solvers, nicht die "freie Seite" der Struktur.
//   - pin: Solver fixiert x+y; roller_y fixiert y (Boden/Decke), roller_x
//     fixiert x (seitliche Wand).
//   - pin_wall: wie pin, aber an einer seitlichen Wand.
//   - fixed: Einspannung nimmt alles auf → Wand rechtwinklig zum
//     austretenden Stab (exakt bei einem Stab, sonst Mittelrichtung).
window.DrawUtils = {

  // Mittlere Einheitsrichtung von "Knoten → Struktur weg" aus den Positionen
  // der Nachbarknoten. null, wenn keine Nachbarn oder Richtungen sich aufheben.
  awayVec(x, y, neighbors) {
    let sx = 0, sy = 0;
    for (const [ox, oy] of neighbors) {
      const dx = ox - x, dy = oy - y, len = Math.hypot(dx, dy);
      if (len > 1e-9) { sx += dx / len; sy += dy / len; }
    }
    const len = Math.hypot(sx, sy);
    if (len < 1e-6) return null;
    return [-sx / len, -sy / len];
  },

  // Boden (+1, Symbol unter dem Knoten) oder Decke (−1, Symbol darüber).
  // Decke nur, wenn die Struktur klar nach unten weiterläuft.
  supportSide(x, y, neighbors) {
    const away = this.awayVec(x, y, neighbors);
    return (away && away[1] < -0.3) ? -1 : 1;
  },

  // Einheitsrichtung vom Knoten zum Lagersymbol (zum Boden bzw. zur Wand).
  // Bei seitlichen Lagern steht die Wand gegenüber der Struktur; läuft diese
  // senkrecht weg, links, ausser `wallSide` gibt die Seite der Vorlage vor.
  supportDir(type, x, y, neighbors, wallSide) {
    if (type === 'fixed') {
      const angle = this.fixedAngle(x, y, neighbors);
      return [-Math.cos(angle), -Math.sin(angle)];
    }
    if (type === 'pin_wall' || type === 'roller_x') {
      if (wallSide) return [wallSide === 'right' ? 1 : -1, 0];
      const away = this.awayVec(x, y, neighbors);
      return [away && away[0] > 0.1 ? 1 : -1, 0];
    }
    return [0, this.supportSide(x, y, neighbors)];
  },

  // Einziger Ort, an dem Lagersymbole gezeichnet werden. Form wie in den
  // Prüfungen, `type` wie in den Aufgabendaten:
  //   pin, pin_wall               Dreieck direkt auf schraffiertem Boden
  //   roller, roller_y, roller_x  Dreieck auf zwei Rollen, die Dreieck und
  //                               Boden genau berühren
  //   fixed                       schraffierte Wand quer zum Stab, der Stab
  //                               endet an ihr
  // opts: neighbors, wallSide, scale, stroke, fill,
  //       hinge  Radius des Gelenkkreises (0 = keiner),
  //       offset Abstand Knoten–Gelenk, wenn der Balken biegesteif durchläuft.
  drawSupport(ctx, x, y, type, opts = {}) {
    const s = opts.scale || 1;
    const [dx, dy] = this.supportDir(type, x, y, opts.neighbors || [], opts.wallSide);
    const line = Math.max(1.2, 2 * s), thin = Math.max(1, 1.5 * s);
    ctx.save();
    ctx.translate(x, y);
    // Lokal zeigt +y vom Knoten zum Boden bzw. zur Wand.
    ctx.rotate(Math.atan2(dy, dx) - Math.PI / 2);
    ctx.strokeStyle = opts.stroke || window.THEME.beam;
    ctx.fillStyle = opts.fill || '#F0F4FA';
    ctx.lineCap = 'butt'; ctx.lineJoin = 'round';

    if (type === 'fixed') {
      this._hatchedGround(ctx, 0, 28 * s, s, 1.8 * line, thin);
      ctx.restore();
      return;
    }

    ctx.translate(0, opts.offset || 0);
    const isRoller = type.startsWith('roller');
    const ground = 32 * s, r = 4 * s;
    const base = isRoller ? ground - 2 * r : ground;
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(-14 * s, base); ctx.lineTo(14 * s, base);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (isRoller) {
      ctx.lineWidth = thin;
      for (const cx of [-8 * s, 8 * s]) {
        ctx.beginPath(); ctx.arc(cx, base + r, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    this._hatchedGround(ctx, ground, 21 * s, s, line, thin);
    if (opts.hinge) {
      ctx.fillStyle = window.THEME.paper; ctx.lineWidth = line;
      ctx.beginPath(); ctx.arc(0, 0, opts.hinge, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  },

  // Bodenlinie auf Höhe y mit Schraffur auf der abgewandten Seite.
  _hatchedGround(ctx, y, half, s, line, thin) {
    ctx.lineWidth = line;
    ctx.beginPath(); ctx.moveTo(-half, y); ctx.lineTo(half, y); ctx.stroke();
    ctx.lineWidth = thin;
    const n = Math.round(2 * half / (7 * s));
    for (let i = 1; i <= n; i++) {
      const hx = -half + (2 * half * i) / n;
      ctx.beginPath(); ctx.moveTo(hx, y); ctx.lineTo(hx - 7 * s, y + 7 * s); ctx.stroke();
    }
  },

  // Austrittswinkel des Stabwerks für die Einspannung: exakt bei genau einem
  // Nachbarn, sonst gerasterte (90°) Mittelrichtung. Default: Stab nach oben
  // (Wand unten, klassischer Kragarm-Fuß).
  fixedAngle(x, y, neighbors) {
    if (neighbors.length === 1) {
      const [ox, oy] = neighbors[0];
      return Math.atan2(oy - y, ox - x);
    }
    const away = this.awayVec(x, y, neighbors);
    if (!away) return -Math.PI / 2;
    const toward = Math.atan2(-away[1], -away[0]);
    return Math.round(toward / (Math.PI / 2)) * (Math.PI / 2);
  },

  // Kurs-Konvention (FS 2025, D3): lokale Stabachsen folgen den globalen
  // Achsen. Ein Stab ist "kanonisch", wenn seine lokale x-Achse eine positive
  // globale x-Komponente hat (vertikale Stäbe: +y, also nach unten).
  // Ohne Kanonisierung flippen Q-Vorzeichen mit der Zeichenreihenfolge.
  isCanonicalDir(dx, dy) {
    if (dx > 1e-9) return true;
    if (dx < -1e-9) return false;
    return dy >= 0;
  },

  // Freieste von acht Richtungen für eine Knotenbeschriftung. `blocked` sind
  // Einheitsvektoren zu Stäben, Lagersymbol und Kräften.
  freeDirection(blocked) {
    let best = null;
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 4;
      const d = [Math.cos(a), Math.sin(a)];
      const closest = Math.max(-1, ...blocked.map(b => b[0] * d[0] + b[1] * d[1]));
      if (!best || closest < best.closest - 1e-6) best = { d, closest };
    }
    return best.d;
  },

  _arrowOn(ctx, x1, y1, x2, y2, head = 9) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - ux * head + nx * head * 0.45, y2 - uy * head + ny * head * 0.45);
    ctx.lineTo(x2 - ux * head - nx * head * 0.45, y2 - uy * head - ny * head * 0.45);
    ctx.closePath(); ctx.fill();
  },

  // Momentenbogen mit Pfeilspitze. cw=true: Uhrzeigersinn (= +z bei x→,y↓).
  _momentArc(ctx, x, y, r, cw) {
    const a0 = cw ? -2.2 : -0.9, a1 = cw ? -0.9 : -2.2;
    ctx.beginPath(); ctx.arc(x, y, r, a0, a1, !cw); ctx.stroke();
    const ex = x + r * Math.cos(a1), ey = y + r * Math.sin(a1);
    // Tangente am Bogenende in Laufrichtung
    const t = cw ? 1 : -1;
    const tx = -Math.sin(a1) * t, ty = Math.cos(a1) * t;
    ctx.beginPath();
    ctx.moveTo(ex + tx * 8, ey + ty * 8);
    ctx.lineTo(ex - tx * 2 + Math.cos(a1) * 5, ey - ty * 2 + Math.sin(a1) * 5);
    ctx.lineTo(ex - tx * 2 - Math.cos(a1) * 5, ey - ty * 2 - Math.sin(a1) * 5);
    ctx.closePath(); ctx.fill();
  },

  // Schnittufer-Grafik: zwei freigeschnittene Balkenstummel mit der
  // Schnittgröße `kind` in Kurs-Konvention (x→, y↓, z⊗):
  //   positives Ufer (rechtes Ende des linken Teils): N→+x, Q→+y, M um +z (cw)
  //   negatives Ufer: jeweils entgegengesetzt (actio = reactio).
  // `value`: tatsächlicher Wert in Kurs-Konvention. Gezeichnet wird die
  // tatsächliche Wirkrichtung farbig; bei value≈0 nur graue Definition.
  drawCutFaces(ctx, cx, y, halfLen, kind, value, color, opts = {}) {
    const c = window.THEME;
    const gap = opts.gap || 26;
    const lx = cx - gap / 2, rx = cx + gap / 2;
    // Balkenstummel
    ctx.strokeStyle = c.beam; ctx.lineWidth = 5; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(lx - halfLen, y); ctx.lineTo(lx, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(rx, y); ctx.lineTo(rx + halfLen, y); ctx.stroke();
    // Schnittufer-Markierung
    ctx.strokeStyle = c.muted; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(lx, y - 16); ctx.lineTo(lx, y + 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(rx, y - 16); ctx.lineTo(rx, y + 16); ctx.stroke();
    ctx.setLineDash([]);

    const sign = Math.abs(value) < 1e-9 ? 0 : (value > 0 ? 1 : -1);
    const drawPair = (col, s, withLabel) => {
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.5;
      const a = 34; // Pfeillänge
      if (kind === 'N') {
        this._arrowOn(ctx, lx + 4, y, lx + 4 + s * a, y);
        this._arrowOn(ctx, rx - 4, y, rx - 4 - s * a, y);
      } else if (kind === 'Q') {
        this._arrowOn(ctx, lx - 8, y - s * 4, lx - 8, y + s * a);
        this._arrowOn(ctx, rx + 8, y + s * 4, rx + 8, y - s * a);
      } else {
        this._momentArc(ctx, lx - 12, y, 15, s > 0);
        this._momentArc(ctx, rx + 12, y, 15, s < 0);
      }
      if (withLabel) {
        ctx.font = 'bold 11px Helvetica'; ctx.textAlign = 'center';
        const unit = kind === 'M' ? ' kN·m' : ' kN';
        const txt = opts.label !== undefined ? opts.label
          : `${kind} = ${value > 0 ? '+' : ''}${(+value.toFixed(2))}${unit}`;
        ctx.fillText(txt, cx, y + (kind === 'Q' ? a + 18 : 34));
        ctx.textAlign = 'left';
      }
    };

    if (sign === 0) {
      drawPair(c.muted, 1, false);
      ctx.fillStyle = c.muted; ctx.font = 'bold 11px Helvetica'; ctx.textAlign = 'center';
      ctx.fillText(`${kind} = 0`, cx, y + 34); ctx.textAlign = 'left';
    } else {
      drawPair(color, sign, true);
    }
    // kleine "+"-Referenz: positive Definitionsrichtung in grau daneben
    if (opts.showReference !== false && sign < 0) {
      ctx.save(); ctx.globalAlpha = 0.35;
      drawPair(c.muted, 1, false);
      ctx.restore();
    }
  },
};
