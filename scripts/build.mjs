import { cp, mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const outDir = join(repoRoot, 'dist');
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

for (const name of ['index.html', 'account.html', 'battle.html', 'charge.html', 'shooting.html', 'supabase-cloud-check.html', 'terrain-preview.html', 'advisor-ipad-test.html', '_headers', 'manifest.webmanifest']) {
  await cp(join(repoRoot, name), join(outDir, name));
}

async function copyTree(src, dest) {
  await mkdir(dest, { recursive: true });
  for (const entry of await readdir(src, { withFileTypes: true })) {
    if (entry.name.endsWith('.test.js')) continue;
    const from = join(src, entry.name);
    const to = join(dest, entry.name);
    if (entry.isDirectory()) await copyTree(from, to);
    else await cp(from, to);
  }
}

await copyTree(join(repoRoot, 'src'), join(outDir, 'src'));
await copyTree(join(repoRoot, 'icons'), join(outDir, 'icons'));
// A cached Fight or Shooting controller can still import the previous forecast.
// Resolve those nested imports at the page level, before the first module loads.
const modules = ['./src/engine/combat-transitions.js', './src/rules/attack-casualties.js',
  './src/rules/overwatch-interrupt.js', './src/rules/live-casualty-loadout.js',
  './src/ui/movement-screen.js', './src/ui/overwatch-interrupt-controls.js',
  './src/ui/incoming-damage-forecast-view.js', './src/rules/incoming-damage-comparison.js'];
modules.push("./src/engine/state-transitions.js","./src/rules/battlefield-checkpoint.js","./src/ui/battlefield-checkpoint-view.js","./src/ui/endgame-review-screen.js");
modules.push("./src/ui/movement-threats.js", "./src/rules/uniform-weapon-sequence.js",
  "./src/rules/damage-outcome-distribution.js", "./src/rules/damage-mitigation.js");
modules.push("./src/ui/touch-number-input.js", "./src/ui/emergency-disembark-panel.js", "./src/engine/emergency-disembark-transitions.js", "./src/ui/battle-shell.js");
modules.push("./src/rules/emergency-disembark.js", "./src/engine/map-reserve-transitions.js");
modules.push('./src/ui/live-tactical-panel.js', './src/ui/combat-workspace.js', './src/ui/phase-army-roster.js');
modules.push('./src/ui/army-roster-panel.js', './src/ui/battlefield-map.js');
// Refresh deployment controls and transport validation together on installed iPads.
modules.push('./src/rules/deployment-transport-eligibility.js', './src/rules/disembark-modes.js',
  './src/engine/transport-exception-transitions.js', './src/engine/deployment-workspace-transitions.js',
  './src/engine/event-preparation-transitions.js', './src/ui/empty-transport-exceptions.js',
  './src/ui/deploy-begin-view.js', './src/ui/deploy-begin-screen.js', './src/ui/event-preparation-screen.js');
// Changing the official event map geometry must invalidate cached iPad controllers
// and source catalogs, not just the page HTML or unrelated combat modules.
modules.push('./src/data/event-companion-v14-ac-terrain-guides.js', './src/data/event-companion-map-catalog.js', './src/rules/event-companion-map-catalog.js',
  './src/data/event-companion-placement-review-status.js', './src/ui/terrain-placement-guide-model.js',
  './src/ui/terrain-placement-map.js', './src/ui/terrain-callout-layout.js', './src/ui/battle-setup-screen.js');
// Refresh Charge and Heroic Intervention together for installed iPad sessions.
modules.push('./src/engine/charge-transitions.js', './src/rules/fight-maneuvers.js',
  './src/ui/charge-tabletop-screen.js', './src/ui/charge-screen.js',
  './src/ui/heroic-quick-controls.js', './src/ui/fight-maneuver-controls.js');
modules.push('./src/rules/fight-engagement-state.js', './src/rules/shooting-engagement-rules.js',
  './src/ui/shooting-screen.js', './src/ui/engagement-correction-controls.js',
  './src/ui/selected-unit-quick-adjust.js', './src/ui/live-casualty-controls.js');
const styles = ['./src/ui/styles/combat-workspace.css', './src/ui/styles/custodes-theme.css',
  './src/ui/styles/army-builder.css'];
const hash = createHash('sha256');
for (const path of [...modules, ...styles]) hash.update(await readFile(join(outDir, path)));
const version = hash.digest('hex').slice(0, 16);
const imports = Object.fromEntries(modules.map(path => [path, path + '?v=' + version]));
const page = join(outDir, 'battle.html');
const html = (await readFile(page, 'utf8')).replace(/href="([^"?]+)\?v=[^"]+"/g,
  (link, path) => styles.includes(path) ? 'href="' + path + '?v=' + version + '"' : link);
await writeFile(page, html.replace('<script type="module">',
  '<script type="importmap">' + JSON.stringify({ imports }) + '</script>\n  <script type="module">'));
console.log('Built static Cloudflare Pages bundle in dist/');
