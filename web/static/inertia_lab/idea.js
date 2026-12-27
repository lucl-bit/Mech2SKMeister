'use strict';

// Inertia Lab: Einstieg. Ein Rechteck lässt sich von der y-Achse wegschieben,
// daneben sieht man Streifen für Streifen, wie viel er zu I_y beiträgt.
(function () {

const T = window.THEME;
const B = 2;          // Breite des Rechtecks in a
const STRIPS = 8;

Object.assign(InertiaLab.prototype, {
  _ideaValues() {
    const s = this.idea, h = s.tall ? 2 : 1, b = B / h;
    return { b, h, d: s.d, A: b * h, I: b * Math.pow(h, 3) / 12, D: s.d * s.d * b * h };
  },

  _renderIdea() {
    this.idea = this.idea || { d: 1, tall: false };
    const num = window.InertiaMath.formatNum;
    this.panel.innerHTML = `
      <section class="inertia-card" style="--c:${T.teal}">
        <h3>Weit weg zählt mehr</h3>
        <p>I<sub>y</sub> sagt, wie stark sich ein Querschnitt gegen Biegung um die y-Achse wehrt. Denk dir die Fläche in dünne Streifen geschnitten. Jeder Streifen zählt mit <b>Fläche mal Abstand²</b>. Die Balken rechts neben dem Rechteck zeigen das.</p>
        <label class="inertia-slider">Schieb das Rechteck von der Achse weg: <b id="idea-d"></b>
          <input type="range" id="idea-range" min="0" max="2.5" step="0.25" value="${this.idea.d}"></label>
        <button class="btn-back" id="idea-turn">Rechteck drehen</button>
      </section>
      <section class="inertia-card" style="--c:${T.teal}">
        <h3>Zwei Anteile statt vieler Streifen</h3>
        <ul class="inertia-result">
          <li style="--c:${T.blue}"><div class="inertia-line"><span>Eigenanteil <span class="frac"><span>b · h³</span><span>12</span></span></span><b class="v" id="idea-i"></b></div>
            <div class="inertia-bar"><i id="idea-bar-i"></i></div></li>
          <li style="--c:${T.red}"><div class="inertia-line"><span>Steiner-Anteil d² · A</span><b class="v" id="idea-s"></b></div>
            <div class="inertia-bar"><i id="idea-bar-s"></i></div></li>
        </ul>
        <p class="inertia-total">I<sub>y</sub> = <b id="idea-t"></b></p>
        <p class="inertia-note" id="idea-text" aria-live="polite"></p>
      </section>
      <div class="inertia-actions"><button class="btn-accent" id="idea-go">Zur Aufgabe →</button></div>`;
    const $ = (id) => document.getElementById(id);
    const update = () => {
      const v = this._ideaValues(), max = 13.2;
      $('idea-d').textContent = `d = ${num(v.d)}a`;
      $('idea-i').textContent = num(v.I) + ' a⁴';
      $('idea-s').textContent = num(v.D) + ' a⁴';
      $('idea-t').textContent = num(v.I + v.D) + ' a⁴';
      $('idea-bar-i').style.width = 100 * v.I / max + '%';
      $('idea-bar-s').style.width = 100 * v.D / max + '%';
      $('idea-text').textContent = v.d === 0
        ? (this.idea.tall
          ? 'Hochkant ist der Eigenanteil viermal so gross wie flach, bei gleicher Fläche. Darum steht die Höhe hoch drei.'
          : 'Die Mitte liegt auf der Achse. Es bleibt nur der Eigenanteil. Dreh das Rechteck und vergleiche.')
        : 'Der Eigenanteil bleibt beim Schieben gleich. Der Steiner-Anteil wächst quadratisch: doppelter Abstand, vierfacher Anteil.';
      this._draw();
    };
    $('idea-range').addEventListener('input', (e) => { this.idea.d = +e.target.value; update(); });
    $('idea-turn').addEventListener('click', () => { this.idea.tall = !this.idea.tall; update(); });
    $('idea-go').addEventListener('click', () => this.closeIdea());
    update();
  },

  _drawIdea(svg, W, H) {
    const { el, label, dimension, arrow } = InertiaLab.svg;
    const { b, h, d } = this._ideaValues();
    // Bildausschnitt fest, damit sich nur das Rechteck bewegt
    const scale = Math.min((H - 70) / 4.8, W / 7.5, 130);
    const x0 = W * 0.36, y0 = H / 2 + 1.25 * scale;
    const toX = (y) => x0 + y * scale, toY = (z) => y0 - z * scale;

    // Streifen: je weiter weg, desto dunkler; Balkenlänge proportional zu z²
    const xBar = toX(1) + 26, zMax = 3.5;
    const room = Math.min(W - xBar - 16, 3.4 * scale);
    for (let i = 0; i < STRIPS; i++) {
      const z0 = d - h / 2 + i * h / STRIPS, z = z0 + h / STRIPS / 2;
      const y = toY(z0 + h / STRIPS), height = scale * h / STRIPS;
      const share = z * z / (zMax * zMax);
      el(svg, 'rect', { x: toX(-b / 2), y, width: b * scale, height, fill: EXAM.ink, 'fill-opacity': 0.08 + 0.55 * Math.sqrt(share), stroke: EXAM.paper, 'stroke-width': 1 });
      el(svg, 'rect', { x: xBar, y: y + 1, width: Math.max(1.5, room * share), height: Math.max(1, height - 2), fill: T.teal });
    }
    el(svg, 'rect', { x: toX(-b / 2), y: toY(d + h / 2), width: b * scale, height: h * scale, fill: 'none', stroke: EXAM.ink, 'stroke-width': 1.8 });
    arrow(svg, toX(-1.9), y0, toX(3.6), y0, EXAM.ink, 2, 11);
    arrow(svg, x0, toY(-0.9), x0, toY(3.7), EXAM.ink, 1.3, 11, '6 4');
    label(svg, toX(3.6) - 4, y0 - 15, 'y', EXAM.ink);
    label(svg, x0 - 14, toY(3.7) + 6, 'z', EXAM.ink);
    label(svg, xBar, toY(d + h / 2) - 14, 'Beitrag pro Streifen', T.teal, { 'text-anchor': 'start', 'font-size': 14, 'font-family': EXAM.sans, 'font-style': 'normal' });
    if (d > 0) {
      const xd = toX(-1) - 20;
      el(svg, 'line', { x1: xd - 8, y1: toY(d), x2: toX(b / 2), y2: toY(d), stroke: T.red, 'stroke-width': 1.25, 'stroke-dasharray': '9 4 2 4' });
      dimension(svg, xd, y0, xd, toY(d), T.red, 2.5);
      label(svg, xd - 9, toY(d / 2), 'd', T.red, { 'text-anchor': 'end', 'font-weight': 700 });
    }
    el(svg, 'circle', { cx: x0, cy: toY(d), r: 4, fill: EXAM.ink });
  },
});
})();
