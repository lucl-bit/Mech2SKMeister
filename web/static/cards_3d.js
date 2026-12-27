/* Testkarten für die 3D-Ansicht: Systeme mit bekannter Lösung.
 *
 * Jede Karte beschreibt ein System für solver_space.js und liefert Kontrollen:
 * links das Ergebnis des 3D-Lösers, rechts die Handformel oder der Wert des
 * bestehenden 2D-Lösers. Dieselben Kontrollen laufen im Browser (Tabelle neben
 * der Animation) und unter node --test (tests_static/space3d.test.js).
 *
 * Einheiten: F, q, EI = 1, Längen in l. Reine Mechanik, kein GUI-Code.
 */
(function (root, factory) {
  const need = (name, file) => root[name] || (typeof require !== 'undefined' ? require(file) : null);
  const api = factory(
    need('SKSpace', './solver_space.js'),
    need('SKFrame', './solver_frame.js'),
    need('SKTruss', './solver_truss.js'),
  );
  root.Cards3D = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Space, Frame, Truss) {
  'use strict';

  const { solveSpace, forcesAt, displacementAt, buckling } = Space;
  const STIFF = { EA: 1e6, EIy: 1, EIz: 1, GIt: 0.8 }; // praktisch dehnstarr
  const DOWN = [0, 1, 0];

  const bar = (sol, id) => sol.bars.find((b) => b.id === id);
  const at = (sol, id, t) => { const b = bar(sol, id); return forcesAt(b, t * b.len); };
  const check = (label, formula, got, want, size = 1) => ({
    label, formula, got, want, ok: Math.abs(got - want) <= 1e-4 * Math.max(1, size, Math.abs(want)),
  });

  const CARDS = [
    {
      id: 'einfeldtraeger',
      title: 'Einfeldträger mit Mittellast',
      look: 'Der Balken hängt durch. Oben wird er gestaucht, unten gezogen, und das Loslager rollt frei mit.',
      model: {
        nodes: { A: [0, 0, 0], B: [2, 0, 0], C: [4, 0, 0] },
        bars: [{ id: 'AB', from: 'A', to: 'B' }, { id: 'BC', from: 'B', to: 'C' }],
        supports: { A: 'pin', C: 'roller_y' }, welds: ['B'], stiffness: STIFF,
        loads: [{ node: 'B', f: DOWN, label: 'F' }],
      },
      checks: (s) => [
        check('Auflagerkraft in A', 'F/2', -s.reactions.A.f[1], 1 / 2),
        check('|M| in Feldmitte', 'F·L/4', Math.abs(at(s, 'AB', 1).Mz), 4 / 4),
        check('Durchbiegung Mitte', 'F·L³/(48·EI)', s.displacements.B[1], 4 ** 3 / 48),
      ],
    },
    {
      id: 'kragarm',
      title: 'Kragarm mit Endlast',
      look: 'An der Wand bleibt der Balken waagrecht. Dort ist die Spannung am grössten, am freien Ende ist sie null.',
      model: {
        nodes: { A: [0, 0, 0], B: [3, 0, 0] }, bars: [{ id: 'AB', from: 'A', to: 'B' }],
        supports: { A: 'fixed' }, stiffness: STIFF, loads: [{ node: 'B', f: DOWN, label: 'F' }],
      },
      checks: (s) => {
        const b = bar(s, 'AB');
        return [
          check('Einspannmoment M', '+F·L', at(s, 'AB', 0).Mz, 3),
          check('Durchbiegung Ende', 'F·L³/(3·EI)', s.displacements.B[1], 3 ** 3 / 3),
          check('Neigung am Ende', 'F·L²/(2·EI)', displacementAt(b, b.len).r[2], 3 ** 2 / 2),
        ];
      },
    },
    {
      id: 'streckenlast',
      title: 'Statisch unbestimmter Träger',
      look: 'Eingespannt und zusätzlich gestützt: Die Krümmung wechselt das Vorzeichen, und genau dort ist M null.',
      model: {
        nodes: { B: [0, 0, 0], C: [4, 0, 0] }, bars: [{ id: 'BC', from: 'B', to: 'C' }],
        supports: { B: 'fixed', C: 'roller_y' }, stiffness: STIFF, dist: [{ bar: 'BC', q: 1, label: 'q' }],
      },
      checks: (s) => [
        check('Auflagerkraft in C', '3·q·L/8', -s.reactions.C.f[1], 3 * 4 / 8),
        check('Einspannmoment M', '+q·L²/8', at(s, 'BC', 0).Mz, 16 / 8),
        check('M bei 5/8 der Länge', '−9·q·L²/128', at(s, 'BC', 5 / 8).Mz, -9 * 16 / 128),
        check('M bei L/4', '0', at(s, 'BC', 1 / 4).Mz, 0),
      ],
    },
    {
      id: 'gelenktraeger',
      title: 'Gelenkträger',
      look: 'Am Gelenk G knickt die Biegelinie ab, weil dort kein Moment übertragen wird.',
      model: {
        nodes: { A: [0, 0, 0], G: [2, 0, 0], P: [3.5, 0, 0], C: [5, 0, 0] },
        bars: [{ id: 'AG', from: 'A', to: 'G' }, { id: 'GP', from: 'G', to: 'P' }, { id: 'PC', from: 'P', to: 'C' }],
        supports: { A: 'fixed', C: 'roller_y' }, welds: ['P'], stiffness: STIFF,
        loads: [{ node: 'P', f: DOWN, label: 'F' }],
      },
      checks: (s) => [
        check('M im Gelenk G', '0', at(s, 'AG', 1).Mz, 0),
        check('Einspannmoment M', '+(F/2)·a', at(s, 'AG', 0).Mz, 1),
        check('M unter der Last', '−(F/2)·b', at(s, 'GP', 1).Mz, -0.75),
        check('Absenkung von G', '(F/2)·a³/(3·EI)', s.displacements.G[1], 0.5 * 8 / 3),
      ],
    },
    {
      id: 'winkelrahmen',
      title: 'Biegesteifer Winkelrahmen',
      look: 'Die geschweisste Ecke dreht sich, bleibt aber rechtwinklig. Die Stütze biegt sich deshalb mit.',
      model: {
        nodes: { A: [0, 2, 0], B: [0, 0, 0], C: [2.5, 0, 0] },
        bars: [{ id: 'AB', from: 'A', to: 'B' }, { id: 'BC', from: 'B', to: 'C' }],
        supports: { A: 'fixed' }, welds: ['B'], stiffness: STIFF, loads: [{ node: 'C', f: DOWN, label: 'F' }],
      },
      checks: (s) => [
        check('N in der Stütze', '−F', at(s, 'AB', 0.5).N, -1),
        check('|M| in der Stütze', 'F·b', Math.abs(at(s, 'AB', 0.5).Mz), 2.5),
        check('Absenkung von C', 'F·(b³/3 + b²·h)/EI', s.displacements.C[1], 2.5 ** 3 / 3 + 2.5 ** 2 * 2),
        check('Auslenkung von C', 'F·b·h²/(2·EI)', s.displacements.C[0], 2.5 * 4 / 2),
      ],
    },
    {
      id: 'fachwerk',
      title: 'Fachwerk',
      look: 'Alle Stäbe bleiben gerade, sie werden nur länger oder kürzer. Grün ist Zug, orange ist Druck.',
      show: 'N', color: 'force', ribbon: false,
      model: {
        nodes: { A: [0, 0, 0], B: [2, 0, 0], C: [4, 0, 0], D: [1, -1, 0], E: [3, -1, 0] },
        bars: [['A', 'B'], ['B', 'C'], ['A', 'D'], ['D', 'B'], ['B', 'E'], ['E', 'C'], ['D', 'E']]
          .map(([from, to]) => ({ id: from + to, from, to })),
        supports: { A: 'pin', C: 'roller_y' }, stiffness: { EA: 1, EIy: 1, EIz: 1, GIt: 0.8 },
        loads: [{ node: 'B', f: DOWN, label: 'F' }],
      },
      checks: (s, model) => {
        const t = Truss.solveTruss({
          joints: Object.entries(model.nodes).map(([id, p]) => ({ joint_id: id, x: p[0], y: p[1] })),
          bars: model.bars.map((b) => ({ bar_id: b.id, start_id: b.from, end_id: b.to })),
          supports: Object.entries(model.supports).map(([id, type]) => ({ joint_id: id, support_type: type.replace('_y', '') })),
          loads: model.loads.map((l) => ({ joint_id: l.node, fx: l.f[0], fy: l.f[1] })),
        }).bar_forces;
        const worst = Math.max(...model.bars.map((b) => Math.abs(at(s, b.id, 0.5).N - t[b.id])));
        return [
          check('Obergurt DE', '−F·L/(4·h)', at(s, 'DE', 0.5).N, -1),
          check('Untergurt AB', '+F/2', at(s, 'AB', 0.5).N, 0.5),
          check('Absenkung von B', 'Σ N·n·L/(EA)', s.displacements.B[1], 3 + 2 * Math.SQRT2),
          check('Grösste Abweichung zum Fachwerk-Löser', '0', worst, 0),
        ];
      },
    },
    {
      id: 'torsion',
      title: 'Torsion einer Welle',
      look: 'Die Querschnitte bleiben eben und drehen sich gegeneinander. Die Mantellinien werden zu Schraubenlinien.',
      show: 'T', color: 'tau', cut: 0.5, section: { round: 0.34 },
      model: {
        nodes: { A: [0, 0, 0], B: [3, 0, 0] }, bars: [{ id: 'AB', from: 'A', to: 'B' }],
        supports: { A: 'fixed' }, spatial: true, stiffness: { ...STIFF, GIt: 1 },
        loads: [{ node: 'B', m: [1, 0, 0], label: 'M_T' }],
      },
      checks: (s) => {
        const b = bar(s, 'AB');
        return [
          check('Torsionsmoment T', '+M_T', at(s, 'AB', 0.5).T, 1),
          check('Verdrehung am Ende', 'M_T·L/GI_T', displacementAt(b, b.len).r[0], 3),
          check('Verdrehung in der Mitte', 'M_T·L/(2·GI_T)', displacementAt(b, b.len / 2).r[0], 1.5),
        ];
      },
    },
    {
      id: 'raeumlich',
      title: 'Räumlicher Kragarm',
      look: 'Die Kraft am Ausleger biegt den langen Arm und verdreht ihn zugleich. In 2D wäre das nicht zu sehen.',
      show: 'T', section: { round: 0.16 },
      model: {
        nodes: { A: [0, 0, 0], B: [2.5, 0, 0], C: [2.5, 0, -1.5] },
        bars: [{ id: 'AB', from: 'A', to: 'B' }, { id: 'BC', from: 'B', to: 'C' }],
        supports: { A: 'fixed' }, welds: ['B'], spatial: true, stiffness: STIFF,
        loads: [{ node: 'C', f: DOWN, label: 'F' }],
      },
      checks: (s) => [
        check('Torsion |T| in AB', 'F·b', Math.abs(at(s, 'AB', 0.5).T), 1.5),
        check('Einspannmoment |M|', 'F·a', Math.abs(at(s, 'AB', 0).Mz), 2.5),
        check('Torsion in BC', '0', at(s, 'BC', 0.5).T, 0),
        check('Absenkung von C', 'F·(a³+b³)/(3·EI) + F·a·b²/GI_T', s.displacements.C[1],
          (2.5 ** 3 + 1.5 ** 3) / 3 + 2.5 * 1.5 ** 2 / 0.8),
      ],
    },
    {
      id: 'schiefe-biegung',
      title: 'Schiefe Biegung',
      look: 'Die Kraft zieht unter 45°, der Balken weicht aber vor allem in seine schwache Richtung aus.',
      cut: 0.35, section: { b: 0.24, h: 0.48 },
      model: {
        nodes: { A: [0, 0, 0], B: [3, 0, 0] }, bars: [{ id: 'AB', from: 'A', to: 'B' }],
        supports: { A: 'fixed' }, spatial: true, stiffness: { ...STIFF, EIz: 1, EIy: 0.25 },
        loads: [{ node: 'B', f: [0, Math.SQRT1_2, -Math.SQRT1_2], label: 'F' }],
      },
      checks: (s) => {
        const [, v, w] = s.displacements.B;
        return [
          check('Auslenkung in y', 'F_y·L³/(3·EI_z)', v, Math.SQRT1_2 * 27 / 3),
          check('Auslenkung in z', 'F_z·L³/(3·EI_y)', w, -Math.SQRT1_2 * 27 / 3 / 0.25),
          check('Richtung der Auslenkung', 'arctan(I_z/I_y) in °', Math.atan2(-w, v) * 180 / Math.PI, Math.atan(4) * 180 / Math.PI),
        ];
      },
    },
    {
      id: 'knicken',
      title: 'Die vier Eulerfälle',
      look: 'Vier gleiche Stäbe unter derselben, langsam steigenden Kraft. Je besser sie gehalten sind, desto später knicken sie aus.',
      euler: true,
      checks: (s) => s.columns.map((c) => check(`Fall ${c.name}: F_krit`, `π²·EI/(${c.beta}·L)²`, c.P,
        (Math.PI / (c.betaExact * s.length)) ** 2)),
    },
  ];

  const EULER = [
    { name: '1', beta: '2', betaExact: 2, bottom: [true, true], top: [false, false], feet: ['fixed', null] },
    { name: '2', beta: '1', betaExact: 1, bottom: [true, false], top: [true, false], feet: ['pin', 'roller_x'] },
    { name: '3', beta: '0.699', betaExact: Math.PI / 4.493409458, bottom: [true, true], top: [true, false], feet: ['fixed', 'roller_x'] },
    { name: '4', beta: '0.5', betaExact: 0.5, bottom: [true, true], top: [true, true], feet: ['fixed', 'guide'] },
  ];

  /* Löst eine Karte. Ergebnis für die Szene: Stäbe mit Verlauf, dazu Kontrollen. */
  function solveCard(card) {
    if (card.euler) {
      const length = 3;
      const columns = EULER.map((c) => ({ ...c, ...buckling(1, length, c, 32) }));
      const sol = { length, columns };
      return { sol, checks: card.checks(sol) };
    }
    const sol = solveSpace(card.model);
    return { sol, checks: card.checks(sol, card.model) };
  }

  /* Prüfungsaufgabe aus der Datenbank → 3D-Karte. Last-Umrechnung wie in
   * tools/build_static.py (fixture_to_payload). */
  function cardFromFixture(fix) {
    const loads = []; const dist = [];
    for (const ld of fix.loads || []) {
      const label = ld.label || '';
      if (ld.kind === 'point') loads.push({ node: ld.node, f: [Number(ld.fx) || 0, Number(ld.fy) || 0, 0], label, pull: ld.pull });
      else if (ld.kind === 'moment') loads.push({ node: ld.node, m: [0, 0, Number(ld.mz) || 0], label });
      else if (ld.kind === 'z') loads.push({ node: ld.node, f: [0, (ld.direction === 'into' ? 1 : -1) * (Number(ld.fz) || 1), 0], label });
      else if (ld.kind === 'distributed') dist.push({ bar: ld.bar, q: Number(ld.q) || 1, label });
    }
    const model = {
      nodes: Object.fromEntries(Object.entries(fix.nodes).map(([id, n]) => [id, [Number(n.x), Number(n.y), 0]])),
      bars: fix.bars.map((b) => ({ id: b.id, from: b.from, to: b.to })),
      supports: { ...(fix.supports || {}) }, welds: [...(fix.welds || [])], loads, dist,
      releases: (fix.releases || []).map((r) => ({ bar: r.bar, node: r.node })), wallSide: fix.wallSide || {},
    };
    return { id: fix.id, title: fix.title, source: fix.source || '', look: fix.description || '', model, checks: compareWithFrame };
  }

  /* Kontrolle ohne Handformel: 2D-Löser der Webapp und Gleichgewicht. */
  function compareWithFrame(sol, model) {
    const frame = Frame.solveFrame(
      Object.entries(model.nodes).map(([id, p]) => ({ joint_id: id, x: p[0], y: p[1] })),
      sol.bars.map((b) => ({ bar_id: b.id, start_id: b.from, end_id: b.to })),
      Object.entries(model.supports).map(([id, type]) => ({ joint_id: id, support_type: type })),
      model.loads.map((l) => ({ joint_id: l.node, fx: (l.f || [0])[0], fy: (l.f || [0, 0])[1], mz: (l.m || [0, 0, 0])[2] })),
      new Set(model.welds), sol.bars.filter((b) => b.q).map((b) => ({ bar_id: b.id, q: b.q })),
      model.releases.map((r) => ({ bar_id: r.bar, joint_id: r.node })),
    ).bar_forces;
    const worst = { N: 0, Q: 0, M: 0 };
    for (const b of sol.bars) {
      const ref = frame[b.id];
      for (const [end, x] of [['start', 0], ['end', b.len]]) {
        const f = forcesAt(b, x);
        worst.N = Math.max(worst.N, Math.abs(f.N - ref[`N_${end}`]));
        worst.Q = Math.max(worst.Q, Math.abs(f.Qy - ref[`Q_${end}`]));
        worst.M = Math.max(worst.M, Math.abs(f.Mz + ref[`M_${end}`])); // M_kurs = −M_fem
      }
    }
    return [
      check('N: grösste Abweichung zum 2D-Löser', '0', worst.N, 0),
      check('Q: grösste Abweichung zum 2D-Löser', '0', worst.Q, 0),
      check('M: grösste Abweichung zum 2D-Löser', '0', worst.M, 0),
      ...equilibrium(sol, model),
    ];
  }

  /* Summe aller Lasten und Lagerkräfte, unabhängig vom Lösungsweg. */
  function equilibrium(sol, model) {
    const sum = [0, 0, 0, 0, 0, 0]; let size = 1;
    const add = (p, f, m) => {
      const lever = [p[1] * f[2] - p[2] * f[1], p[2] * f[0] - p[0] * f[2], p[0] * f[1] - p[1] * f[0]];
      for (let i = 0; i < 3; i += 1) { sum[i] += f[i]; sum[3 + i] += lever[i] + m[i]; }
      size = Math.max(size, ...f.map(Math.abs), ...lever.map(Math.abs));
    };
    for (const l of model.loads) add(model.nodes[l.node], l.f || [0, 0, 0], l.m || [0, 0, 0]);
    for (const b of sol.bars) {
      const p = model.nodes[b.from].map((v, i) => v + b.ex[i] * b.len / 2);
      add(p, b.ey.map((v) => v * b.q * b.len), [0, 0, 0]);
    }
    for (const [id, r] of Object.entries(sol.reactions)) add(model.nodes[id], r.f, r.m);
    return [
      check('Gleichgewicht ΣF_x', '0', sum[0], 0, size),
      check('Gleichgewicht ΣF_y', '0', sum[1], 0, size),
      ...(model.spatial ? [check('Gleichgewicht ΣF_z', '0', sum[2], 0, size)] : []),
      check('Gleichgewicht ΣM', '0', model.spatial ? Math.hypot(...sum.slice(3)) : sum[5], 0, size),
    ];
  }

  /* Eigenes Modell aus dem Builder. Lasten ⊗/⊙ wirken hier wirklich aus der
   * Ebene; der Builder selbst rechnet sie als senkrechte Last in der Ebene. */
  function cardFromBuilder(b) {
    const name = (id) => String(id);
    const used = new Set(b.members.flatMap((m) => [m.start_id, m.end_id]));
    if (!used.size) throw new Error('Baue zuerst ein System aus Stäben.');
    const zLoads = Object.values(b.loadsZ);
    const planeLoads = Object.values(b.loads).filter((l) => l.fx || l.fy);
    const moments = ((b._passthrough && b._passthrough.loads) || []).filter((l) => l.kind === 'moment');
    const dist = Object.values(b.distributedLoads);
    if (!planeLoads.length && !zLoads.length && !dist.length && !moments.length) throw new Error('Setze zuerst eine Last.');
    if ([...planeLoads, ...zLoads].some((l) => !used.has(l.node_id))) throw new Error('Eine Last hängt an einem Knoten ohne Stab.');
    const supports = Object.entries(b.supports).filter(([id]) => used.has(Number(id)));
    if (!supports.length) throw new Error('Setze zuerst ein Lager.');

    const nodes = b.nodes.filter((n) => used.has(n.node_id));
    const left = Math.min(...nodes.map((n) => n.x)); const top = Math.min(...nodes.map((n) => n.y));
    const barName = new Map(b.members.map((m) => [m.bar_id, `${m.start_id}–${m.end_id}`]));
    const byLabel = (label) => {
      const hit = Object.entries(b._labelByNodeId || {}).find(([, l]) => l === label);
      return hit ? hit[0] : label;
    };
    const amount = (v) => String(Math.round(v * 100) / 100);
    const spatial = zLoads.length > 0;
    const degree = (id) => b.members.filter((m) => m.start_id === id || m.end_id === id).length;
    if (spatial && (nodes.some((n) => degree(n.node_id) > 1 && !b.welds.has(n.node_id)) || (b.releases || []).length)) {
      throw new Error('Lasten aus der Ebene (⊗/⊙) gehen in 3D nur, wenn alle Knoten verschweisst sind.');
    }
    const model = {
      nodes: Object.fromEntries(nodes.map((n) => [name(n.node_id), [(n.x - left) / b.SNAP, (n.y - top) / b.SNAP, 0]])),
      bars: b.members.map((m) => ({ id: barName.get(m.bar_id), from: name(m.start_id), to: name(m.end_id) })),
      supports: Object.fromEntries(supports), welds: [...b.welds].filter((id) => used.has(id)).map(name),
      releases: (b.releases || []).map((r) => ({ bar: barName.get(r.bar_id), node: name(r.joint_id) })),
      wallSide: {}, spatial,
      loads: [
        ...planeLoads.map((l) => ({ node: name(l.node_id), f: [l.fx, l.fy, 0], label: amount(Math.hypot(l.fx, l.fy)), pull: l.pull })),
        ...zLoads.map((l) => ({ node: name(l.node_id), f: [0, 0, (l.direction === 'into' ? 1 : -1) * l.fz], label: amount(l.fz) })),
        ...moments.map((l) => ({ node: byLabel(l.node), m: [0, 0, Number(l.mz) || 0], label: l.label || 'M' })),
      ],
      dist: dist.map((d) => ({ bar: barName.get(d.bar_id), q: d.q, label: `q = ${amount(Math.abs(d.q))}` })),
    };
    return {
      id: 'eigenes-modell', own: true, title: 'Dein Modell', model,
      look: spatial
        ? 'Lasten ⊗ und ⊙ wirken hier wirklich aus der Ebene. Der Builder rechnet sie vereinfacht in der Ebene, die Werte unterscheiden sich deshalb.'
        : 'Dein System aus dem Builder unter Last. Knotennummern und Schnittgrössen sind dieselben wie dort.',
      note: 'Längen in Rasterkästchen, Kräfte wie im Builder. Alle Stäbe haben denselben Querschnitt. Die Verformung ist zur Anschauung überhöht.',
      checks: spatial ? equilibrium : compareWithFrame,
    };
  }

  return { CARDS, solveCard, cardFromFixture, cardFromBuilder };
});
