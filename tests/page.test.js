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
