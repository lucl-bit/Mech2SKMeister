'use strict';

// Inertia Lab: Rechnen ohne Oberfläche. Eingaben lesen, gleiche Teile
// zusammenfassen, typische Fehler erkennen, Antwortoptionen bilden.
(function () {

const M = window.InertiaMath;

// ----- Eingabe lesen -----
// Erlaubt Zahlen (Punkt oder Komma), + - * / ^, Klammern, π und ² ³ ⁴,
// zum Beispiel "3*1^3/12". Gibt NaN zurück, wenn die Eingabe nicht lesbar ist.
function parseExpr(text) {
  const src = String(text == null ? '' : text).toLowerCase()
    .replace(/,/g, '.').replace(/[·×]/g, '*').replace(/−/g, '-').replace(/:/g, '/')
    .replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁴/g, '^4')
    .replace(/π/g, 'pi').replace(/\s+/g, '');
  if (!src) return NaN;
  const tokens = src.match(/\d+\.?\d*|\.\d+|pi|[-+*/^()]/g) || [];
  if (tokens.join('') !== src) return NaN;
  let i = 0;
  const sum = () => {
    let v = product();
    while (tokens[i] === '+' || tokens[i] === '-') v = tokens[i++] === '+' ? v + product() : v - product();
    return v;
  };
  const startsFactor = (t) => t === '(' || t === 'pi';
  const product = () => {
    let v = signed();
    for (;;) {
      if (tokens[i] === '*') { i++; v *= signed(); }
      else if (tokens[i] === '/') { i++; v /= signed(); }
      else if (startsFactor(tokens[i])) v *= power(); // "2(3+1)", "2π"
      else return v;
    }
  };
  const signed = () => {
    if (tokens[i] === '-') { i++; return -signed(); }
    if (tokens[i] === '+') { i++; return signed(); }
    return power();
  };
  const power = () => {
    const base = atom();
    if (tokens[i] !== '^') return base;
    i++;
    return Math.pow(base, signed());
  };
  const atom = () => {
    const t = tokens[i++];
    if (t === '(') {
      const v = sum();
      return tokens[i++] === ')' ? v : NaN;
    }
    if (t === 'pi') return Math.PI;
    return /^[\d.]/.test(t || '') ? Number(t) : NaN;
  };
  const v = sum();
  return i === tokens.length && isFinite(v) ? v : NaN;
}

function near(a, b) { return Math.abs(a - b) <= Math.max(1e-3, Math.abs(b) * 0.01); }

// ----- Gleiche Teile zusammenfassen -----
// Spiegelgleiche Teile haben denselben Beitrag und werden nur einmal gerechnet.
function groupParts(parts) {
  const groups = [];
  parts.forEach((p, i) => {
    const lying = p.orient === 'left' || p.orient === 'right';
    const key = [p.type, p.b, p.h, p.r, p.sign, lying, Math.abs(p.cz).toFixed(6)].join('|');
    const g = groups.find((x) => x.key === key);
    if (g) { g.members.push(i); return; }
    const A = M.partArea(p), I = M.partIyOwn(p), d = Math.abs(p.cz);
    groups.push({ key, part: p, members: [i], sign: p.sign, d, A, I, D: d * d * A });
  });
  return groups;
}

// ----- Einzelne Felder: 'A' | 'I' | 'D' -----
function fieldMistakes(g, field) {
  const p = g.part, { A, I, d, D } = g;
  if (field === 'A') {
    if (p.type === 'triangle') return [[p.b * p.h, 'Das ist das ganze Rechteck. Ein Dreieck hat davon die Hälfte.']];
    if (p.type === 'circle') return [[2 * Math.PI * p.r, 'Das ist der Umfang. Die Fläche ist π·r².']];
    return [
      [2 * (p.b + p.h), 'Das ist der Umfang. Die Fläche ist Breite mal Höhe.'],
      [p.b + p.h, 'Hier wurde addiert. Die Fläche ist Breite mal Höhe.'],
    ];
  }
  if (field === 'I') {
    if (p.type === 'circle') {
      return [[Math.PI * Math.pow(p.r, 4) / 2, 'Das ist das Torsionsträgheitsmoment. Für I_y steht 4 im Nenner.']];
    }
    const k = p.b * Math.pow(p.h, 3) / I; // Nenner der richtigen Formel
    const list = [
      [p.h * Math.pow(p.b, 3) / k, 'Breite und Höhe sind vertauscht. Hoch drei kommt die Abmessung senkrecht zur y-Achse, also h.'],
      [p.b * Math.pow(p.h, 3), `Es fehlt noch die Division durch ${k}.`],
      [p.b * p.h * p.h / k, 'Die Höhe muss hoch drei, nicht hoch zwei.'],
    ];
    for (const other of [12, 36, 48, 3]) {
      if (Math.abs(other - k) > 1e-9) {
        list.push([p.b * Math.pow(p.h, 3) / other, `Der Nenner stimmt nicht. Für dieses Teil ist es ${k}, nicht ${other}.`]);
      }
    }
    return list;
  }
  return [
    [d * A, 'Der Abstand d muss noch quadriert werden.'],
    [d * d, 'Das ist erst d². Jetzt noch mit der Fläche A multiplizieren.'],
    [D + I, 'Das ist schon die Summe mit dem Eigenanteil. Hier gehört nur d²·A hin.'],
    [d * d * A * A, 'Nur d wird quadriert, die Fläche nicht.'],
  ];
}

// Ergebnis: { state: 'empty' | 'ok' | 'bad', value, text }
function checkField(g, field, input) {
  if (!String(input == null ? '' : input).trim()) return { state: 'empty', text: '' };
  const v = parseExpr(input), truth = g[field];
  if (!isFinite(v)) return { state: 'bad', text: 'Das kann ich nicht lesen. Möglich sind zum Beispiel 0.25, 1/4 oder 3*1^3/12.' };
  if (near(v, truth)) return { state: 'ok', value: v, text: '' };
  if (truth && near(-v, truth)) {
    return { state: 'bad', value: v, text: g.sign < 0
      ? 'Der Betrag stimmt. Das Minus der Aussparung kommt erst beim Zusammenzählen.'
      : 'Der Betrag stimmt, der Wert ist aber immer positiv.' };
  }
  const hit = fieldMistakes(g, field).find(([wrong]) => near(v, wrong));
  if (hit) return { state: 'bad', value: v, text: hit[1] };
  if (truth && Math.abs(v - truth) < Math.abs(truth) * 0.06) {
    return { state: 'bad', value: v, text: 'Fast. Rechne mit mehr Stellen oder gib den Bruch ein.' };
  }
  return { state: 'bad', value: v, text: 'Das stimmt noch nicht. Die Abmessungen stehen in der Zeichnung.' };
}

// ----- Antwortoptionen -----
// Die falschen Antworten sind Ergebnisse typischer Fehler, damit die Auflösung
// sagen kann, was schiefgelaufen ist.
function buildOptions(parts) {
  const groups = groupParts(parts);
  const truth = M.totalIy(parts);
  const total = (f) => groups.reduce((s, g) => s + g.members.length * f(g), 0);
  const swapped = (g) => g.part.type === 'circle' ? g.I
    : g.I * Math.pow(g.part.b, 2) / Math.pow(g.part.h, 2);
  const wrong = [
    [total((g) => g.sign * g.I), 'So kommt es heraus, wenn der Steiner-Anteil d²·A fehlt.'],
    [total((g) => g.sign * (swapped(g) + g.D)), 'So kommt es heraus, wenn b und h vertauscht sind. Hoch drei kommt die Höhe senkrecht zur y-Achse.'],
    [total((g) => g.I + g.D), 'So kommt es heraus, wenn die Aussparung addiert statt abgezogen wird.'],
    [total((g) => g.sign * (g.I + g.d * g.A)), 'So kommt es heraus, wenn d nicht quadriert wird.'],
    [groups.reduce((s, g) => s + g.sign * (g.I + g.D), 0), 'So kommt es heraus, wenn gleiche Teile nur einmal gezählt werden.'],
    [total((g) => g.sign * g.D), 'So kommt es heraus, wenn die Eigenanteile fehlen.'],
    [groups[0].members.length * groups[0].sign * (groups[0].I + groups[0].D), 'Das ist erst der Beitrag von Teil 1.'],
    [total((g) => g.sign * (4 * g.I + g.D)), 'So kommt es heraus, wenn beim Eigenanteil durch 3 statt durch 12 geteilt wird.'],
  ];
  const options = [{ value: truth, correct: true, why: '' }];
  const add = (value, why) => {
    if (options.length >= 8 || !(value > 1e-6)) return;
    if (options.some((o) => Math.abs(o.value - value) < Math.max(5e-3, 0.02 * o.value))) return;
    options.push({ value, correct: false, why });
  };
  wrong.forEach(([v, why]) => add(v, why));
  for (const f of [1 / 2, 3 / 2, 2, 3 / 4, 4 / 3, 1 / 4, 3, 5 / 4]) {
    add(truth * f, 'Prüfe die Beiträge der einzelnen Teile nochmals.');
  }
  options.sort((a, b) => a.value - b.value);
  options.forEach((o) => { o.label = M.formatIaPow4(o.value); });
  return options;
}

window.InertiaCheck = { parseExpr, near, groupParts, checkField, buildOptions };
})();
