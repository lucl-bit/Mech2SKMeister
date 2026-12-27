/* Räumlicher Stabwerkslöser für die 3D-Ansicht (Balkenelemente, 6 FHG je Knoten).
 *
 * Koordinaten wie im Kurs: x rechts, y unten, z in die Ebene. Schnittgrössen in
 * Kurs-Konvention am positiven Schnittufer, bezogen auf die lokalen Stabachsen:
 *   N Zug positiv, Qy/Qz in +y/+z, T/My/Mz um +x/+y/+z.
 * Für ebene Systeme gilt damit Q = Qy und M = Mz (= -M des ebenen FEM-Lösers).
 *
 * Anders als solver_frame.js liefert dieser Löser auch die Verschiebungen,
 * und zwar an jeder Stelle des Stabs (exakte Biegelinie, keine Näherung).
 */
(function (root, factory) {
  const linalg = root.SKLinalg || (typeof require !== 'undefined' ? require('./solver_linalg.js') : null);
  if (!linalg) throw new Error('solver_space.js braucht solver_linalg.js');
  const api = factory(linalg);
  root.SKSpace = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (L) {
  'use strict';

  const DEFAULT_STIFFNESS = { EA: 1000, EIy: 1, EIz: 1, GIt: 0.8 };

  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => Math.hypot(a[0], a[1], a[2]);

  /* Lokale Achsen: ex längs des Stabs, ey in der Zeichenebene, ez = ex × ey. */
  function barAxes(p1, p2) {
    const d = [p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]];
    const len = norm(d);
    if (len < 1e-9) throw new Error('Stab hat keine Länge');
    const ex = d.map((v) => v / len);
    let ey = cross([0, 0, 1], ex);
    const n = norm(ey);
    ey = n > 1e-9 ? ey.map((v) => v / n) : [0, 1, 0];
    return { ex, ey, ez: cross(ex, ey), len };
  }

  /* Gleiche Regel wie DrawUtils.isCanonicalDir: Stäbe laufen in +x, senkrechte
   * nach unten, damit Q und M nicht von der Eingabereihenfolge abhängen. */
  function isCanonical(p1, p2) {
    for (let i = 0; i < 3; i += 1) {
      const d = p2[i] - p1[i];
      if (Math.abs(d) > 1e-9) return d > 0;
    }
    return true;
  }

  function localStiffness(len, s) {
    const k = L.zeros(12, 12);
    const set = (i, j, v) => { k[i][j] = v; k[j][i] = v; };
    const axial = (i, j, v) => { set(i, i, v); set(j, j, v); set(i, j, -v); };
    axial(0, 6, s.EA / len);
    axial(3, 9, s.GIt / len);
    // Biegung: v mit θz (EIz) und w mit θy (EIy, umgekehrter Drehsinn)
    const bend = (EI, u1, r1, u2, r2, sg) => {
      const a = 12 * EI / len ** 3; const b = sg * 6 * EI / len ** 2;
      set(u1, u1, a); set(u2, u2, a); set(u1, u2, -a);
      set(u1, r1, b); set(u1, r2, b); set(u2, r1, -b); set(u2, r2, -b);
      set(r1, r1, 4 * EI / len); set(r2, r2, 4 * EI / len); set(r1, r2, 2 * EI / len);
    };
    bend(s.EIz, 1, 5, 7, 11, 1);
    bend(s.EIy, 2, 4, 8, 10, -1);
    return k;
  }

  /* model: {
   *   nodes:    { id: [x, y, z] },
   *   bars:     [{ id, from, to }],
   *   supports: { id: 'pin' | 'roller_x' | 'roller_y' | 'fixed' },
   *   welds:    [id]        biegesteife Knoten; die übrigen sind Gelenke
   *   releases: [{ bar, node }]  gelenkiges Stabende an einem biegesteifen Knoten
   *   loads:    [{ node, f: [x, y, z], m: [x, y, z] }],
   *   dist:     [{ bar, q }]  lokal +y, bezogen auf from→to
   *   spatial:  true        räumlich; sonst eben in x-y
   *   stiffness: { EA, EIy, EIz, GIt }
   * } */
  function solveSpace(model) {
    const stiff = { ...DEFAULT_STIFFNESS, ...(model.stiffness || {}) };
    const welds = new Set(model.welds || []);
    const ids = Object.keys(model.nodes);
    const index = new Map(ids.map((id, i) => [id, i]));
    const degree = Object.fromEntries(ids.map((id) => [id, 0]));

    const bars = model.bars.map((b) => {
      const flip = !isCanonical(model.nodes[b.from], model.nodes[b.to]);
      const from = flip ? b.to : b.from; const to = flip ? b.from : b.to;
      const q = (model.dist || []).filter((d) => d.bar === b.id).reduce((s, d) => s + d.q, 0);
      degree[from] += 1; degree[to] += 1;
      return { id: b.id, from, to, q: flip ? -q : q, ...barAxes(model.nodes[from], model.nodes[to]) };
    });
    for (const d of model.dist || []) {
      if (!bars.some((b) => b.id === d.bar)) throw new Error(`Unbekannter Stab in Streckenlast: ${d.bar}`);
    }

    const isHinge = (id) => !welds.has(id) && degree[id] > 1;
    const released = new Set((model.releases || []).map((r) => JSON.stringify([r.bar, r.node])));
    const isReleased = (barId, id) => released.has(JSON.stringify([barId, id]));
    if (model.spatial && (released.size || ids.some(isHinge))) throw new Error('Gelenke gibt es nur in ebenen Systemen');

    // An Gelenken bekommt jedes Stabende seinen eigenen Drehwinkel um z.
    let nDof = 6 * ids.length;
    const orphan = new Set();
    for (const b of bars) {
      b.dofs = [b.from, b.to].flatMap((id) => {
        const base = 6 * index.get(id);
        const d = [0, 1, 2, 3, 4, 5].map((k) => base + k);
        if (isHinge(id)) orphan.add(d[5]);
        if (isHinge(id) || isReleased(b.id, id)) { d[5] = nDof; nDof += 1; }
        return d;
      });
    }

    const K = L.zeros(nDof, nDof);
    const F = new Float64Array(nDof);
    for (const b of bars) {
      const R = [b.ex, b.ey, b.ez];
      const T = L.zeros(12, 12);
      for (let n = 0; n < 4; n += 1) {
        for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) T[3 * n + i][3 * n + j] = R[i][j];
      }
      b.T = T;
      b.k = localStiffness(b.len, stiff);
      b.fef = new Float64Array(12);
      b.fef[1] = b.q * b.len / 2; b.fef[7] = b.fef[1];
      b.fef[5] = b.q * b.len ** 2 / 12; b.fef[11] = -b.fef[5];
      const Tt = L.transpose(T);
      const kg = L.matMul(L.matMul(Tt, b.k), T);
      const fg = L.matVec(Tt, b.fef);
      for (let i = 0; i < 12; i += 1) {
        F[b.dofs[i]] += fg[i];
        for (let j = 0; j < 12; j += 1) K[b.dofs[i]][b.dofs[j]] += kg[i][j];
      }
    }

    for (const ld of model.loads || []) {
      const base = 6 * index.get(ld.node);
      const f = ld.f || [0, 0, 0]; const m = ld.m || [0, 0, 0];
      if (isHinge(ld.node) && norm(m) > 0) throw new Error(`Moment am Gelenk ${ld.node} ist nicht eindeutig`);
      for (let k = 0; k < 3; k += 1) { F[base + k] += f[k]; F[base + 3 + k] += m[k]; }
    }

    const HELD = { pin: [0, 1, 2], roller_x: [0], roller: [1], roller_y: [1], fixed: [0, 1, 2, 3, 4, 5] };
    const held = new Set(orphan);
    for (const [id, type] of Object.entries(model.supports)) {
      if (!HELD[type]) throw new Error(`Unbekanntes Lager: ${type}`);
      HELD[type].forEach((k) => held.add(6 * index.get(id) + k));
    }
    // Ebene Systeme bleiben in ihrer Ebene.
    if (!model.spatial) ids.forEach((id, i) => [2, 3, 4].forEach((k) => held.add(6 * i + k)));

    const free = [];
    for (let i = 0; i < nDof; i += 1) if (!held.has(i)) free.push(i);
    const sol = L.solveLinearSystem(L.submatrix(K, free), free.map((i) => F[i]));
    const d = new Float64Array(nDof);
    free.forEach((dof, i) => { d[dof] = sol[i]; });

    // Rundung kann ein verschiebliches System lösbar aussehen lassen; dann
    // stimmt aber das Gleichgewicht der freien Freiheitsgrade nicht mehr.
    const Kd = L.matVec(K, d);
    const scale = Math.max(...F.map(Math.abs), 1e-12);
    if (free.some((i) => !(Math.abs(Kd[i] - F[i]) < 1e-5 * scale))) {
      throw new Error('Das System ist verschieblich. Prüfe Lager und Stäbe.');
    }

    for (const b of bars) {
      b.u = L.matVec(b.T, b.dofs.map((dof) => d[dof]));
      const f = L.matVec(b.k, b.u);
      b.f = Array.from(f, (v, i) => v - b.fef[i]);
      b.stiff = stiff;
    }

    const reactions = {};
    for (const [id, type] of Object.entries(model.supports)) {
      const base = 6 * index.get(id);
      const r = [0, 0, 0, 0, 0, 0];
      HELD[type].forEach((k) => { if (!orphan.has(base + k)) r[k] = Kd[base + k] - F[base + k]; });
      reactions[id] = { f: r.slice(0, 3), m: r.slice(3) };
    }
    const displacements = {};
    ids.forEach((id, i) => { displacements[id] = Array.from(d.slice(6 * i, 6 * i + 3)); });
    return { bars, reactions, displacements, isHinge, isReleased };
  }

  /* Schnittgrössen an der Stelle x (0…len), linkes Schnittufer. */
  function forcesAt(b, x) {
    const t = x / b.len;
    const lerp = (i) => -b.f[i] * (1 - t) + b.f[i + 6] * t;
    return {
      N: lerp(0), Qy: lerp(1), Qz: lerp(2), T: lerp(3), My: lerp(4),
      Mz: lerp(5) - b.q * x * (b.len - x) / 2,
    };
  }

  /* Verschiebung u und Verdrehung r (lokale Achsen) an der Stelle x. */
  function displacementAt(b, x) {
    const l = b.len; const t = x / l; const u = b.u;
    const h1 = 1 - 3 * t * t + 2 * t ** 3; const h2 = l * (t - 2 * t * t + t ** 3);
    const h3 = 3 * t * t - 2 * t ** 3; const h4 = l * (t ** 3 - t * t);
    const d1 = (6 * t * t - 6 * t) / l; const d2 = 1 - 4 * t + 3 * t * t;
    const d4 = 3 * t * t - 2 * t;
    const c = b.q / (24 * b.stiff.EIz);
    return {
      u: [
        u[0] * (1 - t) + u[6] * t,
        h1 * u[1] + h2 * u[5] + h3 * u[7] + h4 * u[11] + c * x * x * (l - x) ** 2,
        h1 * u[2] - h2 * u[4] + h3 * u[8] - h4 * u[10],
      ],
      r: [
        u[3] * (1 - t) + u[9] * t,
        -(d1 * u[2] - d2 * u[4] - d1 * u[8] - d4 * u[10]),
        d1 * u[1] + d2 * u[5] - d1 * u[7] + d4 * u[11] + c * 2 * x * (l - x) * (l - 2 * x),
      ],
    };
  }

  /* Knicklast und Knickform eines Druckstabs (EI, Länge len) aus dem
   * Eigenwertproblem K·φ = P·Kg·φ, inverse Iteration.
   * held: { bottom: [w, φ], top: [w, φ] } — true = festgehalten. */
  function buckling(EI, len, held, n = 16) {
    const h = len / n; const size = 2 * (n + 1);
    const K = L.zeros(size, size); const G = L.zeros(size, size);
    const a = EI / h ** 3; const g = 1 / (30 * h);
    const ke = [[12, 6 * h, -12, 6 * h], [6 * h, 4 * h * h, -6 * h, 2 * h * h],
      [-12, -6 * h, 12, -6 * h], [6 * h, 2 * h * h, -6 * h, 4 * h * h]];
    const ge = [[36, 3 * h, -36, 3 * h], [3 * h, 4 * h * h, -3 * h, -h * h],
      [-36, -3 * h, 36, -3 * h], [3 * h, -h * h, -3 * h, 4 * h * h]];
    for (let e = 0; e < n; e += 1) {
      for (let i = 0; i < 4; i += 1) {
        for (let j = 0; j < 4; j += 1) {
          K[2 * e + i][2 * e + j] += a * ke[i][j];
          G[2 * e + i][2 * e + j] += g * ge[i][j];
        }
      }
    }
    const fixed = [held.bottom[0], held.bottom[1]];
    const free = [];
    for (let i = 0; i < size; i += 1) {
      const isHeld = i < 2 ? fixed[i] : (i >= size - 2 ? held.top[i - size + 2] : false);
      if (!isHeld) free.push(i);
    }
    const Kf = L.submatrix(K, free); const Gf = L.submatrix(G, free);
    let v = free.map((_, i) => 1 + 0.3 * Math.sin(i * 1.7));
    let P = 0;
    for (let it = 0; it < 40; it += 1) {
      const next = L.solveLinearSystem(Kf, Array.from(L.matVec(Gf, v)));
      const big = next.reduce((m, x) => (Math.abs(x) > Math.abs(m) ? x : m), 0);
      v = next.map((x) => x / big);
      P = 1 / big;
    }
    // Rayleigh-Quotient: genauer als der letzte Iterationsfaktor
    const dot = (x, y) => x.reduce((s, xi, i) => s + xi * y[i], 0);
    P = dot(v, L.matVec(Kf, v)) / dot(v, L.matVec(Gf, v));
    const full = new Float64Array(size);
    free.forEach((dof, i) => { full[dof] = v[i]; });
    let max = 0;
    for (let i = 0; i <= n; i += 1) if (Math.abs(full[2 * i]) > Math.abs(max)) max = full[2 * i];
    const mode = Array.from(full, (x) => x / max);

    /* Auslenkung w, Neigung w' und Krümmung w'' bei x, normiert auf max |w| ≈ 1 */
    function shape(x) {
      const e = Math.min(n - 1, Math.max(0, Math.floor(x / h)));
      const t = (x - e * h) / h; const m = mode.slice(2 * e, 2 * e + 4);
      return {
        w: (1 - 3 * t * t + 2 * t ** 3) * m[0] + h * (t - 2 * t * t + t ** 3) * m[1]
          + (3 * t * t - 2 * t ** 3) * m[2] + h * (t ** 3 - t * t) * m[3],
        dw: (6 * t * t - 6 * t) / h * (m[0] - m[2]) + (1 - 4 * t + 3 * t * t) * m[1] + (3 * t * t - 2 * t) * m[3],
        ddw: (12 * t - 6) / h ** 2 * (m[0] - m[2]) + (6 * t - 4) / h * m[1] + (6 * t - 2) / h * m[3],
      };
    }
    return { P, shape };
  }

  return { solveSpace, forcesAt, displacementAt, buckling, barAxes, DEFAULT_STIFFNESS };
});
