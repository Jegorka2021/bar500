// The sounds of a shift. The signals are synthesized on the spot: nothing to download, nothing that can fail to
// load on a phone. honk — the Fiat's horn, when an order is taken; register — the till, when a table pays;
// clink — plates and glasses, when a table is cleared; bell — the cook's bell on the pass, when a dish is ready.
// They sit above 400 Hz and go through a limiter, so a phone speaker plays them loud and clean.
// ambience — the murmur of the hall: guests talking, glasses, the bar. It is the one recorded sound
// (assets/audio/hall.mp3, made with Higgsfield), looped quietly under everything else; if the file does not
// arrive, the shift simply stays without it.
export const HALL_SOUND = 'assets/audio/hall.mp3';
// The hall murmur at full level has this loudness (RMS, 1 = full scale): well under the signals, which peak near .8.
export const HALL_LOUDNESS = .07;

// A recording made into a loop without a seam: its ends are dropped (they may fade), and the last `fade` seconds
// are blended into the first ones, so that the end of the result leads straight into its beginning.
// samples: Float32Array of one channel. Returns a new Float32Array.
export function seamless(samples, sampleRate, fade = 1.5, trim = .7) {
    const cut = Math.min(Math.round(trim * sampleRate), Math.floor(samples.length / 8)), body = samples.subarray(cut, samples.length - cut);
    const x = Math.min(Math.round(fade * sampleRate), Math.floor(body.length / 3)), n = body.length - x, out = new Float32Array(n);
    out.set(body.subarray(0, n));
    // equal power: the beginning comes in as the tail goes out
    for (let i = 0; i < x; i++) { const t = (i + .5) / x * Math.PI / 2; out[i] = body[i] * Math.sin(t) + body[n + i] * Math.cos(t); }
    return out;
}

// A recording of a hall has a few loud knocks in it — a glass put down, a chair. Every moment that rises above
// `ceiling` times the usual loudness is turned down to that, so the murmur stays a murmur and nothing in it can
// be taken for one of the game's own signals. Returns a new Float32Array.
export function even(samples, sampleRate, ceiling = 3) {
    const n = samples.length, piece = Math.max(1, Math.round(.05 * sampleRate)), levels = [];
    for (let t = 0; t + piece <= n; t += piece) { let sum = 0; for (let i = t; i < t + piece; i++) sum += samples[i] * samples[i]; levels.push(Math.sqrt(sum / piece)); }
    levels.sort((a, b) => a - b);
    const limit = ceiling * (levels[Math.floor(levels.length / 2)] || 0), out = new Float32Array(samples);
    if (!(limit > 0)) return out;
    // How loud it is around each sample: the peaks, dying away over 60 ms after them and rising 2 ms before them,
    // so that the turning down neither clicks nor pumps.
    const loud = new Float32Array(n), after = Math.exp(-1 / (.06 * sampleRate)), before = Math.exp(-1 / (.002 * sampleRate));
    for (let i = 0, e = 0; i < n; i++) { e = Math.max(Math.abs(samples[i]), e * after); loud[i] = e; }
    for (let i = n - 1, e = 0; i >= 0; i--) { e = Math.max(loud[i], e * before); if (e > limit) out[i] = samples[i] * limit / e; }
    return out;
}

