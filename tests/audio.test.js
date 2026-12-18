import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAudio, seamless, even, HALL_SOUND, HALL_LOUDNESS } from '../audio.js';

// A stand-in for the browser's AudioContext that only remembers what was built and how it was wired.
function fakeAudio(recording) {
    const nodes = [];
    const param = (value = 0) => ({ value, set: [], setValueAtTime(v) { this.value = v; this.set.push(v); }, exponentialRampToValueAtTime() { }, linearRampToValueAtTime() { }, setTargetAtTime(v, at, constant) { this.value = v; this.target = { v, constant }; } });
    const node = (kind, extra = {}) => { const n = { kind, to: [], connect(target) { this.to.push(target); return target; }, start(...at) { this.started = at; }, stop() { }, ...extra }; nodes.push(n); return n; };
    class Context {
        constructor() { this.sampleRate = 8000; this.currentTime = 0; this.state = 'running'; this.destination = node('destination'); }
        createGain() { return node('gain', { gain: param(1) }); }
        createOscillator() { return node('oscillator', { frequency: param(440), type: 'sine' }); }
        createBiquadFilter() { return node('filter', { frequency: param(), Q: param(), type: '' }); }
        createDynamicsCompressor() { return node('limiter', { threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); }
        createBuffer(channels, length, sampleRate) { const data = new Float32Array(length); return { length, sampleRate, getChannelData: () => data }; }
        createBufferSource() { return node('source', { buffer: null, loop: false }); }
        decodeAudioData(data, done, failed) { if (recording) done(recording); else failed(new Error('cannot decode')); }
        resume() { return Promise.resolve(); }
    }
    return { Context, nodes };
}
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setTimeout(resolve, 0)); };
// Two seconds of noise at 8 kHz with a loudness of about 0.2.
function noise(seconds = 2, sampleRate = 8000, level = .35) {
    const data = new Float32Array(seconds * sampleRate);
    let seed = 7;
    for (let i = 0; i < data.length; i++) { seed = (seed * 16807) % 2147483647; data[i] = (seed / 2147483647 * 2 - 1) * level; }
    return { sampleRate, getChannelData: () => data };
}
const rms = samples => Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);

test('the hall recording becomes a loop without a seam', () => {
    const sampleRate = 1000, length = 10 * sampleRate, fade = 1.5, trim = .7;
    // a slow wave with a drift, so that the raw ends do not meet
    const raw = Float32Array.from({ length }, (_, i) => Math.sin(i / 40) * .5 + i / length * .3);
    const loop = seamless(raw, sampleRate, fade, trim);
    const body = raw.subarray(trim * sampleRate, length - trim * sampleRate), n = body.length - fade * sampleRate;
    assert.equal(loop.length, n, 'the ends and the overlap are gone');
    // the last sample of the loop is followed by its first one: together they continue the recording
    assert.ok(Math.abs(loop[0] - body[n]) < .01, 'the first sample is where the recording went on after the last one');
    assert.ok(Math.abs(loop[n - 1] - body[n - 1]) < 1e-9);
    const step = i => Math.abs(loop[(i + 1) % n] - loop[i]);
    let largest = 0; for (let i = 0; i < n - 1; i++) largest = Math.max(largest, step(i));
    assert.ok(step(n - 1) <= largest * 1.5, 'no jump from the end back to the beginning');
    for (let i = fade * sampleRate; i < n; i += 97) assert.equal(loop[i], body[i], 'the rest is the recording itself');
    // short recordings still give a loop
    assert.ok(seamless(new Float32Array(900).fill(.1), sampleRate).length > 0);
});

test('loud knocks in the recording are turned down to the level of the murmur, the murmur itself is left alone', () => {
    const sampleRate = 8000, murmur = noise(4, sampleRate, .1).getChannelData(0), raw = new Float32Array(murmur);
    // two knocks: a single sharp one and a longer one
    for (let i = 0; i < 40; i++) raw[8000 + i] = (i % 2 ? -.8 : .8) * (1 - i / 40);
    for (let i = 0; i < 2400; i++) raw[20000 + i] *= 5;
    const out = even(raw, sampleRate, 3), usual = rms(murmur);
    let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v));
    assert.ok(peak <= usual * 3 * 1.15, `no moment louder than three times the usual (${(peak / usual).toFixed(2)})`);
    assert.ok(Math.max(...raw.map(Math.abs)) > usual * 8, 'the raw recording had such moments');
    let same = 0, calm = 0;
    for (let i = 0; i < raw.length; i++) if ((i < 7000 || (i > 9500 && i < 19000) || i > 23500)) { calm++; if (out[i] === raw[i]) same++; }
    assert.ok(same / calm > .995, 'away from the knocks nothing is changed');
    assert.ok(rms(out.subarray(20000, 22400)) > usual * .8, 'a loud stretch is turned down, not cut out');
    assert.deepEqual([...even(new Float32Array(10), sampleRate)], Array(10).fill(0), 'silence stays silence');
    assert.notEqual(even(raw, sampleRate), raw, 'the recording itself is not touched');
});

