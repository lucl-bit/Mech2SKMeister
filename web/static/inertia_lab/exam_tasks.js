'use strict';

// Inertia Lab: Aufgaben aus den Basisprüfungen 2017 bis 2025 (Mohr), mit
// Original-Fragetext, Zeichnung und Antworttabelle.
//
// Felder einer Aufgabe (auch in tasks.js):
//   parts    Zerlegung, siehe geometry.js
//   turn     Winkel der Bezugsachse im Bild in Grad: 0 waagrecht, -90 senkrecht
//            (dann zeigt `cz` nach rechts und `cy` nach unten)
//   axes     Achsen im Bild: right, up, down = Name; lenX, lenY = Länge
//            (sonst bis über den Rand); extra = weitere Achsen [Winkel, Name]
//   axis     Name der Bezugsachse, symbol = Index in der Antwort
//   units    Einheiten, falls nicht a, a² und a⁴
//   stretch  nur Zeichnung: Streckung entlang der Bezugsachse
//   outline  Umriss in Bildkoordinaten, wenn Aussparungen am Rand liegen
//   dims     Bemassung in Bildkoordinaten (u nach rechts, v nach oben), Abstände
//            in Pixeln:
//              ['h', u0, u1, v, Abstand nach oben, Text]
//              ['v', v0, v1, u, Abstand nach rechts, Text]
//              ['l', u0, v0, u1, v1, seitlicher Abstand, Text]
//              ['r', u, v, Winkel, Radius, Text]
//              ['t', u, v, Text]   ['dash', u0, v0, u1, v1]
//              ['arc', u, v, Radius, Winkel0, Winkel1, Text]
//   options  Antworten in der Reihenfolge der Prüfung
(function () {

const R2 = Math.SQRT2, R3 = Math.sqrt(3);
const BEST = 'Welche der vorgeschlagenen Antworten ist die beste Näherung?';
const I = (index) => `<i>I<sub>${index}</sub></i>`;
const integral = (index, v) => `${I(index)} = ∫<sub><i>A</i></sub> <i>${v}</i><sup>2</sup> <i>dA</i>`;
const UNITS_R = { along: 'R', perp: 'R', A: 'R²', I: 'R⁴' };
const rect = (b, h, cy, cz, sign) => ({ type: 'rect', b, h, cy, cz, sign: sign || 1 });
const tri = (b, h, cy, cz, orient, sign) => ({ type: 'triangle', b, h, cy, cz, orient, sign: sign || 1 });
const square45 = (s, cy, cz, sign, more) => Object.assign({ type: 'square45', s, cy, cz, sign: sign || 1 }, more);

// Quadrat mit Bohrung, zweimal gestellt: a⁴ = 12π·R⁴
const SIDE = Math.pow(12 * Math.PI, 1 / 4);
const drilled = {
  parts: [
    square45(SIDE, 0, 0, 1, { given: 'a', fourth: '12π' }),
    { type: 'circle', r: 1, cy: 0, cz: 0, sign: -1 },
  ],
  units: UNITS_R, turn: 0, axis: 'y', symbol: 'y', axes: { right: 'y', up: 'z' }, caption: 'Querschnitt',
  text: `Man bestimme das Flächenträgheitsmoment ${I('y')} für den dargestellten quadratischen Querschnitt (Seitenlänge <i>a</i>), der durch eine Bohrung mit Radius <i>R</i> geschwächt ist. Welche der vorgeschlagenen Antworten ist die beste Näherung, wenn <i>a</i><sup>4</sup>/<i>R</i><sup>4</sup> = 12π?`,
  dims: [
    ['l', 0, SIDE / R2, SIDE / R2, 0, 24, 'a'], ['l', SIDE / R2, 0, 0, -SIDE / R2, 24, 'a'],
    ['r', 0, 0, 225, 1, 'R'],
  ],
};

const hourglassDims = [
  ['v', 0, 1, -1, -18, 'a'], ['v', -1, 0, -1, -18, 'a'],
  ['h', -1, 0, -1, -20, 'a'], ['h', 0, 1, -1, -20, 'a'],
  ['h', -0.5, 0, 0, 11, 'a/2'], ['h', 0, 0.5, 0, 11, 'a/2'],
];
const hourglass = [[-1, 1], [1, 1], [0.5, 0], [1, -1], [-1, -1], [-0.5, 0]];

const EXAM_TASKS = [
  {
    id: 'exam-2017-A5', exam: 'Prüfung FS 2017', question: 'A5', points: '2 Punkte',
    text: 'Man ermittle das maximale Hauptflächenträgheitsmoment des dargestellten Querschnitts.',
    note: 'Gesucht ist das grösste Trägheitsmoment. Der Querschnitt ist in z-Richtung länger, das Material liegt also weiter weg von der y-Achse. Darum rechnest du um y.',
    parts: [rect(3, 3, 0, 0), rect(1, 1, 0, 2), rect(1, 1, 0, -2)],
    turn: -90, axis: 'y', symbol: '1', axes: { right: 'z', down: 'y', lenX: 1.35, lenY: 1.3 },
    dims: [
      ['v', 0.5, 1.5, -2.5, -22, 'a'], ['v', -0.5, 0.5, -2.5, -22, 'a'], ['v', -1.5, -0.5, -2.5, -22, 'a'],
      ['h', -2.5, -1.5, -1.5, -30, 'a'], ['h', -1.5, 1.5, -1.5, -30, '3a'], ['h', 1.5, 2.5, -1.5, -30, 'a'],
    ],
    options: ['15', '59/4', '83/4', '179/12', '83/12'],
  },
  Object.assign({}, drilled, {
    id: 'exam-2018-02-A1', exam: 'Basisprüfung 9/2/2018', question: 'A1', points: '3 Punkte',
    options: ['5π/4', 'π/4', '3π/4', 'π', 'π/2'],
  }),
  {
    id: 'exam-2018-08-A5', exam: 'Basisprüfung 24/8/2018', question: 'A5', points: '2 Punkte',
    text: `Man bestimme das maximale Flächenträgheitsmoment ${I('1')} für den dargestellten rechteckigen Querschnitt (Aussenabmessungen: 4<i>a</i>&nbsp;×&nbsp;3<i>a</i>) mit vier quadratischen Ausschnitten (Grösse: <i>a</i>&nbsp;×&nbsp;<i>a</i>). ${BEST}`,
    note: 'Maximal heisst: um die Achse, von der das Material weiter weg liegt. Der Querschnitt ist breiter als hoch, also um die vertikale Mittelachse.',
    parts: [rect(3, 4, 0, 0), rect(1, 1, -0.75, 1, -1), rect(1, 1, -0.75, -1, -1), rect(1, 1, 0.75, 1, -1), rect(1, 1, 0.75, -1, -1)],
    turn: -90, axis: 'vertikalen', symbol: '1', axes: {},
    dims: [
      ['dash', -2, 0, 2, 0], ['dash', 0, -1.5, 0, 1.5], ['dash', -2, 0.75, 2, 0.75], ['dash', -2, -0.75, 2, -0.75],
      ['dash', -1, -1.5, -1, 1.5], ['dash', 1, -1.5, 1, 1.5],
      ['h', -2, 2, 1.5, 18, '4a'], ['v', -1.5, 1.5, 2, 20, '3a'],
      ['v', 0.75, 1.5, -2, -16, '0.75a'], ['v', 0, 0.75, -2, -16, '0.75a'], ['v', -0.75, 0, -2, -16, '0.75a'], ['v', -1.5, -0.75, -2, -16, '0.75a'],
      ['h', -2, -1, -1.5, -18, 'a'], ['h', -1, 0, -1.5, -18, 'a'], ['h', 0, 1, -1.5, -18, 'a'], ['h', 1, 2, -1.5, -18, 'a'],
    ],
    options: ['22/3', '52/3', '77/12', '58/3', '161/12', '14/3', '47/3', '35/3'],
  },
  {
    id: 'exam-2019-02-A5', exam: 'Basisprüfung 7/2/2019', question: 'A5', points: '2 Punkte', caption: 'Querschnitt',
    text: `Man bestimme das Flächenträgheitsmoment ${I('y')} für den dargestellten Hohlquerschnitt (Aussenradius <i>R</i>) eines additiv hergestellten Balkens. Welche der vorgeschlagenen Antworten ist die beste Näherung, wenn <i>a</i><sup>4</sup>/<i>R</i><sup>4</sup> = π?`,
    parts: [
      { type: 'circle', r: 1, cy: 0, cz: 0, sign: 1 },
      square45(Math.pow(Math.PI, 1 / 4), 0, 0, -1, { given: 'a', fourth: 'π' }),
    ],
    units: UNITS_R, turn: 0, axis: 'y', symbol: 'y', axes: { right: 'y', up: 'z' },
    dims: [
      ['v', -1, 1, -1, -20, '2R'],
      ['l', -0.4706, 0.4706, 0.4706, -0.4706, 0, 'a', 0.27], ['l', -0.4706, -0.4706, 0.4706, 0.4706, 0, 'a', 0.27],
    ],
    options: ['5π/6', 'π/6', 'π/3', 'π/2', '3π/4', 'π/8', 'π/4', '2π/3'],
  },
  {
    id: 'exam-2019-08-A7', exam: 'Basisprüfung 23/8/2019', question: 'A7', points: '2 Punkte',
    text: `Man ermittle das Flächenträgheitsmoment ${I('y')} des dargestellten Querschnitts.`,
    note: 'Ergänze die Form zum ganzen Quadrat mit Seite 2a. Oben fehlt dann ein kleines Quadrat mit Seite a.',
    parts: [square45(2, 0, 0), square45(1, -1 / R2, 0, -1)],
    turn: -90, axis: 'y', symbol: 'y', axes: { right: 'z', down: 'y', originV: -0.2 },
    outline: [[0, -R2], [R2, 0], [1 / R2, 1 / R2], [0, 0], [-1 / R2, 1 / R2], [-R2, 0]],
    dims: [
      ['l', -R2, 0, -1 / R2, 1 / R2, 26, 'a'], ['l', -1 / R2, 1 / R2, 0, R2, 26, 'a'],
      ['l', -1 / R2, -1 / R2, -R2, 0, 26, 'a'], ['l', 0, -R2, -1 / R2, -1 / R2, 26, 'a'],
      ['dash', 0, -R2, 0, 1.25], ['arc', 0, 0, 0.62, 45, 90, '45°'], ['arc', 0, 0, 0.62, 90, 135, '45°'],
    ],
    options: ['5/4', '4/3', '3/2', '7/6', '3/4', '1/2', '1/3', '11/12'],
  },
  {
    id: 'exam-2020-02-A6', exam: 'Basisprüfung 7/2/2020', question: 'A6', points: '1.5 Punkte',
    text: `Man bestimme das Flächenträgheitsmoment ${integral('η', 'ζ')} für den dargestellten rechteckigen Vollquerschnitt mit den Abmessungen <i>a</i> × √3<i>a</i>. Die η-Achse entspricht einer Querschnittsdiagonalen. ${BEST}`,
    note: 'Die Diagonale ist um 30° gegen die lange Mittelachse geneigt, denn tan 30° = a/(√3a).',
    parts: [{ type: 'tilted', b: R3, h: 1, angle: 30, cy: 0, cz: 0, sign: 1 }],
    turn: 60, axis: 'η', symbol: 'η', axes: { extra: [[60, 'η'], [150, 'ζ', 0.85]] },
    dims: [
      ['dash', -0.68, 0, 0.85, 0], ['dash', 0, -1.15, 0, 1.15],
      ['v', -R3 / 2, R3 / 2, -0.5, -66, '√3a'], ['h', -0.5, 0.5, -R3 / 2, -24, 'a'],
    ],
    options: ['√3/8', '1/12', '√3/4', '√3/2', '√3/6', '√3/12', '1/8', '3/8'],
  },
  {
    id: 'exam-2020-08-A3', exam: 'Basisprüfung 21/8/2020', question: 'A3', points: '2 Punkte',
    text: `Gegeben sei ein rechteckiger Querschnitt (der Breite 2<i>a</i> und der Höhe 3<i>a</i>), aus dem ein gleichschenkliges Dreieck (Höhe <i>a</i>, Grundlinie der Länge <i>a</i> parallel zur y-Achse) ausgeschnitten wurde. Man bestimme das Flächenträgheitsmoment ${integral('z', 'y')} für den dargestellten Querschnitt. Die z-Achse sei Hauptachse. ${BEST}`,
    parts: [rect(3, 2, -1 / 6, 0), tri(1, 1, 1 / 3, 0, 'right', -1)],
    turn: -90, axis: 'z', symbol: 'z', axes: { right: 'y', up: 'z', lenY: 1.3 },
    dims: [
      ['dash', -1.25, -1 / 3, 1, -1 / 3], ['dash', 0, -1.65, 0, 0],
      ['h', -1, 1, 5 / 3, 18, '2a'], ['v', -1 / 3, 5 / 3, -1, -26, '2a'], ['v', -4 / 3, -1 / 3, -1, -26, 'a'],
      ['v', -1, 0, 1, 26, 'a'], ['h', -0.5, 0.5, -4 / 3, -22, 'a'],
    ],
    options: ['97/48', '95/48', '17/18', '71/36', '25/12', '69/36', '23/12', '19/18'],
  },
  {
    id: 'exam-2021-02-A3', exam: 'Basisprüfung 13/2/2021', question: 'A3', points: '1.5 Punkte',
    text: `Gegeben sei ein Vollquerschnitt der Höhe 2<i>h</i>, dessen Breite <i>b</i> als Funktion der z-Koordinate gegeben ist: <span class="inertia-eq"><i>b</i> = <i>b</i><sub>0</sub> [1 − (<i>z</i>/<i>h</i>)<sup>4</sup>]</span> Man bestimme das Flächenträgheitsmoment ${integral('y', 'z')}. Die z- und y-Achse seien Hauptachsen. ${BEST}`,
    parts: [{ type: 'lens', n: 4, cy: 0, cz: 0, sign: 1 }],
    units: { along: 'b₀', perp: 'h', A: 'b₀h', I: 'b₀h³' }, stretch: 1.45,
    turn: 0, axis: 'y', symbol: 'y', axes: { right: 'y', up: 'z' },
    dims: [
      ['v', 0, 1, -0.725, -18, 'h'], ['v', -1, 0, -0.725, -18, 'h'], ['h', -0.725, 0.725, -1, -20, 'b₀'],
      ['h', -0.541, 0.541, 0.71, 0, ''], ['t', 0.79, 0.71, 'b(z)'],
    ],
    options: ['7/3', '5/4', '10/21', '9/23', '3/7', '3/2', '8/21', '13/21'],
  },
  {
    id: 'exam-2021-08-A3', exam: 'Basisprüfung 27/8/2021', question: 'A3', points: '2 Punkte', caption: 'Querschnitt',
    text: `Man bestimme das Flächenträgheitsmoment ${I('z')} für den dargestellten rautenförmigen Vollquerschnitt. ${BEST}`,
    note: 'Teile die Raute an der z-Achse in zwei Dreiecke. Die gemeinsame Seite auf der z-Achse ist 2b lang.',
    parts: [tri(2, 1, 0, 1 / 3, 'up'), tri(2, 1, 0, -1 / 3, 'down')],
    units: { along: 'b', perp: 'a', A: 'ab', I: 'a³b' }, widthName: 'c', stretch: 2, fill: '#F2F2F2',
    turn: -90, axis: 'z', symbol: 'z', axes: { right: 'y', up: 'z' },
    dims: [['v', -2, 2, -1, -20, '2b'], ['h', -1, 1, -2, -18, '2a']],
    options: ['√3/16', '1/4', '1/36', '1/48', '1/6', '1/3', '1/2', '1/12'],
  },
  {
    id: 'exam-2022-02-A3', exam: 'Basisprüfung 4/2/2022', question: 'A3', points: '2 Punkte', caption: 'Querschnitt',
    text: `Man bestimme das Flächenträgheitsmoment ${I('y')} für den dargestellten Vollquerschnitt (mit der Breite <i>a</i> an der dünnsten Stelle). ${BEST}`,
    note: 'Rechne das volle Quadrat 2a × 2a und zieh links und rechts ein Dreieck ab.',
    parts: [rect(2, 2, 0, 0), tri(0.5, 2, -5 / 6, 0, 'right', -1), tri(0.5, 2, 5 / 6, 0, 'left', -1)],
    outline: hourglass, dims: hourglassDims,
    turn: 0, axis: 'y', symbol: 'y', axes: { right: 'y', up: 'z' },
    options: ['11/6', '1/6', '7/6', '2/3', '2', '4/3', '3/2', '5/6'],
  },
  {
    id: 'exam-2022-08-A5', exam: 'Basisprüfung 15/8/2022', question: 'A5', points: '1.5 Punkte',
    text: `Gegeben sei ein bezüglich der dargestellten y- und z-Achsen symmetrischer Vollquerschnitt. Man bestimme das Flächenträgheitsmoment ${integral('y', 'z')}. ${BEST}`,
    parts: [rect(1, 4, 0, 0), tri(0.5, 2, 0.5 + 0.5 / 3, 0, 'right'), tri(0.5, 2, -0.5 - 0.5 / 3, 0, 'left')],
    turn: -90, axis: 'y', symbol: 'y', axes: { right: 'z', down: 'y', dashed: true }, fill: '#AFABAB', plain: true,
    dims: [
      ['h', -2, -1, 1, 20, 'a'], ['h', -1, 0, 1, 20, 'a'], ['h', 0, 1, 1, 20, 'a'], ['h', 1, 2, 1, 20, 'a'],
      ['v', 0.5, 1, -2, -18, 'a/2'], ['v', -0.5, 0.5, -2, -18, 'a'], ['v', -1, -0.5, -2, -18, 'a/2'],
    ],
    options: ['20/3', '50/9', '5', '11/2', '44/9', '6', '15/2', '14/3'],
  },
  {
    id: 'exam-2023-02-A3', exam: 'Basisprüfung 3/2/2023', question: 'A3', points: '2 Punkte',
    text: `Man ermittle das maximale Hauptflächenträgheitsmoment ${I('1')} des dargestellten Querschnitts.`,
    note: 'Die Raute ist höher als breit. Das Material liegt also weiter weg von der y-Achse, darum rechnest du um y. Die y-Achse teilt die Raute in zwei Dreiecke.',
    parts: [tri(1, 1, 0, 1 / 3, 'up'), tri(1, 1, 0, -1 / 3, 'down')],
    turn: 0, axis: 'y', symbol: '1', axes: { right: 'y', up: 'z', dashed: true }, fill: '#A6A6A6', plain: true,
    dims: [['v', 0, 1, -0.5, -22, 'a'], ['v', -1, 0, -0.5, -22, 'a'], ['h', -0.5, 0.5, -1, -18, 'a']],
    options: ['11/36', '8/3', '7/24', '1/18', '4/3', '1/12', '1/3', '1/6'],
  },
  {
    id: 'exam-2023-08-A3', exam: 'Basisprüfung 14/8/2023', question: 'A3', points: '1.5 Punkte',
    text: `Man ermittle das Flächenträgheitsmoment ${integral('z', 'y')} des dargestellten Querschnitts mit quadratischen Aussparungen.`,
    parts: [rect(4, 2, 0, 0), square45(1, -1, 0, -1), rect(1, 1, 1, 0, -1)],
    turn: 0, axis: 'z', symbol: 'z', axes: { right: 'z', down: 'y', dashed: true }, fill: '#F2F2F2',
    dims: [
      ['h', -2, 0, 1, 18, '2a'], ['h', 0, 2, 1, 18, '2a'], ['v', 0, 1, -2, -18, 'a'], ['v', -1, 0, -2, -18, 'a'],
      ['h', -2, -1, -1, -14, 'a'], ['dash', -1, 0, -1, -1.1], ['h', 0, 0.5, -1, -14, 'a/2'], ['dash', 0.5, -0.5, 0.5, -1.1],
      ['v', -1, -0.5, 2, 14, 'a/2'], ['dash', 1.5, -0.5, 2.1, -0.5], ['h', 0.5, 1.5, -0.3, 0, 'a'],
      ['l', -1.3536, -0.3536, -0.6464, 0.3536, 0, 'a', 0.75], ['arc', -1.7071, 0, 0.3, 0, 45, '45°'],
    ],
    options: ['11/6', '5/4', '3/2', '2', '5/2', '3', '5/6', '17/12'],
  },
  {
    id: 'exam-2024-01-A3', exam: 'Basisprüfung 27/1/2024', question: 'A3', points: '2 Punkte', caption: 'Querschnitt',
    text: `Man bestimme das Flächenträgheitsmoment ${I('z')} für den dargestellten Vollquerschnitt (mit der Breite <i>a</i> an der dünnsten Stelle). ${BEST}`,
    note: 'Rechne das volle Quadrat 2a × 2a und zieh links und rechts ein Dreieck ab. Die Grundseite der Dreiecke liegt aussen.',
    parts: [rect(2, 2, 0, 0), tri(2, 0.5, 0, 5 / 6, 'down', -1), tri(2, 0.5, 0, -5 / 6, 'up', -1)],
    outline: hourglass, dims: hourglassDims,
    turn: -90, axis: 'z', symbol: 'z', axes: { right: 'y', up: 'z' },
    options: ['23/48', '2/3', '1/6', '7/32', '1/4', '11/32', '5/16', '5/8'],
  },
  {
    id: 'exam-2024-08-A3', exam: 'Prüfung 26/08/2024', question: 'A3', points: '1.5 Punkte',
    text: `Man bestimme das Flächenträgheitsmoment ${I('z')} für den dargestellten dünnwandigen Querschnitt (<i>t</i> ≪ <i>a</i>), der aus zwei rechteckigen Streifen (Dicke <i>t</i>, Länge √2<i>a</i>) zusammengesetzt ist. ${BEST}`,
    parts: [
      { type: 'strip', L: R2, h: 1, dir: 1, cy: 0, cz: 0.5, sign: 1 },
      { type: 'strip', L: R2, h: 1, dir: -1, cy: 0, cz: -0.5, sign: 1 },
    ],
    units: { along: 'a', perp: 'a', A: 'ta', I: 'ta³' }, fill: '#111111', plain: true,
    turn: 0, axis: 'z', symbol: 'z', axes: { right: 'z', down: 'y' },
    dims: [
      ['h', -0.5, 0.5, 1, 14, 'a'], ['v', 0, 1, -0.5, -18, 'a'], ['v', -1, 0, -0.5, -18, 'a'],
      ['arc', -0.5, 0, 0.85, -45, 0, '45°'], ['t', -0.22, 0.5, 't'],
    ],
    options: ['√2/3', '√2/12', '√2/6', '2√2/3', '5√2/6', '√2', '√2/4', '√2/2'],
  },
  Object.assign({}, drilled, {
    id: 'exam-2025-02-A4', exam: 'Prüfung 07/02/2025', question: 'A4', points: '1.5 Punkte',
    options: ['3π/4', 'π/2', 'π/4', 'π', '5π/4', '3π/8', '5π/8', '7π/20', '3π/20'],
  }),
  {
    id: 'exam-2025-08-A5', exam: 'Prüfung 20/08/2025', question: 'A5', points: '1.5 Punkte', caption: 'Querschnitt',
    text: `Man bestimme das Flächenträgheitsmoment ${I('y')} für den dargestellten rechteckigen Querschnitt (Höhe <i>a</i>, Breite √3<i>a</i>), dessen Symmetrieachsen um 30° bezüglich der y-Achse geneigt sind. Hinweis: sin(30°) = 1/2, cos(30°) = √3/2`,
    parts: [{ type: 'tilted', b: R3, h: 1, angle: -30, cy: 0, cz: 0, sign: 1 }],
    turn: 0, axis: 'y', symbol: 'y', axes: { right: 'y', up: 'z', extra: [[-30, ''], [60, '']] },
    dims: [
      ['l', -1, 0, -0.5, R3 / 2, 16, 'a'], ['l', 0.5, -R3 / 2, -1, 0, 16, '√3a'], ['arc', 0, 0, 1.2, -30, 0, '30°'],
    ],
    options: ['1/4', '1/12', '3/8', '√5/8', '√3/4', '5√3/24', '1/8', '√3/12', '√3/8'],
  },
];

for (const t of EXAM_TASKS) Object.assign(t, { source: 'exam', level: 2, title: `${t.exam}, Frage ${t.question}` });
window.InertiaExamTasks = EXAM_TASKS;
})();
