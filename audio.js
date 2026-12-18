// The sounds of a shift, synthesized on the spot: nothing to download, nothing that can fail to load on a phone.
// honk — the Fiat's horn, when an order is taken; register — the till, when a table pays;
// clink — plates and glasses, when a table is cleared.
// Everything sits above 400 Hz and goes through a limiter, so a phone speaker plays it loud and clean.
export function createAudio(Context = globalThis.AudioContext || globalThis.webkitAudioContext) {
    let context = null, master = null, hiss = null;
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
        return true;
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
    // 'running' once the phone lets the page play; 'off' before the first touch.
    const state = () => context ? context.state : 'off';
    return { unlock, honk, register, clink, state };
}