test('the hall murmur is fetched once, looped, kept away from the limiter and follows the level gently', async () => {
    const { Context, nodes } = fakeAudio(noise());
    const asked = [];
    const audio = createAudio(Context, async url => { asked.push(url); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; });
    audio.ambience(.7);
    assert.deepEqual(asked, [], 'nothing is loaded before the first touch');
    audio.unlock(); audio.unlock();
    await settle();
    assert.deepEqual(asked, [HALL_SOUND], 'one request, however often the screen is touched');
    const source = nodes.find(n => n.kind === 'source' && n.loop);
    assert.ok(source && source.started, 'a looping source is playing');
    const clean = source.to[0], gain = clean.to[0], destination = nodes.find(n => n.kind === 'destination');
    assert.deepEqual([clean.kind, clean.type, gain.kind], ['filter', 'highpass', 'gain'], 'the rumble is cut off first');
    assert.deepEqual(gain.to, [destination], 'straight to the output, not through the limiter of the signals');
    const loudness = level => gain.gain.value * rms(source.buffer.getChannelData(0)) / level;
    assert.ok(Math.abs(loudness(.7) - HALL_LOUDNESS) < .002, 'the level asked for before loading is taken up');
    audio.ambience(1);
    assert.ok(Math.abs(gain.gain.value * rms(source.buffer.getChannelData(0)) - HALL_LOUDNESS) < .002, 'a full hall has the fixed loudness, whatever the recording');
    assert.ok(gain.gain.target.constant >= .3, 'it swells slowly');
    audio.ambience(0);
    assert.equal(gain.gain.value, 0);
    assert.ok(gain.gain.target.constant <= .2, 'and stops quickly on a pause');
    audio.ambience(7); assert.ok(Math.abs(loudness(1) - HALL_LOUDNESS) < .002, 'never louder than a full hall');
    audio.ambience(-3); assert.equal(gain.gain.value, 0);
    audio.ambience(NaN); assert.equal(gain.gain.value, 0);
    assert.ok(HALL_LOUDNESS <= .1, 'the murmur stays far below the signals');
});

test('a shift goes on without the murmur when its file is missing or broken', async () => {
    for (const load of [async () => ({ ok: false }), async () => { throw new Error('offline'); }, async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }), undefined]) {
        const { Context, nodes } = fakeAudio(null);
        const audio = createAudio(Context, load);
        audio.unlock();
        audio.ambience(1);
        await settle();
        assert.equal(nodes.some(n => n.kind === 'source' && n.loop), false, 'no loop');
        audio.ambience(.5); audio.honk(); audio.bell();
        assert.equal(audio.state(), 'running');
    }
});

test("the cook's bell is one clear high stroke that rings on, unlike the till", async () => {
    const { Context, nodes } = fakeAudio(noise());
    const audio = createAudio(Context, undefined);
    audio.bell();
    const pitches = nodes.filter(n => n.kind === 'oscillator').map(n => n.frequency.set[0]);
    assert.ok(pitches.length >= 3, 'a struck bell: several partials');
    assert.ok(pitches.every(f => f >= 2000), 'all of it high enough for a phone speaker');
    assert.equal(Math.min(...pitches), 2637, 'its note');
    const before = nodes.length;
    audio.register();
    const till = nodes.slice(before).filter(n => n.kind === 'oscillator').map(n => n.frequency.set[0]);
    assert.ok(!till.includes(2637), 'the till rings on another note');
    assert.ok(till.some(f => f < 1000), 'and has its thump, which the bell has not');
});

test('the hall recording is in the game and is an MP3 a phone can decode', () => {
    const file = readFileSync(new URL(`../${HALL_SOUND}`, import.meta.url));
    assert.ok(file.length > 100000 && file.length < 600000, `a small file (${file.length} bytes)`);
    // ID3 tag first, then MPEG audio frames
    let at = 0;
    if (file.toString('latin1', 0, 3) === 'ID3') at = 10 + ((file[6] << 21) | (file[7] << 14) | (file[8] << 7) | file[9]);
    assert.equal(file[at], 0xFF);
    assert.equal(file[at + 1] & 0xE6, 0xE2, 'MPEG audio, layer 3');
});
