import test from 'node:test';
import assert from 'node:assert/strict';
import { isPhoneViewport, isLandscape } from '../orientation.js';

test('recognizes a coarse-pointer phone viewport within the phone width threshold', () => {
  assert.equal(isPhoneViewport({ coarse: true, width: 430 }), true);
  assert.equal(isPhoneViewport({ coarse: false, width: 430 }), false);
  assert.equal(isPhoneViewport({ coarse: true, width: 1024 }), true);
  assert.equal(isPhoneViewport({ coarse: true, width: 1025 }), false);
});

test('requires landscape dimensions and rejects square or portrait viewports', () => {
  assert.equal(isLandscape(844, 390), true);
  assert.equal(isLandscape(390, 844), false);
  assert.equal(isLandscape(400, 400), false);
});
