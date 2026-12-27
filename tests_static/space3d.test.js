/* Prüft den räumlichen Löser und die 3D-Testkarten.
 *
 * Testkarten: gegen Handformeln. Prüfungsaufgaben: gegen den bestehenden
 * 2D-Löser und gegen das Gleichgewicht.   Aufruf: node --test tests_static/space3d.test.js
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const WEB = path.join(__dirname, '..', 'web');
const { CARDS, solveCard, cardFromFixture, cardFromBuilder } = require(path.join(WEB, 'static', 'cards_3d.js'));
const { solveSpace, forcesAt, displacementAt } = require(path.join(WEB, 'static', 'solver_space.js'));
const fixtures = JSON.parse(fs.readFileSync(path.join(WEB, 'data', 'fixtures.json'), 'utf8'));

for (const card of [...CARDS, ...fixtures.map(cardFromFixture)]) {
  test(`Karte ${card.id}`, () => {
    const { checks } = solveCard(card);
    assert.ok(checks.length >= 3, 'zu wenige Kontrollen');
    for (const c of checks) assert.ok(c.ok, `${c.label}: 3D ${c.got}, Soll ${c.want}`);
  });
}

const systems = [...CARDS.filter((c) => !c.euler), ...fixtures.map(cardFromFixture)];

/* Die gezeichnete Biegelinie muss zu den Schnittgrössen passen:
 * dθz/dx = Mz/EIz, dθy/dx = My/EIy, dφ/dx = T/GIt, du/dx = N/EA. */
test('Verformung und Schnittgrössen gehören zusammen', () => {
  for (const { id, model } of systems) {
    for (const b of solveSpace(model).bars) {
      const h = 1e-3 * b.len;
      for (const t of [0.2, 0.5, 0.8]) {
        const x = t * b.len; const f = forcesAt(b, x);
        const [p, m] = [displacementAt(b, x + h), displacementAt(b, x - h)];
        const slope = (key, i) => (p[key][i] - m[key][i]) / (2 * h);
        const close = (got, want, what) => assert.ok(Math.abs(got - want) < 1e-4 * Math.max(1, Math.abs(want)), `${id}/${b.id} ${what}: ${got} statt ${want}`);
        close(slope('r', 2), f.Mz / b.stiff.EIz, 'Krümmung um z');
        close(slope('r', 1), f.My / b.stiff.EIy, 'Krümmung um y');
        close(slope('r', 0), f.T / b.stiff.GIt, 'Verdrillung');
        close(slope('u', 0), f.N / b.stiff.EA, 'Dehnung');
        close(slope('u', 1), displacementAt(b, x).r[2], 'Neigung in y');
        close(-slope('u', 2), displacementAt(b, x).r[1], 'Neigung in z');
      }
    }
  }
});

test('Stäbe treffen sich auch verformt im Knoten', () => {
  for (const { id, model } of systems) {
    const sol = solveSpace(model);
    for (const b of sol.bars) {
      for (const [node, x] of [[b.from, 0], [b.to, b.len]]) {
        const { u } = displacementAt(b, x);
        for (let i = 0; i < 3; i += 1) {
          const global = b.ex[i] * u[0] + b.ey[i] * u[1] + b.ez[i] * u[2];
          assert.ok(Math.abs(global - sol.displacements[node][i]) < 1e-8, `${id}/${b.id} klafft an ${node}`);
        }
      }
    }
  }
});

test('Verschiebliches System wird abgelehnt statt gezeichnet', () => {
  assert.throws(() => solveSpace({
    nodes: { A: [0, 0, 0], B: [1, 0, 0] }, bars: [{ id: 'AB', from: 'A', to: 'B' }],
    supports: { A: 'roller_y', B: 'roller_y' }, loads: [{ node: 'B', f: [1, 0, 0] }],
  }), /singulär/);
});

/* ---- Modelle aus dem Builder ---- */

const builder = (patch) => ({
  SNAP: 24, nodes: [], members: [], supports: {}, welds: new Set(), loads: {}, loadsZ: {}, distributedLoads: {}, releases: [], ...patch,
});
const line = { // Kragarm 1–2, 4 Kästchen lang
  nodes: [{ node_id: 1, x: 240, y: 120 }, { node_id: 2, x: 336, y: 120 }],
  members: [{ bar_id: 1, start_id: 1, end_id: 2 }], supports: { 1: 'fixed' },
};

test('Builder: Beispiel-Fachwerk', () => {
  const card = cardFromBuilder(builder({
    nodes: [{ node_id: 1, x: 240, y: 480 }, { node_id: 2, x: 480, y: 240 }, { node_id: 3, x: 720, y: 480 }],
    members: [{ bar_id: 1, start_id: 1, end_id: 2 }, { bar_id: 2, start_id: 2, end_id: 3 }, { bar_id: 3, start_id: 1, end_id: 3 }],
    supports: { 1: 'pin', 3: 'roller' }, loads: { 2: { node_id: 2, fx: 0, fy: 10 } },
  }));
  const { sol, checks } = solveCard(card);
  assert.ok(checks.every((c) => c.ok), JSON.stringify(checks));
  assert.ok(Math.abs(forcesAt(sol.bars[2], 0).N - 5) < 1e-2, 'Zugband trägt F/2');
});

test('Builder: Last aus der Ebene biegt räumlich', () => {
  const { sol, checks } = solveCard(cardFromBuilder(builder({ ...line, loadsZ: { 2: { node_id: 2, fz: 3, direction: 'into' } } })));
  assert.ok(checks.every((c) => c.ok));
  assert.ok(Math.abs(sol.displacements['2'][2] - 3 * 4 ** 3 / 3) < 1e-6);
  assert.ok(Math.abs(sol.displacements['2'][1]) < 1e-9);
});

test('Builder: unfertige Modelle geben eine Meldung', () => {
  const load = { 2: { node_id: 2, fx: 0, fy: 1 } };
  const run = (patch) => () => solveCard(cardFromBuilder(builder(patch)));
  assert.throws(run({}), /Stäben/);
  assert.throws(run(line), /Last/);
  assert.throws(run({ ...line, supports: {}, loads: load }), /Lager/);
  assert.throws(run({ ...line, supports: { 1: 'pin' }, loads: load }), /singulär|verschieblich/);
});

test('Gelenkiges Stabende an biegesteifem Knoten überträgt kein Moment', () => {
  const sol = solveSpace({
    nodes: { A: [0, 0, 0], B: [2, 0, 0], C: [4, 0, 0], D: [2, 2, 0] },
    bars: [{ id: 'AB', from: 'A', to: 'B' }, { id: 'BC', from: 'B', to: 'C' }, { id: 'BD', from: 'B', to: 'D' }],
    supports: { A: 'fixed', D: 'fixed' }, welds: ['B'], releases: [{ bar: 'BD', node: 'B' }],
    loads: [{ node: 'C', f: [0, 1, 0] }],
  });
  const m = (id, end) => { const b = sol.bars.find((x) => x.id === id); return forcesAt(b, end * b.len).Mz; };
  assert.ok(Math.abs(m('BD', 0)) < 1e-9);
  assert.ok(Math.abs(m('AB', 1) - 2) < 1e-9 && Math.abs(m('BC', 0) - 2) < 1e-9, 'Durchlaufender Balken trägt F·2');
});