export function createAudio(Context = globalThis.AudioContext || globalThis.webkitAudioContext, load = globalThis.fetch?.bind(globalThis)) {
    let context = null, master = null, hiss = null;
    // The hall murmur: wanted level (0…1), the loop once it is loaded, and whether loading has begun.
    let hallLevel = 0, hall = null, hallAsked = false;
    // Has to run inside a touch or a click: browsers start audio only then, and an iPhone stops it again
    // after a call or a locked screen. Calling it on every touch brings the sound back.
    function unlock() {
        if (!Context) return false;
        if (!context) {
            // iPhone: Web Audio follows the ring/silent switch unless the page says it plays media.
            try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { }
            context = new Context();
            const limiter = context.createDynamicsCompressor();
            limiter.threshold.value = -9; limiter.knee.value = 6; limiter.ratio.value = 12;
            limiter.attack.value = .003; limiter.release.value = .12;
            master = context.createGain();
            master.gain.value = .9;
            master.connect(limiter);
            limiter.connect(context.destination);
            // Half a second of white noise for clicks and ticks.
            hiss = context.createBuffer(1, Math.round(context.sampleRate / 2), context.sampleRate);
            const samples = hiss.getChannelData(0);
            for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        }
        if (context.state !== 'running') context.resume?.()?.catch?.(() => { });
        loadHall();
        return true;
    }
    // Fetches and decodes the murmur once, in the background, and starts the loop at the wanted level.
    function loadHall() {
        if (hallAsked || !load) return;
        hallAsked = true;
        Promise.resolve().then(() => load(HALL_SOUND))
            .then(response => response.ok ? response.arrayBuffer() : Promise.reject(new Error('no hall sound')))
            // Old Safari knows only the callback form of decodeAudioData.
            .then(data => new Promise((resolve, reject) => { const p = context.decodeAudioData(data, resolve, reject); p?.catch?.(reject); }))
            .then(recording => {
                const samples = seamless(even(recording.getChannelData(0), recording.sampleRate), recording.sampleRate);
                let power = 0;
                for (let i = 0; i < samples.length; i++) power += samples[i] * samples[i];
                const buffer = context.createBuffer(1, samples.length, recording.sampleRate), source = context.createBufferSource(), gain = context.createGain(), clean = context.createBiquadFilter();
                buffer.getChannelData(0).set(samples);
                source.buffer = buffer;
                source.loop = true;
                gain.gain.value = 0;
                // No rumble, and straight to the output: the limiter of the signals must not pump the murmur up and down.
                clean.type = 'highpass';
                clean.frequency.value = 140;
                source.connect(clean);
                clean.connect(gain);
                gain.connect(context.destination);
                source.start();
                hall = { gain, unit: HALL_LOUDNESS / Math.max(1e-4, Math.sqrt(power / samples.length)) };
                ambience(hallLevel);
            })
            .catch(() => { });
    }
    // The murmur of the hall at `level` (0 = silent, 1 = a full hall). It follows gently, never with a jump.
    function ambience(level) {
        hallLevel = Math.max(0, Math.min(1, Number(level) || 0));
        if (hall && context) hall.gain.gain.setTargetAtTime(hallLevel * hall.unit, context.currentTime, hallLevel ? .5 : .12);
    }
    // One note: rises to `level` in `attack` seconds, then dies away over `decay`.
    function tone(type, frequency, at, level, decay, { attack = .004, slide = 1, into = master } = {}) {
        const osc = context.createOscillator(), gain = context.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, at);
        if (slide !== 1) osc.frequency.exponentialRampToValueAtTime(frequency * slide, at + decay);
        gain.gain.setValueAtTime(.0001, at);
        gain.gain.exponentialRampToValueAtTime(level, at + attack);
        gain.gain.exponentialRampToValueAtTime(.0001, at + attack + decay);
        osc.connect(gain);
        gain.connect(into);
        osc.start(at);
        osc.stop(at + attack + decay + .02);
    }
    // A tick of filtered noise: the mechanical part of a sound.
    function tick(at, frequency, level, decay, q = 1.2) {
        const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
        source.buffer = hiss;
        filter.type = 'bandpass';
        filter.frequency.value = frequency;
        filter.Q.value = q;
        gain.gain.setValueAtTime(level, at);
        gain.gain.exponentialRampToValueAtTime(.0001, at + decay);
        source.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        source.start(at, Math.random() * .2, decay + .02);
    }
    // A struck piece of metal, china or glass: a few partials that are not multiples of each other.
    function ring(at, frequency, level, decay, partials = [[1, 1], [2.76, .5], [5.4, .25]]) {
        for (const [ratio, share] of partials) tone('sine', frequency * ratio, at, level * share, decay / Math.sqrt(ratio), { attack: .002 });
    }

    // Two short blasts of a small two-tone horn. A horn holds its note and then stops dead,
    // so it has its own envelope instead of the dying one of tone().
    function honk() {
        if (!unlock()) return;
        const now = context.currentTime + .01, soften = context.createBiquadFilter();
        soften.type = 'lowpass';
        soften.frequency.value = 2600;
        soften.connect(master);
        for (const at of [now, now + .2]) for (const [frequency, level] of [[494, .34], [415, .28]]) {
            const osc = context.createOscillator(), gain = context.createGain(), held = .13;
            osc.type = 'square';
            osc.frequency.setValueAtTime(frequency, at);
            osc.frequency.linearRampToValueAtTime(frequency * .985, at + held);
            gain.gain.setValueAtTime(.0001, at);
            gain.gain.exponentialRampToValueAtTime(level, at + .012);
            gain.gain.setValueAtTime(level, at + held);
            gain.gain.exponentialRampToValueAtTime(.0001, at + held + .035);
            osc.connect(gain);
            gain.connect(soften);
            osc.start(at);
            osc.stop(at + held + .06);
        }
    }
    // The drawer of the till jumps out — "ka-ch" — and its bell rings.
    function register() {
        if (!unlock()) return;
        const now = context.currentTime + .01;
        tick(now, 1600, .7, .05);
        tone('triangle', 420, now, .3, .07, { slide: .5 });
        tick(now + .07, 3200, .5, .035, 2);
        ring(now + .12, 2093, .5, .9);
        ring(now + .12, 3136, .16, .5, [[1, 1], [2.4, .4]]);
        // Coins settling in the tray.
        for (const [after, frequency] of [[.3, 4700], [.36, 5600], [.45, 5100]]) ring(now + after, frequency, .09, .07, [[1, 1]]);
    }
    // Plates and glasses knocking together as they are stacked: a handful of quick, bright hits.
    function clink() {
        if (!unlock()) return;
        const now = context.currentTime + .01;
        let at = now;
        for (const [gap, frequency, level] of [[0, 1750, .5], [.075, 2620, .42], [.085, 2050, .46], [.13, 3300, .34], [.09, 1500, .4]]) {
            at += gap * (.8 + Math.random() * .4);
            const pitch = frequency * (.96 + Math.random() * .08);
            tick(at, pitch * 1.6, level * .55, .018, 3);
            ring(at, pitch, level * 1.15, .19, [[1, 1], [2.32, .55], [3.86, .3], [5.9, .14]]);
        }
    }
    // The cook's bell on the pass — "cink": one clear stroke that rings on. Higher and purer than the till's bell,
    // with no rattle before it.
    function bell() {
        if (!unlock()) return;
        const now = context.currentTime + .01;
        tick(now, 5200, .3, .012, 2);
        ring(now, 2637, .5, 1.4, [[1, 1], [2, .2], [2.76, .28], [5.4, .1]]);
    }
    // 'running' once the phone lets the page play; 'off' before the first touch.
    const state = () => context ? context.state : 'off';
    return { unlock, honk, register, clink, bell, ambience, state };
}
