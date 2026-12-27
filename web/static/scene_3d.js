/* 3D-Szene für ein gelöstes Stabwerk (three.js, WebGL).
 *
 * Zeichnet nur: alle Verschiebungen und Schnittgrössen kommen aus
 * solver_space.js. Wird erst beim Öffnen der 3D-Ansicht nachgeladen.
 * Koordinaten der Mechanik (x rechts, y unten, z in die Ebene) → three.js
 * (y oben, z zum Betrachter) ist eine Drehung um 180° um die x-Achse.
 */
import * as THREE from './vendor/three-0.187.0.min.js';

const { forcesAt, displacementAt } = window.SKSpace;
const T = window.THEME;

const STATIONS = 48;          // Abschnitte je Stab
const RING_EVERY = 6;         // Querschnittslinie alle n Abschnitte
const COLOR = {
  neutral: new THREE.Color('#D5DEE8'),
  pos: new THREE.Color(T.green), neg: new THREE.Color(T.orange), tau: new THREE.Color(T.purple),
};
export const QUANTITY_COLOR = { N: T.green, Qy: T.purple, Qz: T.purple, T: T.teal, My: T.red, Mz: T.red };

const v3 = (p) => new THREE.Vector3(p[0], -p[1], -p[2]);
const addScaled = (p, d, s) => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

/* Drehung des Vektors v um den Drehvektor r (Rodrigues). */
function rotate(v, r) {
  const a = Math.hypot(r[0], r[1], r[2]);
  if (a < 1e-12) return v;
  const k = [r[0] / a, r[1] / a, r[2] / a];
  const c = Math.cos(a); const s = Math.sin(a);
  const d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c);
  return [
    v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d,
    v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d,
    v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d,
  ];
}

/* Querschnitt: Umrisspunkte, Flächenraster und Kennwerte. */
function makeSection(spec) {
  if (spec.round) {
    const R = spec.round; const n = 36;
    const outline = Array.from({ length: n + 1 }, (_, i) => {
      const a = i / n * 2 * Math.PI; return [R * Math.cos(a), R * Math.sin(a)];
    });
    const face = { points: [], cols: n + 1 };
    for (let r = 0; r <= 4; r += 1) for (const p of outline) face.points.push([p[0] * r / 4, p[1] * r / 4]);
    const arrows = [];
    for (const r of [0.45, 0.92]) for (let i = 0; i < 10; i += 1) arrows.push([R * r * Math.cos(i * Math.PI / 5), R * r * Math.sin(i * Math.PI / 5)]);
    const I = Math.PI * R ** 4 / 4;
    return {
      outline, face, arrows, edges: [0, 6, 12, 18, 24, 30].map((i) => outline[i]), ring: outline,
      A: Math.PI * R * R, Iy: I, Iz: I, half: R, depth: R, R,
    };
  }
  const { b, h } = spec; const m = 5;
  const corners = [[-h / 2, -b / 2], [-h / 2, b / 2], [h / 2, b / 2], [h / 2, -b / 2]];
  const outline = [];
  corners.forEach((c, i) => {
    const d = corners[(i + 1) % 4];
    for (let k = 0; k <= m; k += 1) outline.push([c[0] + (d[0] - c[0]) * k / m, c[1] + (d[1] - c[1]) * k / m]);
  });
  const face = { points: [], cols: m + 1 };
  for (let i = 0; i <= 8; i += 1) for (let j = 0; j <= m; j += 1) face.points.push([h * (i / 8 - 0.5), b * (j / m - 0.5)]);
  const arrows = [];
  for (let i = 0; i < 7; i += 1) for (let j = 0; j < 3; j += 1) arrows.push([h * (i / 6 - 0.5) * 0.96, b * (j / 2 - 0.5) * 0.9]);
  return {
    outline, face, arrows, edges: corners, ring: [...corners, corners[0]],
    A: b * h, Iy: h * b ** 3 / 12, Iz: b * h ** 3 / 12, half: h / 2, depth: b / 2, R: Math.hypot(h, b) / 2,
  };
}

function dynamicGeometry(vertexCount, index, withColor) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));
  if (withColor) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));
  if (index) g.setIndex(index);
  return g;
}

function gridIndex(rows, cols) {
  const idx = [];
  for (let i = 0; i < rows - 1; i += 1) {
    for (let j = 0; j < cols - 1; j += 1) {
      const a = i * cols + j;
      idx.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols);
    }
  }
  return idx;
}

const barVector = (model, b) => model.nodes[b.to].map((v, i) => v - model.nodes[b.from][i]);

