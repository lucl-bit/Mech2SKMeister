'use strict';
/**
 * Unabhängiger Korrektheitsprüfer für das Inertia Lab.
 *
 * Referenz ist die gezeichnete Geometrie: Flächen und Trägheitsmomente werden
 * aus den Eckpunkten der Teile mit der Polygonformel berechnet und mit den
 * Formeln verglichen, die das Lab abfragt. Bei den Prüfungsaufgaben muss genau
 * eine der Original-Antworten stimmen, und zwar die erwartete.
 *
 * Ausführen: node tests_static/inertia_verify.js
 */

const vm = require('vm');
const fs = require('fs');
const path = require('path');

const window = {};
const context = vm.createContext({ window, Math, console });
const dir = path.join(__dirname, '..', 'web', 'static', 'inertia_lab');
for (const file of ['geometry.js', 'exam_tasks.js', 'tasks.js', 'fields.js']) {
  vm.runInContext(fs.readFileSync(path.join(dir, file), 'utf8'), context, { filename: file });
}
const { InertiaTasks, InertiaMath, InertiaCheck, generateInertiaChallenge } = window;

let failures = 0, checks = 0;
function check(ok, id, message, got, expected) {
  checks++;
  if (ok) return;
  failures++;
  console.error(`  FAIL [${id}] ${message}: erhalten ${got}, erwartet ${expected}`);
}
function near(a, b, tol) { return Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * (tol || 1e-6)); }

// ----- Referenz: Polygonformel -----

// Fläche, statisches Moment und zweites Moment um z = 0, unabhängig vom Umlaufsinn
function polygonMoments(verts) {
  let A = 0, S = 0, I = 0;
  verts.forEach(([y0, z0], i) => {
    const [y1, z1] = verts[(i + 1) % verts.length], cross = y0 * z1 - y1 * z0;
    A += cross / 2;
    S += cross * (z0 + z1) / 6;
    I += cross * (z0 * z0 + z0 * z1 + z1 * z1) / 12;
  });
  const sign = Math.sign(A);
  return { A: sign * A, S: sign * S, I: sign * I };
}

function reference(p) {
  if (p.type === 'circle') {
    const n = 20000;
    const pts = Array.from({ length: n }, (_, i) => [p.cy + p.r * Math.cos(2 * Math.PI * i / n), p.cz + p.r * Math.sin(2 * Math.PI * i / n)]);
    return Object.assign(polygonMoments(pts), { tol: 1e-6 });
  }
  const m = polygonMoments(InertiaMath.partVertices(p));
  if (p.type === 'strip') { // gezeichnete Dicke herausrechnen, dünnwandig
    const t = m.A / p.L;
    return { A: m.A / t, S: m.S / t, I: m.I / t, tol: 0.01 };
  }
  return Object.assign(m, { tol: p.type === 'lens' ? 0.01 : 1e-6 });
}

// ----- Eingaben lesen -----

for (const [text, value] of [
  ['0.25', 0.25], ['0,25', 0.25], ['1/4', 0.25], ['3*1^3/12', 0.25], ['3·1³/12', 0.25],
  ['-2^2', -4], ['2^-1', 0.5], ['(1+2)*3', 9], ['2-3-4', -5], ['π/4', Math.PI / 4], ['2(3+1)', 8], ['2pi', 2 * Math.PI],
  ['√3/8', Math.sqrt(3) / 8], ['5√3/24', 5 * Math.sqrt(3) / 24], ['wurzel(3)^3', Math.sqrt(27)], ['sqrt2', Math.SQRT2], ['3π/4', 0.75 * Math.PI],
  ['', NaN], ['abc', NaN], ['3*', NaN], ['(1', NaN], ['1..2', NaN], ['1/0', NaN], ['√', NaN], ['alert(1)', NaN],
]) {
  const got = InertiaCheck.parseExpr(text);
  check(Object.is(got, value) || near(got, value), 'Eingabe', `"${text}"`, got, value);
}

// ----- Aufgaben -----

