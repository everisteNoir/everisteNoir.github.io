const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

const engine = read('js/dot-swarm-engine.js');
const html = read('index.html');
const changelog = read('CHANGELOG.md');
const readme = read('README.md');
const notes = read('ENGINE-NOTES.md');
const project = read('PROJECT.md');
const report = read('TEST-REPORT.md');

assert.match(engine, /version: '6\.1\.1'/);
assert.match(engine, /get version\(\) \{ return '6\.1\.1'; \}/);
assert.match(engine, /const RULER_PALETTE = Object\.freeze\(/);
assert.match(engine, /rulerColorMode: 'fixed-dark-instrument'/);
assert.match(engine, /panel: 'rgba\(36,33,28,\.985\)'/);
assert.match(engine, /text: 'rgba\(244,235,217,\.93\)'/);
assert.match(engine, /marker: '#c56f64'/);

const rulerStart = engine.indexOf('function drawGuides(t = now())');
const rulerEnd = engine.indexOf('function drawHud()', rulerStart);
assert.ok(rulerStart >= 0 && rulerEnd > rulerStart, 'drawGuides() block must be discoverable');
const ruler = engine.slice(rulerStart, rulerEnd);
assert.match(ruler, /RULER_PALETTE\.panel/);
assert.match(ruler, /RULER_PALETTE\.edge/);
assert.match(ruler, /RULER_PALETTE\.text/);
assert.match(ruler, /RULER_PALETTE\.majorTick/);
assert.match(ruler, /RULER_PALETTE\.minorTick/);
assert.match(ruler, /RULER_PALETTE\.marker/);
assert.match(ruler, /RULER_PALETTE\.markerFill/);
assert.doesNotMatch(ruler, /activeThemeName|palette\.(?:paper|ink|muted|line|accent|guide|selection|placeholder)/,
  'ruler paint must not depend on active theme or page palette');

assert.match(html, /<title>Éveriste — Mathematics &amp; Magic<\/title>|<title>Éveriste — Mathematics & Magic<\/title>/);
assert.match(html, /<svg class="construction-svg"/);
assert.match(html, /tetractys-card/);
assert.match(html, /DDpdf/);
assert.match(html, /github\.com\/everisteNoir/);
assert.doesNotMatch(html, /data-solid|hero-solid|solids-grid|THEME_OCTAHEDRON|icosahedron|dodecahedron|tetrahedron|octahedron|Platonic solids|polyhedron/i,
  'portfolio must not ship the broken 3D/polyhedron illustration');

for (const [name, content] of Object.entries({
  'README.md': readme,
  'CHANGELOG.md': changelog,
  'ENGINE-NOTES.md': notes,
  'PROJECT.md': project,
  'TEST-REPORT.md': report
})) {
  assert.ok(content.length > 1000, `${name} must be a complete project document`);
  assert.match(content, /v6\.1\.1/);
}
assert.match(changelog, /## v3\.1/);
assert.match(changelog, /## v6\.0\.16/);
assert.match(changelog, /## v6\.1\.0/);
assert.match(changelog, /## v6\.1\.1/);
assert.match(notes, /## 29\. v6\.1\.1/);
assert.match(project, /Documentation preservation/);
assert.match(project, /RULER_PALETTE/);
assert.match(report, /fixed-dark-instrument/);

console.log('PASS: v6.1.1 engine API and fixed ruler palette');
console.log('PASS: ruler drawing has no active-theme/page-palette color dependency');
console.log('PASS: portfolio is polyhedron-free and retains 2D construction, Tetractys, DDpdf and GitHub');
console.log('PASS: README, complete historical CHANGELOG, ENGINE-NOTES, PROJECT and TEST-REPORT are restored');