export class Scene3D {
  constructor(host) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setClearColor(T.paper);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.canvas = this.renderer.domElement;
    this.labelHost = document.createElement('div');
    this.labelHost.className = 'lab3d-labels';
    host.prepend(this.canvas, this.labelHost);

    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#b9c6d4', 2.1));
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.05, 200);
    this.sun = new THREE.DirectionalLight('#ffffff', 1.7);
    this.camera.add(this.sun);
    this.sun.position.set(-1.5, 2.5, 2);
    this.scene.add(this.camera);
    this.controls = new THREE.OrbitControls(this.camera, this.canvas);
    this.controls.enablePan = false;
    this.controls.addEventListener('change', () => { this.dirty = true; });
    this.root = null;
    this.state = { load: 1, scale: 1, show: null, ribbon: true, color: 'sigma', cut: null };
    this.view = 'schraeg';
    this.dirty = true;
  }

  destroy() {
    this._clear();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
    this.labelHost.remove();
  }

  _clear() {
    if (this.root) {
      this.scene.remove(this.root);
      this.root.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
    }
    this.labelHost.textContent = '';
    this.labels = [];
  }

  /* ---- Aufbau ---- */

  setCard(card, sol) {
    this._clear();
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.euler = card.euler ? sol : null;
    this.model = card.euler ? this._eulerModel(sol) : card.model;

    const pts = Object.values(this.model.nodes);
    const min = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i])));
    const max = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])));
    this.box = { min, max };
    this.size = Math.hypot(...max.map((v, i) => v - min[i]));
    const D = this.size;
    // Bei Systemen aus vielen kurzen Stäben schlanker zeichnen
    const lengths = this.model.bars.map((b) => Math.hypot(...barVector(this.model, b)));
    const h = Math.min(0.066 * D, 0.24 * lengths.reduce((s, v) => s + v, 0) / lengths.length);
    this.section = makeSection(card.section || { b: 0.76 * h, h });

    this.bars = card.euler ? this._eulerBars(sol) : sol.bars.map((b) => this._linearBar(b));
    this._normalise();
    this.bars.forEach((bar) => this._buildBar(bar));
    this._buildJoints(sol);
    this._buildSupports();
    this._buildLoads();
    this._buildDiagram();
    this._buildCut();
    this._buildGround();
    this.resetView(this.view);
  }

  _linearBar(b) {
    const stations = Array.from({ length: STATIONS + 1 }, (_, i) => {
      const x = i / STATIONS * b.len;
      return { x, ...displacementAt(b, x), f: forcesAt(b, x) };
    });
    return { ...b, origin: this.model.nodes[b.from], stations, factor: (load) => load, axial: () => 0 };
  }

  /* Eulerfälle: Säulen nebeneinander, jede mit ihrer eigenen Knickform. */
  _eulerModel(sol) {
    const nodes = {}; const supports = {}; const bars = []; const loads = [];
    sol.columns.forEach((c, i) => {
      const x = i * 1.55; const [a, b] = [`${c.name}u`, `${c.name}o`];
      nodes[a] = [x, sol.length, 0]; nodes[b] = [x, 0, 0];
      if (c.feet[0]) supports[a] = c.feet[0];
      if (c.feet[1]) supports[b] = c.feet[1];
      bars.push({ id: c.name, from: a, to: b });
      loads.push({ node: b, f: [0, 1, 0], label: 'F' });
    });
    return { nodes, supports, bars, loads, welds: [] };
  }

  _eulerBars(sol) {
    const P2 = sol.columns[1].P; const ex = [0, -1, 0]; const ey = [1, 0, 0];
    return sol.columns.map((c, i) => {
      let shortening = 0; let last = 0;
      const stations = Array.from({ length: STATIONS + 1 }, (_, k) => {
        const x = k / STATIONS * sol.length; const s = c.shape(x);
        if (k) shortening += (s.dw ** 2 + last ** 2) / 4 * sol.length / STATIONS;
        last = s.dw;
        return { x, u: [0, s.w, 0], r: [0, 0, s.dw], shortening, f: { N: 0, Qy: 0, Qz: 0, T: 0, My: 0, Mz: s.ddw } };
      });
      const critical = c.P / P2;
      return {
        id: c.name, from: `${c.name}u`, to: `${c.name}o`, ex, ey, ez: [0, 0, 1], len: sol.length, q: 0,
        origin: this.model.nodes[`${c.name}u`], stations, critical, index: i,
        factor: (load) => (load <= critical ? 0 : Math.sqrt(1 - Math.exp(-(load - critical) / 0.12))),
        axial: (load) => -0.28 * load / 4.3,
      };
    });
  }

  /* Überhöhung und Farbskalen aus den Extremwerten des Systems. */
  _normalise() {
    let u = 0; let twist = 0; let slope = 0;
    const peak = { N: 0, Qy: 0, Qz: 0, T: 0, My: 0, Mz: 0 }; let sigma = 0;
    for (const bar of this.bars) {
      for (const s of bar.stations) {
        u = Math.max(u, Math.hypot(...s.u));
        twist = Math.max(twist, Math.abs(s.r[0]));
        slope = Math.max(slope, Math.abs(s.r[1]), Math.abs(s.r[2]));
        for (const k of Object.keys(peak)) peak[k] = Math.max(peak[k], Math.abs(s.f[k]));
        for (const p of this.section.edges) sigma = Math.max(sigma, Math.abs(this._sigma(s.f, p)));
      }
    }
    const limits = [[u, 0.12 * this.size], [twist, 1.1], [slope, 0.6]].filter(([v]) => v > 1e-9);
    this.exaggeration = limits.length ? Math.min(...limits.map(([v, target]) => target / v)) : 0;
    this.peak = peak;
    // Rundungsreste (z. B. N = 1e-12) nicht als Verlauf zeichnen
    const top = Math.max(...Object.values(peak));
    for (const k of Object.keys(peak)) if (peak[k] < 1e-6 * top) peak[k] = 0;
    this.sigmaMax = sigma || 1;
  }

  _sigma(f, [y, z]) {
    const s = this.section;
    return f.N / s.A + f.My * z / s.Iy - f.Mz * y / s.Iz;
  }

  /* Lage eines Stabpunkts im verformten Zustand (Mechanik-Koordinaten). */
  _place(bar, i, y, z) {
    const s = bar.stations[i];
    const k = bar.factor(this.state.load) * this.state.scale * this.exaggeration;
    const r = [s.r[0] * k, Math.atan(s.r[1] * k), Math.atan(s.r[2] * k)];
    const o = rotate([0, y, z], r);
    const x = s.x + s.u[0] * k - (s.shortening || 0) * k * k + o[0];
    let p = addScaled(bar.origin, bar.ex, x);
    p = addScaled(p, bar.ey, s.u[1] * k + o[1]);
    return addScaled(p, bar.ez, s.u[2] * k + o[2]);
  }

  _direction(bar, i, local) {
    const s = bar.stations[i];
    const k = bar.factor(this.state.load) * this.state.scale * this.exaggeration;
    const d = rotate(local, [s.r[0] * k, Math.atan(s.r[1] * k), Math.atan(s.r[2] * k)]);
    return addScaled(addScaled(bar.ex.map((v) => v * d[0]), bar.ey, d[1]), bar.ez, d[2]);
  }

  /* Farbwert −1…1 an einem Punkt des Stabs. */
  _value(bar, i, p) {
    const { load, color, show } = this.state;
    const f = bar.stations[i].f; const k = bar.factor(load);
    if (color === 'tau') return this.peak.T ? k * f.T / this.peak.T * Math.hypot(p[0], p[1]) / this.section.R : 0;
    if (color === 'force' && show) return this.peak[show] ? k * f[show] / this.peak[show] : 0;
    return k * this._sigma(f, p) / this.sigmaMax * (this.euler ? 0.72 : 1) + bar.axial(load);
  }

  _paint(attr, i, value) {
    const c = this._tmpColor || (this._tmpColor = new THREE.Color());
    const target = this.state.color === 'tau' ? COLOR.tau : (value > 0 ? COLOR.pos : COLOR.neg);
    c.copy(COLOR.neutral).lerp(target, Math.min(1, Math.abs(value)));
    attr.setXYZ(i, c.r, c.g, c.b);
  }

  _buildBar(bar) {
    const n = this.section.outline.length;
    const index = gridIndex(STATIONS + 1, n);
    const g = dynamicGeometry((STATIONS + 1) * n, index, true);
    bar.perSegment = (n - 1) * 6;
    bar.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }));
    // Abgeschnittener Teil: gleiche Punkte, durchsichtig
    const rest = new THREE.BufferGeometry();
    rest.setAttribute('position', g.getAttribute('position'));
    rest.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((STATIONS + 1) * n * 3), 3));
    rest.setIndex(index);
    bar.rest = new THREE.Mesh(rest, new THREE.MeshBasicMaterial({ color: T.muted, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));

    const rings = STATIONS / RING_EVERY + 1;
    const count = this.section.edges.length * STATIONS * 2 + rings * (this.section.ring.length - 1) * 2;
    bar.lines = new THREE.LineSegments(dynamicGeometry(count), new THREE.LineBasicMaterial({ color: T.beam, transparent: true, opacity: 0.55 }));
    bar.caps = [0, STATIONS].map((i) => ({ i, mesh: this._makeFace() }));

    // Unverformte Lage als feine Umrisslinie
    const ghost = [];
    const corner = (x, p) => v3(addScaled(addScaled(addScaled(bar.origin, bar.ex, x), bar.ey, p[0]), bar.ez, p[1]));
    for (const p of this.section.edges) ghost.push(corner(0, p), corner(bar.len, p));
    bar.ghost = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ghost),
      new THREE.LineDashedMaterial({ color: T.muted, dashSize: 0.02 * this.size, gapSize: 0.015 * this.size, transparent: true, opacity: 0.6 }));
    bar.ghost.computeLineDistances();
    for (const o of [bar.mesh, bar.rest, bar.lines, bar.ghost]) { o.frustumCulled = false; this.root.add(o); }
  }

  _makeFace() {
    const { points, cols } = this.section.face;
    const m = new THREE.Mesh(dynamicGeometry(points.length, gridIndex(points.length / cols, cols), true),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }));
    m.frustumCulled = false;
    this.root.add(m);
    return m;
  }

  _updateFace(mesh, bar, i) {
    const pos = mesh.geometry.getAttribute('position'); const col = mesh.geometry.getAttribute('color');
    this.section.face.points.forEach((p, j) => {
      const q = this._place(bar, i, p[0], p[1]);
      pos.setXYZ(j, q[0], -q[1], -q[2]);
      this._paint(col, j, this._value(bar, i, p));
    });
    pos.needsUpdate = true; col.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }

  _updateBar(bar, cutStation) {
    const pos = bar.mesh.geometry.getAttribute('position'); const col = bar.mesh.geometry.getAttribute('color');
    let v = 0;
    for (let i = 0; i <= STATIONS; i += 1) {
      for (const p of this.section.outline) {
        const q = this._place(bar, i, p[0], p[1]);
        pos.setXYZ(v, q[0], -q[1], -q[2]);
        this._paint(col, v, this._value(bar, i, p));
        v += 1;
      }
    }
    pos.needsUpdate = true; col.needsUpdate = true;
    bar.mesh.geometry.computeVertexNormals();
    const end = cutStation === null ? STATIONS : cutStation;
    bar.mesh.geometry.setDrawRange(0, end * bar.perSegment);
    bar.rest.geometry.setDrawRange(end * bar.perSegment, Infinity);
    bar.rest.visible = cutStation !== null;

    const line = bar.lines.geometry.getAttribute('position'); let k = 0;
    const put = (i, p) => { const q = this._place(bar, i, p[0] * 1.012, p[1] * 1.012); line.setXYZ(k, q[0], -q[1], -q[2]); k += 1; };
    for (const p of this.section.edges) for (let i = 0; i < STATIONS; i += 1) { put(i, p); put(i + 1, p); }
    for (let i = 0; i <= STATIONS; i += RING_EVERY) {
      for (let j = 0; j < this.section.ring.length - 1; j += 1) { put(i, this.section.ring[j]); put(i, this.section.ring[j + 1]); }
    }
    line.needsUpdate = true;
    for (const c of bar.caps) {
      c.mesh.visible = c.i === 0 || cutStation === null;
      if (c.mesh.visible) this._updateFace(c.mesh, bar, c.i);
    }
  }

  /* Verformte Lage eines Knotens samt Verdrehung. */
  _nodeState(id) {
    for (const bar of this.bars) {
      const i = bar.from === id ? 0 : (bar.to === id ? STATIONS : -1);
      if (i >= 0) return { pos: this._place(bar, i, 0, 0), bar, i };
    }
    return { pos: this.model.nodes[id], bar: null, i: 0 };
  }

  _neighbors(id) {
    return this.bars.filter((b) => b.from === id || b.to === id)
      .map((b) => this.model.nodes[b.from === id ? b.to : b.from]);
  }

  _buildJoints(sol) {
    this.joints = [];
    const { half, depth } = this.section; const D = this.size;
    for (const id of Object.keys(this.model.nodes)) {
      const degree = this._neighbors(id).length;
      if (degree > 1) {
        const hinge = sol.isHinge(id); let mesh;
        const material = new THREE.MeshStandardMaterial({ color: hinge ? '#FFFFFF' : COLOR.neutral, roughness: 0.6 });
        if (this.model.spatial) mesh = new THREE.Mesh(new THREE.SphereGeometry(half * 1.02, 24, 16), material);
        else {
          const r = hinge ? half * 1.12 : half; const len = 2 * depth * (hinge ? 1.25 : 0.995);
          mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 32).rotateX(Math.PI / 2), material);
          if (hinge) {
            const rim = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.13, 10, 36), new THREE.MeshBasicMaterial({ color: T.beam }));
            rim.position.z = len / 2; mesh.add(rim);
          }
        }
        this.root.add(mesh);
        this.joints.push({ id, mesh });
      }
      if (!this.euler) {
        const off = this._labelDirection(id);
        this._label(id, 'node', () => addScaled(this._nodeState(id).pos, off, 0.07 * D + half * 0.6));
      }
    }
    // Gelenkige Stabenden an biegesteifen Knoten: Gelenk knapp neben dem Knoten
    for (const r of this.model.releases || []) {
      const bar = this.bars.find((b) => b.id === r.bar); const n = half * 0.85;
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(n, n, 2.5 * depth, 32).rotateX(Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.6 }));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(n, n * 0.15, 10, 36), new THREE.MeshBasicMaterial({ color: T.beam }));
      rim.position.z = 1.25 * depth; mesh.add(rim); this.root.add(mesh);
      const step = Math.min(STATIONS / 4, Math.ceil(2 * half / bar.len * STATIONS));
      this.joints.push({ mesh, bar, i: bar.from === r.node ? step : STATIONS - step });
    }
    if (this.euler) {
      this.bars.forEach((bar) => this._label(`Fall ${bar.id}`, 'node', () => addScaled(this.model.nodes[bar.from], [0, 1, 0], 0.2 * D)));
    }
  }

  /* Freie Seite des Knotens: weg von Stäben, Lagersymbol und Lastpfeil. */
  _labelDirection(id) {
    const p = this.model.nodes[id];
    const busy = this._neighbors(id).map((q) => q.map((v, i) => v - p[i]));
    const type = this.model.supports[id];
    if (type === 'roller_x') busy.push([busy[0][0] > 0 ? -1 : 1, 0, 0]);
    else if (type && type !== 'fixed') busy.push([0, 1, 0]);
    else if (type === 'fixed') busy.push(busy[0].map((v) => -v));
    for (const l of this.model.loads || []) if (l.node === id && l.f) busy.push(l.f.map((v) => v * (this._pulls(l) ? 1 : -1)));
    let best = null; let bestGap = -Infinity;
    for (let k = 0; k < 16; k += 1) {
      const a = -Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 8; // oben zuerst
      const d = [Math.cos(a), Math.sin(a), 0];
      const gap = Math.min(...busy.map((b) => {
        const n = Math.hypot(...b); return Math.acos(Math.max(-1, Math.min(1, (b[0] * d[0] + b[1] * d[1]) / n)));
      }));
      if (gap > bestGap + 0.05) { best = d; bestGap = gap; }
    }
    return best;
  }

  /* Liegt auf der Seite, von der die Kraft käme, schon ein Stab, wird sie
   * als ziehender Pfeil vom Knoten weg gezeichnet (gleiche Wirkung). */
  _pulls(load) {
    if (this.euler) return false;
    if (load.pull) return true;
    const p = this.model.nodes[load.node]; const m = Math.hypot(...load.f);
    return this._neighbors(load.node).some((q) => {
      const d = q.map((v, i) => v - p[i]);
      return -(d[0] * load.f[0] + d[1] * load.f[1] + d[2] * load.f[2]) / m / Math.hypot(...d) > 0.5;
    });
  }

  _buildSupports() {
    this.supports = [];
    const D = this.size; const { half } = this.section;
    const r = Math.max(0.055 * D, half * 1.5); const w = r * 1.7;
    const solid = (g, color) => new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.75 }));
    const [dark, light] = ['#6F8094', '#B7C4D2'];
    for (const [id, type] of Object.entries(this.model.supports)) {
      const p = this.model.nodes[id]; const near = this._neighbors(id);
      const base = new THREE.Group(); const moving = new THREE.Group();
      base.position.copy(v3(p)); this.root.add(base, moving);
      if (type === 'fixed') {
        const t = 0.05 * D; const size = Math.max(0.2 * D, half * 4);
        const block = solid(new THREE.BoxGeometry(t, size, size), dark);
        block.position.x = -t / 2; base.add(block);
        const dir = near.length === 1 ? v3(near[0]).sub(v3(p)).normalize()
          : new THREE.Vector3(Math.cos(-window.DrawUtils.fixedAngle(p[0], p[1], near)), Math.sin(-window.DrawUtils.fixedAngle(p[0], p[1], near)), 0);
        base.quaternion.setFromUnitVectors(X_AXIS, dir);
      } else if (type === 'guide') {
        for (const s of [-1, 1]) {
          const jaw = solid(new THREE.BoxGeometry(r, r * 2.4, w), dark);
          jaw.position.set(s * (half + r / 2), 0, 0); base.add(jaw);
        }
      } else {
        // Spitze im Knoten, Körper zeigt nach unten; roller_x seitlich an der Wand
        const prism = solid(new THREE.CylinderGeometry(r, r, w, 3).rotateX(-Math.PI / 2), light);
        prism.position.y = -r; moving.add(prism);
        const roller = type !== 'pin'; const gap = roller ? r * 0.5 : 0;
        if (roller) {
          for (const s of [-0.45, 0.45]) {
            const wheel = solid(new THREE.CylinderGeometry(gap / 2, gap / 2, w, 16).rotateX(Math.PI / 2), dark);
            wheel.position.set(s * r, -1.5 * r - gap / 2, 0); moving.add(wheel);
          }
        }
        const plate = solid(new THREE.BoxGeometry(r * (roller ? 5 : 3), r * 0.28, w * 1.3), dark);
        plate.position.y = -1.5 * r - gap - r * 0.14; base.add(plate);
        const xy = near.map((q) => [q[0], q[1]]);
        let angle;
        if (type === 'roller_x') {
          const away = window.DrawUtils.awayVec(p[0], p[1], xy);
          const wall = (this.model.wallSide || {})[id];
          angle = wall ? (wall === 'right' ? Math.PI / 2 : -Math.PI / 2) : away && away[0] > 0.3 ? Math.PI / 2 : -Math.PI / 2;
        } else angle = window.DrawUtils.supportSide(p[0], p[1], xy) < 0 ? Math.PI : 0;
        base.rotation.z = angle; moving.rotation.z = angle;
      }
      this.supports.push({ id, moving });
    }
  }

  _arrow(color, radius) {
    const g = new THREE.Group(); const material = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 12).translate(0, -0.5, 0), material);
    const head = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.8, 1, 16).translate(0, -0.5, 0), material);
    g.add(shaft, head); this.root.add(g);
    const dir = new THREE.Vector3();
    /* Spitze bei tip, Richtung d (Mechanik-Koordinaten), Gesamtlänge len */
    return {
      group: g,
      set(tip, d, len) {
        g.visible = len > radius; if (!g.visible) return;
        const cone = Math.min(radius * 7, len * 0.6);
        head.scale.set(1, cone, 1); shaft.scale.set(1, len - cone, 1); shaft.position.y = -cone;
        dir.copy(v3(d)).normalize(); g.quaternion.setFromUnitVectors(Y_AXIS, dir); g.position.copy(v3(tip));
      },
    };
  }

  _buildLoads() {
    this.loads = [];
    const D = this.size; const { half } = this.section; const loads = this.model.loads || [];
    const fMax = Math.max(0, ...loads.filter((l) => l.f).map((l) => Math.hypot(...l.f)));
    for (const l of loads) {
      if (l.f && Math.hypot(...l.f) > 0) {
        const mag = Math.hypot(...l.f); const dir = l.f.map((v) => v / mag);
        const arrow = this._arrow(T.load, 0.0075 * D);
        const pulls = this._pulls(l);
        // Beschriftung quer zum Pfeil, bei waagrechten Kräften darüber
        const flat = Math.hypot(dir[0], dir[1]); const turn = dir[0] < 0 ? -1 : 1;
        const beside = flat > 0.01 ? [turn * dir[1] / flat, -turn * dir[0] / flat, 0] : [1, 0, 0];
        const place = (k) => {
          const len = 0.19 * D * (0.6 + 0.4 * mag / fMax) * (0.35 + 0.65 * k);
          const tip = addScaled(this._nodeState(l.node).pos, dir, this.euler ? 0 : pulls ? half * 1.15 + len : -half * 1.15);
          return { len, tip };
        };
        this.loads.push((k) => { const { len, tip } = place(k); arrow.set(tip, dir, len); });
        this._label(l.label, 'load', () => {
          const { len, tip } = place(this._loadFraction());
          return addScaled(addScaled(tip, dir, pulls ? -0.3 * len : -len), beside, 0.045 * D);
        });
      }
      if (l.m && Math.hypot(...l.m) > 0) {
        const mag = Math.hypot(...l.m); const axis = v3(l.m.map((v) => v / mag)).normalize();
        const R = Math.max(0.085 * D, this.section.R * 1.45); const arc = 1.5 * Math.PI;
        const material = new THREE.MeshStandardMaterial({ color: T.load, roughness: 0.5 });
        const g = new THREE.Group(); const ring = new THREE.Group();
        ring.rotation.z = -2 * Math.PI / 3; // Pfeilspitze zur Betrachterseite
        g.add(ring);
        ring.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.0075 * D, 10, 48, arc), material));
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.022 * D, 0.055 * D, 16), material);
        // Bogenende bei −90°: Tangente im Drehsinn zeigt nach +x
        head.position.set(0.0275 * D, -R, 0); head.rotation.z = -Math.PI / 2; ring.add(head);
        g.quaternion.setFromUnitVectors(Z_AXIS, axis); this.root.add(g);
        this.loads.push((k) => { g.position.copy(v3(this._nodeState(l.node).pos)); g.scale.setScalar(0.7 + 0.3 * k); });
        this._label(l.label, 'load', () => addScaled(this._nodeState(l.node).pos, [0, -1, 0], R + 0.05 * D));
      }
    }
    for (const bar of this.bars.filter((b) => b.q)) {
      const n = Math.max(4, Math.round(bar.len / D * 12)); const dir = bar.ey.map((v) => v * Math.sign(bar.q));
      const arrows = Array.from({ length: n + 1 }, (_, i) => ({ i: Math.round(i / n * STATIONS), a: this._arrow(T.load, 0.005 * D) }));
      const rail = new THREE.Mesh(dynamicGeometry((STATIONS + 1) * 2, gridIndex(STATIONS + 1, 2)), new THREE.MeshBasicMaterial({ color: T.load, side: THREE.DoubleSide }));
      rail.frustumCulled = false; this.root.add(rail);
      const len = (k) => 0.11 * D * (0.35 + 0.65 * k);
      const tip = (i) => addScaled(this._place(bar, i, 0, 0), dir, -half * 1.1);
      this.loads.push((k) => {
        arrows.forEach(({ i, a }) => a.set(tip(i), dir, len(k)));
        const pos = rail.geometry.getAttribute('position');
        for (let i = 0; i <= STATIONS; i += 1) {
          [0, 0.009 * D].forEach((e, j) => { const p = addScaled(tip(i), dir, -len(k) - e); pos.setXYZ(2 * i + j, p[0], -p[1], -p[2]); });
        }
        pos.needsUpdate = true;
      });
      const label = (this.model.dist || []).find((d) => d.bar === bar.id)?.label || 'q';
      this._label(label, 'load', () => addScaled(tip(STATIONS * 0.75), dir, -len(this._loadFraction()) - 0.045 * D));
    }
  }

  _loadFraction() { return this.euler ? this.state.load / 4.3 : this.state.load; }

  _buildDiagram() {
    this.diagrams = [];
    if (this.euler) return;
    for (const bar of this.bars) {
      const fill = new THREE.Mesh(dynamicGeometry((STATIONS + 1) * 2, gridIndex(STATIONS + 1, 2)),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false }));
      const hatch = STATIONS / 4 + 1;
      const line = new THREE.LineSegments(dynamicGeometry((STATIONS * 2 + hatch) * 2), new THREE.LineBasicMaterial());
      fill.frustumCulled = false; line.frustumCulled = false;
      fill.renderOrder = 2; line.renderOrder = 3;
      this.root.add(fill, line);
      const labels = [0, 0.5, 1].map((t) => {
        const entry = this._label('', 'value', () => entry.at || [0, 0, 0]);
        entry.t = t; entry.shown = false; return entry;
      });
      this.diagrams.push({ bar, fill, line, labels });
    }
  }

  _updateDiagrams() {
    const { show, load, ribbon } = this.state; const D = this.size; const seen = [];
    const nodes = this.labels.filter((l) => l.el.classList.contains('node')).map((l) => l.where());
    for (const d of this.diagrams) {
      const visible = Boolean(show && this.peak[show]);
      d.fill.visible = visible && ribbon; d.line.visible = visible && ribbon;
      d.labels.forEach((l) => { l.shown = false; });
      if (!visible) continue;
      const { bar } = d; const inZ = show === 'My' || show === 'Qz';
      d.fill.material.color.set(QUANTITY_COLOR[show]); d.line.material.color.set(QUANTITY_COLOR[show]);
      const side = (inZ ? bar.ez : bar.ey).map((v) => -v); // positive Ordinate wie in der Prüfung
      // Ebene Systeme: Verlauf vor den Balken legen, damit er sichtbar bleibt
      const front = this.model.spatial ? 0 : this.section.depth * 1.5;
      const amp = 0.17 * D / this.peak[show];
      const point = (i, on) => {
        const s = bar.stations[i];
        const p = addScaled(addScaled(bar.origin, bar.ex, s.x), [0, 0, -1], front);
        return on ? addScaled(p, side, s.f[show] * load * amp) : p;
      };
      const fp = d.fill.geometry.getAttribute('position'); const lp = d.line.geometry.getAttribute('position'); let k = 0;
      const put = (p) => { lp.setXYZ(k, p[0], -p[1], -p[2]); k += 1; };
      for (let i = 0; i <= STATIONS; i += 1) {
        const [a, b] = [point(i, false), point(i, true)];
        fp.setXYZ(2 * i, a[0], -a[1], -a[2]); fp.setXYZ(2 * i + 1, b[0], -b[1], -b[2]);
        if (i < STATIONS) { put(a); put(point(i + 1, false)); put(b); put(point(i + 1, true)); }
        if (i % 4 === 0) { put(a); put(b); }
      }
      fp.needsUpdate = true; lp.needsUpdate = true;
      // Werte an den Enden und am inneren Extremum, gleiche Werte am selben Ort nur einmal
      const valueAt = (i) => bar.stations[i].f[show];
      let inner = 0;
      for (let i = 1; i < STATIONS; i += 1) {
        if ((valueAt(i) - valueAt(i - 1)) * (valueAt(i + 1) - valueAt(i)) <= 0) { inner = i; break; }
      }
      const flat = bar.stations.every((s) => Math.abs(s.f[show] - bar.stations[0].f[show]) < 1e-6 * this.peak[show]);
      const indices = flat ? [STATIONS / 2] : [0, STATIONS, ...(bar.q && inner ? [inner] : [])];
      indices.forEach((i, j) => {
        const value = valueAt(i);
        if (Math.abs(value) < 0.02 * this.peak[show] || load < 0.05) return;
        let p = ribbon ? addScaled(point(i, true), side, Math.sign(value) * 0.04 * D)
          : addScaled(this._place(bar, i, 0, 0), [0, 0, -1], front);
        // Drei Stellen nur, wenn der Endwert sie braucht (z. B. 0.125)
        const digits = Math.abs(value) < 5 && Math.abs(value * 100 - Math.round(value * 100)) > 1e-3 ? 3 : 2;
        const text = `${value > 0 ? '+' : '−'}${Math.abs(value * load).toFixed(digits)}`;
        if (ribbon && nodes.some((n) => Math.hypot(n[0] - p[0], n[1] - p[1]) < 0.055 * D)) p = addScaled(p, side, Math.sign(value) * 0.06 * D);
        if (seen.some((s) => s.text === text && Math.hypot(...s.p.map((v, n) => v - p[n])) < 0.05 * D)) return;
        while (ribbon && seen.some((s) => Math.hypot(...s.p.map((v, n) => v - p[n])) < 0.05 * D)) p = addScaled(p, side, Math.sign(value) * 0.05 * D);
        seen.push({ text, p });
        const l = d.labels[j]; l.at = p; l.shown = true; l.el.textContent = text; l.el.style.color = ribbon ? QUANTITY_COLOR[show] : '';
      });
    }
  }

  _buildCut() {
    this.cutFace = this._makeFace();
    this.cutArrows = this.section.arrows.map((p) => ({ p, a: this._arrow(T.beam, 0.0035 * this.size) }));
  }

  /* cut: Position über alle Stäbe, 0…Anzahl Stäbe */
  cutPosition(cut) {
    const index = Math.min(this.bars.length - 1, Math.floor(cut));
    const station = Math.min(STATIONS - 1, Math.max(1, Math.round((cut - index) * STATIONS)));
    return { bar: this.bars[index], station };
  }

  _updateCut() {
    const { cut, color, load } = this.state; const on = cut !== null && !this.euler;
    this.cutFace.visible = on;
    this.cutArrows.forEach(({ a }) => { a.group.visible = false; });
    if (!on) return null;
    const { bar, station } = this.cutPosition(cut);
    this._updateFace(this.cutFace, bar, station);
    const f = bar.stations[station].f; const len = 0.13 * this.size;
    for (const { p, a } of this.cutArrows) {
      let value; let local;
      if (color === 'tau') {
        const r = Math.hypot(p[0], p[1]) || 1;
        value = this.peak.T ? load * f.T / this.peak.T * r / this.section.R : 0;
        local = [0, -p[1] / r, p[0] / r];
      } else { value = load * this._sigma(f, p) / this.sigmaMax; local = [1, 0, 0]; }
      if (Math.abs(value) < 0.03) continue;
      const dir = this._direction(bar, station, local.map((v) => v * Math.sign(value)));
      const root = addScaled(this._place(bar, station, p[0], p[1]), this._direction(bar, station, [1, 0, 0]), color === 'tau' ? 0.006 * this.size : 0);
      const l = len * Math.abs(value) * (color === 'tau' ? 0.7 : 1);
      // Zug zieht aus der Schnittfläche heraus, Druck drückt darauf
      const tip = color !== 'tau' && value < 0 ? root : addScaled(root, dir, l);
      a.set(tip, dir, l);
    }
    return { bar, station };
  }

  _buildGround() {
    const D = this.size; const { min, max } = this.box;
    const grid = new THREE.GridHelper(D * 1.9, 16, T.gridMajor, T.gridMinor);
    grid.position.set((min[0] + max[0]) / 2, -max[1] - 0.24 * D, -(min[2] + max[2]) / 2);
    this.root.add(grid);
  }

  /* ---- Beschriftung (HTML über dem Canvas) ---- */

  _label(text, cls, where) {
    const el = document.createElement('span');
    el.className = `lab3d-label ${cls}`; el.append(...window.Lab3D.withSubscripts(text));
    this.labelHost.append(el);
    const entry = { el, where, shown: true };
    this.labels.push(entry);
    return entry;
  }

  _updateLabels() {
    const { width, height } = this;
    for (const l of this.labels) {
      l.el.hidden = !l.shown;
      if (!l.shown) continue;
      const p = v3(l.where()).project(this.camera);
      l.el.style.transform = `translate(-50%,-50%) translate(${((p.x + 1) / 2 * width).toFixed(1)}px,${((1 - p.y) / 2 * height).toFixed(1)}px)`;
    }
  }

  /* ---- Kamera ---- */

  resetView(view) {
    this.view = view;
    if (!this.width || !this.box) return;
    const D = this.size; const { min, max } = this.box;
    const dir = (view === 'vorne' ? new THREE.Vector3(0, 0, 1)
      : view === 'seite' ? new THREE.Vector3(1, 0.12, 0.25) : new THREE.Vector3(0.55, 0.42, 1)).normalize();
    const centre = v3(min.map((v, i) => (v + max[i]) / 2));
    const right = new THREE.Vector3().crossVectors(Y_AXIS, dir).normalize(); const up = new THREE.Vector3().crossVectors(dir, right);
    const tanY = Math.tan(this.camera.fov * Math.PI / 360); const tanX = tanY * this.camera.aspect;
    const pad = 0.16 * D; let dist = 0;
    for (let c = 0; c < 8; c += 1) {
      const p = v3([0, 1, 2].map((i) => ((c >> i) & 1 ? max[i] + (i === 1 ? 1.25 : i === 2 ? 0.4 : 1) * pad : min[i] - (i === 1 ? 1.9 : i === 2 ? 0.4 : 1) * pad))).sub(centre);
      dist = Math.max(dist, Math.abs(p.dot(right)) / tanX + p.dot(dir), Math.abs(p.dot(up)) / tanY + p.dot(dir));
    }
    this.controls.target.copy(centre);
    this.controls.minDistance = dist * 0.3; this.controls.maxDistance = dist * 2.5;
    this.camera.position.copy(centre).addScaledVector(dir, dist);
    this.camera.near = dist / 50; this.camera.far = dist * 12; this.camera.updateProjectionMatrix();
    this.controls.update();
    this.dirty = true;
  }

  resize() {
    const width = this.host.clientWidth; const height = this.host.clientHeight;
    if (!width || !height || (width === this.width && height === this.height)) return;
    this.width = width; this.height = height;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
    this.resetView(this.view);
  }

  set(patch) { Object.assign(this.state, patch); this.changed = true; }

  /* Zeichnet nur, wenn sich etwas geändert hat. */
  render() {
    if (!this.root || !(this.changed || this.dirty)) return;
    if (this.changed) {
      const cut = this._updateCut();
      this.bars.forEach((bar) => this._updateBar(bar, cut && cut.bar === bar ? cut.station : null));
      const at = new THREE.Vector3();
      for (const j of this.joints) {
        j.mesh.position.copy(v3(j.bar ? this._place(j.bar, j.i, 0, 0) : this._nodeState(j.id).pos));
      }
      for (const s of this.supports) s.moving.position.copy(at.copy(v3(this._nodeState(s.id).pos)));
      this.loads.forEach((update) => update(this._loadFraction()));
      this._updateDiagrams();
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this._updateLabels();
    this.changed = false; this.dirty = false;
  }
}
