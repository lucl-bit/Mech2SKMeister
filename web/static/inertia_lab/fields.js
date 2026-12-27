'use strict';

// Inertia Lab: Rechenschritte ohne Oberfläche. Eingaben lesen, gleiche Teile
// zusammenfassen, Felder pro Teil mit typischen Fehlern, Antwortoptionen.
(function () {

const M = window.InertiaMath;

// ----- Eingabe lesen -----
// Erlaubt Zahlen (Punkt oder Komma), + - * / ^, Klammern, π, √ und
// ² ³ ⁴, zum Beispiel "3*1^3/12". Gibt NaN zurück, wenn die Eingabe nicht lesbar ist.
function parseExpr(text) {
  const src = String(text == null ? '' : text).toLowerCase()
    .replace(/,/g, '.').replace(/[·×]/g, '*').replace(/−/g, '-').replace(/:/g, '/')
    .replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁴/g, '^4')
    .replace(/π/g, 'pi').replace(/wurzel|sqrt/g, '√').replace(/\s+/g, '');
  if (!src) return NaN;
  const tokens = src.match(/\d+\.?\d*|\.\d+|pi|[-+*/^()√]/g) || [];
  if (tokens.join('') !== src) return NaN;
  let i = 0;
  const sum = () => {
    let v = product();
    while (tokens[i] === '+' || tokens[i] === '-') v = tokens[i++] === '+' ? v + product() : v - product();
    return v;
  };
  const startsFactor = (t) => t === '(' || t === 'pi' || t === '√';
  const product = () => {
    let v = signed();
    for (;;) {
      if (tokens[i] === '*') { i++; v *= signed(); }
      else if (tokens[i] === '/') { i++; v /= signed(); }
      else if (startsFactor(tokens[i])) v *= power(); // "2(3+1)", "2π", "5√3"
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
    if (t === '√') return Math.sqrt(atom());
    return /^[\d.]/.test(t || '') ? Number(t) : NaN;
  };
  const v = sum();
  return i === tokens.length && isFinite(v) ? v : NaN;
}

function near(a, b) { return Math.abs(a - b) <= Math.max(1e-3, Math.abs(b) * 0.01); }

// ----- Gleiche Teile zusammenfassen -----
// Spiegelgleiche Teile haben denselben Beitrag und werden nur einmal gerechnet.
function groupParts(task) {
  const groups = [];
  task.parts.forEach((p, i) => {
    const key = [p.type, p.b, p.h, p.r, p.s, p.L, p.sign, M.isLying(p), Math.abs(p.cz).toFixed(6)].join('|');
    const g = groups.find((x) => x.key === key);
    if (g) { g.members.push(i); return; }
    const A = M.partArea(p), I = M.partIyOwn(p), d = Math.abs(p.cz) < 1e-9 ? 0 : Math.abs(p.cz);
    groups.push({ key, part: p, members: [i], sign: p.sign, d, A, I, D: d * d * A, total: I + d * d * A });
  });
  for (const g of groups) g.fields = buildFields(g, task);
  return groups;
}

// ----- Felder pro Teil -----
// Ein Feld: key, name, symbol, formula und insert (HTML), unit, explain, value,
// mistakes [[falscher Wert, Erklärung]], auto (steht schon da).
// key 'I' ist der Eigenanteil, 'D' der Steiner-Anteil, 'A' die Fläche; 'U' und
// 'V' sind Zwischenschritte.
const UNITS = { along: 'a', perp: 'a', A: 'a²', I: 'a⁴' };
const num = M.formatNum;
const paren = (s) => (/[/√π]/.test(s) && s.length > 1 ? `(${s})` : s);
const frac = (top, bottom) => `<span class="frac"><span>${top}</span><span>${bottom}</span></span>`;

function buildFields(g, task) {
  const p = g.part, u = task.units || UNITS, axis = `${task.axis}-Achse`.replace('vertikalen-', 'vertikalen ');
  const B = task.widthName || 'b';
  const fields = [];
  // Ohne Abstand braucht es die Fläche nur, wenn der Eigenanteil sie benutzt
  if (g.d || p.type === 'strip') fields.push(areaField(g, u, B));
  fields.push(...ownFields(g, u, B, axis));
  fields.push(g.d ? {
    key: 'D', name: 'Steiner-Anteil', symbol: 'd² · A', formula: '', unit: u.I, value: g.D,
    insert: `${paren(num(g.d))}² · ${paren(num(g.A))}`,
    explain: `Zuschlag, weil die Mitte des Teils um d neben der ${axis} liegt.`,
    mistakes: [
      [g.d * g.A, 'Der Abstand d muss noch quadriert werden.'],
      [g.d * g.d, 'Das ist erst d². Jetzt noch mit der Fläche A multiplizieren.'],
      [g.D + g.I, 'Das ist schon die Summe mit dem Eigenanteil. Hier gehört nur d²·A hin.'],
      [g.D * g.A, 'Nur d wird quadriert, die Fläche nicht.'],
    ],
  } : {
    key: 'D', name: 'Steiner-Anteil', symbol: 'd² · A', formula: '', unit: u.I, value: 0, auto: true, mistakes: [],
    explain: Math.abs(p.cy) > 1e-9
      ? `Die Mitte liegt auf der ${axis}, also d = 0. Der Versatz entlang der Achse zählt nicht.`
      : `Die Mitte liegt auf der ${axis}, also d = 0. Kein Zuschlag, die Fläche brauchst du nicht.`,
  });
  return fields;
}

function areaField(g, u, B) {
  const p = g.part;
  const f = { key: 'A', name: 'Fläche', symbol: 'A', unit: u.A, value: g.A, explain: 'Wie viel Material ist es?', mistakes: [] };
  if (p.type === 'triangle') {
    return Object.assign(f, {
      formula: frac(`${B} · h`, 2), insert: frac(`${num(p.b)} · ${num(p.h)}`, 2),
      mistakes: [[p.b * p.h, 'Das ist das ganze Rechteck. Ein Dreieck hat davon die Hälfte.']],
    });
  }
  if (p.type === 'circle') {
    return Object.assign(f, {
      formula: 'π · r²', insert: `π · ${paren(num(p.r))}²`,
      mistakes: [[2 * Math.PI * p.r, 'Das ist der Umfang. Die Fläche ist π·r².']],
    });
  }
  if (p.type === 'strip') {
    return Object.assign(f, {
      formula: 't · L', insert: `${num(p.L)} (mal t)`, explain: 'Dicke mal Länge des Streifens. Trag nur die Zahl vor ta ein.',
      mistakes: [[p.h, 'Der Streifen ist schräg, seine Länge L ist grösser als h.']],
    });
  }
  if (p.type === 'square45') return Object.assign(f, { formula: 's²', insert: `${paren(num(p.s))}²` });
  return Object.assign(f, {
    formula: `${B} · h`, insert: `${num(p.b)} · ${num(p.h)}`,
    mistakes: [
      [2 * (p.b + p.h), 'Das ist der Umfang. Die Fläche ist Breite mal Höhe.'],
      [p.b + p.h, 'Hier wurde addiert. Die Fläche ist Breite mal Höhe.'],
    ],
  });
}

function ownFields(g, u, B, axis) {
  const p = g.part;
  const own = { key: 'I', name: 'Eigenanteil', symbol: 'I<sub>eigen</sub>', unit: u.I, value: g.I, mistakes: [] };
  const cubed = Math.pow(p.h, 3) * p.b, turned = Math.pow(p.b, 3) * p.h;
  switch (p.type) {
    case 'circle':
      return [Object.assign(own, {
        formula: frac('π · r⁴', 4), insert: frac(`π · ${paren(num(p.r))}⁴`, 4), explain: 'Um die eigene Mitte des Teils.',
        mistakes: [
          [Math.PI * Math.pow(p.r, 4) / 2, 'Das ist das Torsionsträgheitsmoment. Für Biegung steht 4 im Nenner.'],
          [Math.PI * Math.pow(p.r, 4), 'Es fehlt noch die Division durch 4.'],
        ],
      })];
    case 'square45':
      return [Object.assign(own, {
        formula: frac(p.given ? `${p.given}⁴` : 's⁴', 12), insert: frac(p.fourth ? `${p.fourth} · R⁴` : `${paren(num(p.s))}⁴`, 12),
        explain: 'Beim Quadrat ist der Eigenanteil um jede Achse durch die Mitte gleich, auch wenn es gedreht ist.',
        mistakes: [
          [Math.pow(p.s, 4), 'Es fehlt noch die Division durch 12.'],
          [Math.pow(p.s, 4) / 48, 'Das Quadrat muss man nicht als Dreiecke rechnen: s⁴/12 gilt auch gedreht.'],
        ],
      })];
    case 'strip':
      return [Object.assign(own, {
        formula: frac('A · h²', 12), insert: frac(`${num(p.L)} · ${paren(num(p.h))}²`, 12),
        explain: `h ist die Ausdehnung des Streifens senkrecht zur ${axis}, nicht seine Länge.`,
        mistakes: [
          [Math.pow(p.L, 3) / 12, 'Hier gehört h hoch zwei hin, die Ausdehnung senkrecht zur Achse, nicht die Länge L.'],
          [p.L * p.h * p.h, 'Es fehlt noch die Division durch 12.'],
          [p.h ** 3 / 12, 'Die Fläche ist t·L, nicht t·h.'],
          [p.L * p.h * p.h / 3, 'Durch 3 gilt um das Ende des Streifens. Um die eigene Mitte ist es 12.'],
        ],
      })];
    case 'tilted': {
      const w = Math.abs(p.angle), c = Math.cos(w * Math.PI / 180) ** 2, s = 1 - c;
      const I1 = cubed / 12, I2 = turned / 12;
      return [
        {
          key: 'U', name: 'Um die lange Mittelachse', symbol: 'I<sub>a</sub>', unit: u.I, value: I1,
          formula: frac('b · h³', 12), insert: frac(`${num(p.b)} · ${num(p.h)}³`, 12), explain: 'Zuerst um die eigenen Symmetrieachsen des Rechtecks, ohne Drehung.',
          mistakes: [[I2, 'Das ist der Wert um die kurze Mittelachse. Hoch drei kommt hier die kurze Seite h.']],
        }, {
          key: 'V', name: 'Um die kurze Mittelachse', symbol: 'I<sub>b</sub>', unit: u.I, value: I2,
          formula: frac('h · b³', 12), insert: frac(`${num(p.h)} · ${paren(num(p.b))}³`, 12), explain: 'Jetzt steht die lange Seite b senkrecht zur Achse.',
          mistakes: [[I1, 'Das ist der Wert um die lange Mittelachse. Hoch drei kommt hier die lange Seite b.']],
        },
        Object.assign(own, {
          name: `Auf die ${axis} drehen`, symbol: 'I',
          formula: 'I<sub>a</sub> · cos²φ + I<sub>b</sub> · sin²φ',
          insert: `${num(I1)} · ${num(c)} + ${num(I2)} · ${num(s)}`,
          explain: `Die lange Mittelachse ist um φ = ${w}° gegen die ${axis} geneigt. Das Rechteck ist symmetrisch, darum fällt das Deviationsmoment weg.`,
          mistakes: [
            [I1 * s + I2 * c, 'cos² und sin² sind vertauscht. Bei φ = 0 muss I<sub>a</sub> herauskommen.'],
            [I1 * Math.sqrt(c) + I2 * Math.sqrt(s), 'cos und sin müssen quadriert werden.'],
            [I1 + I2, 'Die beiden Werte werden mit cos²φ und sin²φ gewichtet, nicht einfach addiert.'],
          ],
        }),
      ];
    }
    case 'lens':
      return [
        {
          key: 'U', name: 'Erster Teil des Integrals', symbol: '∫<sub>0</sub><sup>h</sup> z² dz', unit: 'h³', value: 1 / 3, formula: '', insert: frac('h³', 3),
          explain: `Ein Streifen auf der Höhe z hat die Fläche b(z)·dz. Also ist I = ∫ z²·b(z) dz. Wegen der Symmetrie reicht die obere Hälfte, mal 2. Multiplizierst du z²·[1 − (z/h)<sup>${p.n}</sup>] aus, gibt es zwei Teile.`,
          mistakes: [[1, 'Es fehlt noch die Division durch 3.'], [1 / 2, 'Das ist das Integral von z, nicht von z².']],
        }, {
          key: 'V', name: 'Zweiter Teil des Integrals', symbol: `∫<sub>0</sub><sup>h</sup> z<sup>${p.n + 2}</sup>/h<sup>${p.n}</sup> dz`, unit: 'h³', value: 1 / (p.n + 3), formula: '', insert: frac('h³', p.n + 3),
          explain: 'Hochzahl um eins erhöhen und durch die neue Hochzahl teilen.',
          mistakes: [[1 / (p.n + 2), 'Geteilt wird durch die neue Hochzahl, also um eins mehr.'], [1 / (p.n + 1), `z² · z<sup>${p.n}</sup> ergibt z<sup>${p.n + 2}</sup>.`]],
        },
        Object.assign(own, {
          name: 'Zusammensetzen', symbol: 'I', formula: '2 · b<sub>0</sub> · (erster − zweiter Teil)', insert: `2 · (${num(1 / 3)} − ${num(1 / (p.n + 3))})`,
          explain: 'Mal 2 für beide Hälften.',
          mistakes: [
            [g.I / 2, 'Das ist erst die obere Hälfte. Mal 2 für beide.'],
            [2 * (1 / 3 + 1 / (p.n + 3)), 'Der zweite Teil wird abgezogen, nicht addiert.'],
          ],
        }),
      ];
    default: {
      const lying = M.isLying(p), k = p.type === 'rect' ? 12 : lying ? 48 : 36;
      const mistakes = [
        [turned / k, `${B} und h sind vertauscht. Hoch drei kommt die Abmessung senkrecht zur ${axis}, also h.`],
        [cubed, `Es fehlt noch die Division durch ${k}.`],
        [p.b * p.h * p.h / k, 'h muss hoch drei, nicht hoch zwei.'],
      ];
      for (const other of [12, 36, 48, 3]) {
        if (other !== k) mistakes.push([cubed / other, `Der Nenner stimmt nicht. Für dieses Teil ist es ${k}, nicht ${other}.`]);
      }
      return [Object.assign(own, {
        formula: frac(`${B} · h³`, k), insert: frac(`${num(p.b)} · ${paren(num(p.h))}³`, k), mistakes,
        explain: lying ? 'Um die eigene Mitte. Hier geht die Achse durch die Spitze, darum 48 statt 36.'
          : `Um die eigene Mitte des Teils. h steht senkrecht zur ${axis} und zählt darum hoch drei.`,
      })];
    }
  }
}

// Ergebnis: { state: 'empty' | 'ok' | 'bad', value, text }
function checkField(g, field, input) {
  if (!String(input == null ? '' : input).trim()) return { state: 'empty', text: '' };
  const v = parseExpr(input), truth = field.value;
  if (!isFinite(v)) return { state: 'bad', text: 'Das kann ich nicht lesen. Möglich sind zum Beispiel 0.25, 1/4, √3/8, π/4 oder 3*1^3/12.' };
  if (near(v, truth)) return { state: 'ok', value: v, text: '' };
  if (truth && near(-v, truth)) {
    return { state: 'bad', value: v, text: g.sign < 0
      ? 'Der Betrag stimmt. Das Minus der Aussparung kommt erst beim Zusammenzählen.'
      : 'Der Betrag stimmt, der Wert ist aber immer positiv.' };
  }
  const hit = field.mistakes.find(([wrong]) => near(v, wrong));
  if (hit) return { state: 'bad', value: v, text: hit[1] };
  if (truth && Math.abs(v - truth) < Math.abs(truth) * 0.06) {
    return { state: 'bad', value: v, text: 'Fast. Rechne mit mehr Stellen oder gib den Bruch ein.' };
  }
  return { state: 'bad', value: v, text: 'Das stimmt noch nicht. Die Abmessungen stehen in der Zeichnung.' };
}

// ----- Antwortoptionen -----
// Typische falsche Gesamtergebnisse mit Erklärung
function totalMistakes(groups) {
  const total = (f) => groups.reduce((s, g) => s + g.members.length * f(g), 0);
  const swapped = ({ part: p, I }) => (p.type === 'rect' || p.type === 'triangle' ? I * (p.b / p.h) ** 2 : I);
  const first = groups[0];
  const list = [
    [total((g) => g.sign * g.I), 'So kommt es heraus, wenn der Steiner-Anteil d²·A fehlt.'],
    [total((g) => g.sign * (swapped(g) + g.D)), 'So kommt es heraus, wenn b und h vertauscht sind. Hoch drei kommt die Abmessung senkrecht zur Achse.'],
    [total((g) => g.total), 'So kommt es heraus, wenn die Aussparung addiert statt abgezogen wird.'],
    [total((g) => g.sign * (g.I + g.d * g.A)), 'So kommt es heraus, wenn d nicht quadriert wird.'],
    [groups.reduce((s, g) => s + g.sign * g.total, 0), 'So kommt es heraus, wenn gleiche Teile nur einmal gezählt werden.'],
    [total((g) => g.sign * g.D), 'So kommt es heraus, wenn die Eigenanteile fehlen.'],
  ];
  if (groups.length > 1) list.push([first.members.length * first.sign * first.total, 'Das ist erst der erste Beitrag. Die anderen Teile fehlen.']);
  if (groups.length === 1) for (const f of first.fields) if (f.key === 'I') list.push(...f.mistakes.map(([v, why]) => [v * first.members.length, why]));
  list.push([total((g) => g.sign * (4 * g.I + g.D)), 'So kommt es heraus, wenn beim Eigenanteil durch 3 statt durch 12 geteilt wird.']);
  return list;
}

// Prüfungsaufgaben behalten ihre Original-Antworten. Sonst entstehen die
// falschen Antworten aus typischen Fehlern. `why` sagt, was schiefgelaufen ist.
function buildOptions(task) {
  const groups = groupParts(task), truth = M.totalIy(task.parts), wrong = totalMistakes(groups);
  if (task.options) {
    return task.options.map((text) => {
      const value = parseExpr(text), correct = Math.abs(value - truth) < 1e-6;
      const hit = wrong.find(([v]) => Math.abs(v - value) < 1e-6);
      return { value, text, correct, why: correct ? '' : hit ? hit[1] : 'Vergleiche mit dem Rechenweg.' };
    });
  }
  const options = [{ value: truth, text: truth, correct: true, why: '' }];
  const add = (value, why) => {
    if (options.length >= 8 || !(value > 1e-6)) return;
    if (options.some((o) => Math.abs(o.value - value) < Math.max(5e-3, 0.02 * o.value))) return;
    options.push({ value, text: value, correct: false, why });
  };
  wrong.forEach(([v, why]) => add(v, why));
  for (const f of [1 / 2, 3 / 2, 2, 3 / 4, 4 / 3, 1 / 4, 3, 5 / 4]) add(truth * f, 'Vergleiche mit dem Rechenweg.');
  return options.sort((a, b) => a.value - b.value);
}

window.InertiaCheck = { parseExpr, near, groupParts, checkField, buildOptions, UNITS };
})();
