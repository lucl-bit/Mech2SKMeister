/* Rendert Prüfungssysteme mit dem echten Spielcode als PNG, um sie neben die
 * Vorlage im Aufgabenblatt zu legen.
 *
 * Aufruf:  node tools/render_fixtures.js ZIELORDNER [ID-Teil] [--solution] [--phone]
 * Braucht Playwright mit Chromium (nicht Teil des Repos).
 */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const WEB = path.join(__dirname, '..', 'web');
const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const [outDir, filter = ''] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!outDir) { console.error('Zielordner fehlt'); process.exit(1); }
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(WEB, rel === '/' ? 'index.html' : rel);
    if (!file.startsWith(WEB) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  }).listen(0);
  const browser = await chromium.launch();
  const phone = flags.includes('--phone');
  const page = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1200, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${server.address().port}/`);
  const fixtures = JSON.parse(fs.readFileSync(path.join(WEB, 'data', 'fixtures.json'), 'utf8'));
  for (const fix of fixtures.filter((f) => f.id.includes(filter))) {
    const kinds = flags.includes('--solution') ? ['N', 'Q', 'M'] : ['M'];
    for (const kind of kinds) {
      await page.evaluate(async ({ fix, kind, solution }) => {
        window.__remoteFixtures = [fix];
        App.showDiagramGame('fachwerk');
        const game = App.diagramGame;
        game.sourceFilter = 'exams';
        await game.loadChallenge();
        game.kind = kind;
        game.showSolution = solution;
        game.draw();
      }, { fix, kind, solution: flags.includes('--solution') });
      const name = flags.includes('--solution') ? `${fix.id}_${kind}.png` : `${fix.id}.png`;
      await page.locator('#game-canvas-wrap').screenshot({ path: path.join(outDir, name) });
    }
  }
  await browser.close();
  server.close();
  if (errors.length) { console.error('Seitenfehler:', errors); process.exit(1); }
})();
