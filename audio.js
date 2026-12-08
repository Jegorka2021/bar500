export function createAudio() {
    let context = null, master = null;
    function unlock() {
        if (!context) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return false;
            context = new AudioContext();
            master = context.createGain();
            master.gain.value = 0.18;
            master.connect(context.destination);
        }
        if (context.state === 'suspended') context.resume();
        return true;
    }
    function honk() {
        if (!unlock()) return;
        const now = context.currentTime;
        for (const [index, frequency] of [392, 311].entries()) {
            const osc = context.createOscillator(), gain = context.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(frequency, now);
            osc.frequency.exponentialRampToValueAtTime(frequency * 0.92, now + 0.22);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.exponentialRampToValueAtTime(index ? 0.42 : 0.55, now + 0.025);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
            osc.connect(gain); gain.connect(master);
            osc.start(now); osc.stop(now + 0.3);
        }
    }
    return { unlock, honk };
}