function checkTask(task) {
  const id = task.id, refs = task.parts.map(reference);
  const sum = (key) => refs.reduce((s, r, i) => s + task.parts[i].sign * r[key], 0);
  const tol = Math.max(...refs.map((r) => r.tol));
  const truth = InertiaMath.totalIy(task.parts);

  check(Math.abs(sum('S')) < 1e-6, id, 'Schwerpunkt nicht auf der Bezugsachse', sum('S'), 0);
  check(near(truth, sum('I'), tol), id, 'Trägheitsmoment', truth, sum('I'));
  task.parts.forEach((p, i) => {
    const A = InertiaMath.partArea(p);
    check(near(A, refs[i].A, tol), `${id}/Teil ${i + 1}`, 'Fläche', A, refs[i].A);
    check(near(InertiaMath.partIyOwn(p), refs[i].I - p.cz * p.cz * refs[i].A, tol), `${id}/Teil ${i + 1}`, 'Eigenanteil',
      InertiaMath.partIyOwn(p), refs[i].I - p.cz * p.cz * refs[i].A);
  });

  // Gezeichneter Umriss (Bildkoordinaten) = Summe der Teile
  if (task.outline) {
    const m = polygonMoments(task.outline.map(([u, v]) => (task.turn === 0 ? [u, v] : [-v, u])));
    check(near(m.A, sum('A')) && near(m.I, sum('I')), id, 'Umriss passt nicht zu den Teilen', `${m.A}, ${m.I}`, `${sum('A')}, ${sum('I')}`);
  }

  // Rechenschritte: Gruppen ergeben das Total, richtige Werte werden angenommen,
  // auch so, wie "Lösung" sie einträgt
  const groups = InertiaCheck.groupParts(task);
  const total = groups.reduce((s, g) => s + g.sign * g.members.length * g.total, 0);
  check(near(total, truth), id, 'Gruppen', total, truth);
  for (const g of groups) for (const f of g.fields.filter((x) => !x.auto)) {
    const shown = InertiaMath.formatNum(f.value), r = InertiaCheck.checkField(g, f, shown);
    check(r.state === 'ok', id, `Lösung für ${f.key} abgelehnt`, shown, f.value);
    check(!/undefined|NaN/.test(f.insert + f.formula + f.explain + f.symbol), id, `Text im Feld ${f.key}`, f.insert, 'ohne Lücken');
  }

  const options = InertiaCheck.buildOptions(task), right = options.filter((o) => near(o.value, truth));
  const labels = new Set(options.map((o) => InertiaMath.fractionHtml(o.text)));
  check(labels.size === options.length && (task.options || options.length === 8), id, 'Antworten doppelt oder zu wenige', labels.size, options.length);
  check(right.length === 1 && right[0].correct && options.every((o) => isFinite(o.value) && (o.correct || o.why)), id,
    'Genau eine richtige Antwort', right.length, 1);
  return options;
}

// Richtige Antworten der Prüfungsaufgaben, von Hand nachgerechnet. Die Prüfung
// vom 7.2.2020 liegt als Typ 0 vor, dort ist A die offizielle Lösung.
const EXAM_KEY = {
  'exam-2017-A5': 'D', 'exam-2018-02-A1': 'C', 'exam-2018-08-A5': 'H', 'exam-2019-02-A5': 'B', 'exam-2019-08-A7': 'A',
  'exam-2020-02-A6': 'A', 'exam-2020-08-A3': 'B', 'exam-2021-02-A3': 'G', 'exam-2021-08-A3': 'F', 'exam-2022-02-A3': 'C',
  'exam-2022-08-A5': 'D', 'exam-2023-02-A3': 'H', 'exam-2023-08-A3': 'E', 'exam-2024-01-A3': 'H', 'exam-2024-08-A3': 'D',
  'exam-2025-02-A4': 'A', 'exam-2025-08-A5': 'I',
};

for (const task of InertiaTasks) {
  const options = checkTask(task);
  if (task.source !== 'exam') continue;
  const letter = String.fromCharCode(65 + options.findIndex((o) => o.correct));
  check(letter === EXAM_KEY[task.id], task.id, 'Lösungsbuchstabe', letter, EXAM_KEY[task.id]);
}
const exams = InertiaTasks.filter((t) => t.source === 'exam').length;
check(exams === Object.keys(EXAM_KEY).length, 'Prüfungen', 'Anzahl', exams, Object.keys(EXAM_KEY).length);
check(new Set(InertiaTasks.map((t) => t.id)).size === InertiaTasks.length, 'Aufgaben', 'Kennungen doppelt', '', '');
console.log(`${exams} Prüfungsaufgaben, ${InertiaTasks.length - exams} eigene Aufgaben`);

for (let i = 0; i < 3000; i++) checkTask(generateInertiaChallenge());
console.log('3000 Zufallsquerschnitte');

console.log(`${checks} Prüfungen, ${failures} Fehler`);
process.exit(failures ? 1 : 0);
