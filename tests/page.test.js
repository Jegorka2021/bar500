import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('the main menu shows the record, not a version number', () => {
  const app = read('app.js');
  assert.match(app, /Rekord spropitného: \$\{record\} Kč<\/small>/);
  assert.doesNotMatch(app, /verze/i, 'the owner took the version out of the menu');
});

test('the page asks for the stylesheet and the script with the same ?v=, so phones load both anew', () => {
  const versions = [...read('index.html').matchAll(/(?:href|src)="[^"]+\?v=(\d+)"/g)].map(m => m[1]);
  assert.equal(versions.length, 2);
  assert.equal(versions[0], versions[1]);
});

test('the pickup panel at the bar is only as wide as its lines, and keeps that width while items come and go', () => {
  const css = read('style.css'), rule = /#pass \{([^}]*)\}/.exec(css)[1];
  assert.match(rule, /width:\s*max-content/, 'sized by its longest line, not by a fixed width');
  assert.match(rule, /max-width:\s*min\(300px, 42vw\)/, 'never wider than it used to be');
  assert.match(rule, /min-width:\s*min\(\d+px, 42vw\)/, 'a steady least width, so the buttons do not move under the finger');
  assert.doesNotMatch(rule, /(^|[;\s])width:\s*min\(/, 'no fixed width');
  assert.match(css, /#pass>b\+p \{[^}]*width:\s*0;[^}]*min-width:\s*100%/, 'a long hint wraps instead of widening the panel');
  // the countdown has room for two digits, so "12 s" and "9 s" make a line of one length
  assert.match(css, /#pass \.eta \{[^}]*min-width:\s*4ch/);
  assert.match(read('app.js'), /<span class="eta">\$\{Math\.ceil\(i\.left\)\} s<\/span>/);
});

test('the pause menu is in the middle of the screen, and leaving a shift is asked about in the game itself', () => {
  const app = read('app.js'), css = read('style.css');
  // every line and the buttons in the middle
  assert.match(app, /function pauseMenu\(\) \{\s*setOverlay\('[^']*Krátká přestávka\.[^']*', 'center'\);/);
  assert.match(css, /#overlay\.center \{[^}]*align-items:\s*center;[^}]*text-align:\s*center/);
  assert.match(css, /#overlay\.center \.buttons \{[^}]*justify-content:\s*center/);
  // No dialogs of the browser: a page inside the restaurant's site may not open one, and where one opens the
  // window loses focus, which paused the new shift right after "Znovu".
  assert.doesNotMatch(app.replace(/\/\/.*$/gm, ''), /\b(confirm|alert|prompt)\(/);
  assert.match(app, /Začít znovu\?/);
  assert.match(app, /Odejít do menu\?/);
  assert.match(app, /data-do="back"/);
  assert.match(app, /if \(action === 'back'\) pauseMenu\(\);/);
  // only the button of the question carries the "sure" mark; without it a running shift is asked about first
  assert.match(app, /game\?\.phase === 'playing' && !sure\) \{ askLeave\(action === 'restart'\); return; \}/);
});

test('the game moves on every device: nothing in it asks for the "reduce motion" setting', () => {
  // Many guests' phones report that setting (power saving, system animations turned off); the hall then stood
  // still like a photograph, on the restaurant's site and at the game's own address alike.
  for (const name of ['index.html', 'style.css', 'app.js', 'render.js', 'animations.js', 'engine.js', 'street.js', 'guests.js', 'viewport.js', 'audio.js', 'config.js']) {
    const code = read(name).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(code, /reduced-motion|reducedMotion/i, name);
  }
});
