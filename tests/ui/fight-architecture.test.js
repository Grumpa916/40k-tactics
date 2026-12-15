import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL('../../src/ui/'+file, import.meta.url), 'utf8');
const MAX_BYTES = 50 * 1024;

for (const file of ['fight-screen.js', 'fight-tabletop-screen.js']) {
  test(file+' stays within the 50 KiB architecture guardrail', () => {
    const bytes = Buffer.byteLength(read(file), 'utf8');
    assert.ok(bytes <= MAX_BYTES,
      file+' is '+bytes+' bytes; extract a cohesive responsibility before exceeding '+MAX_BYTES);
  });
}

test('Fight entry point delegates the live tabletop screen to its focused owner', () => {
  assert.match(read('fight-screen.js'), /from ["']\.\/fight-tabletop-screen\.js["']/);
  assert.match(read('fight-screen.js'), /return createFightTabletopScreen\(/);
});

test('Fight tabletop coordinator retains focused workflow and shared combat rendering boundaries', () => {
  const screen = read('fight-tabletop-screen.js');
  assert.match(screen, /from ["']\.\.\/application\/fight-workflow\.js["']/);
  assert.match(screen, /from ["']\.\/combat-workspace\.js["']/);
  assert.match(screen, /from ["']\.\/combat-attack-reference\.js["']/);
  assert.match(screen, /from ["']\.\.\/application\/combat-activation-workflow\.js["']/);
});
