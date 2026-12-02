// Звуки синтезируются в браузере (Web Audio), файлов нет. Любая ошибка звука не должна ломать игру.
const TONES = {
  click: [[660, 0.05, 'triangle', 0.05]],
  buy: [[520, 0.07, 'triangle', 0.08], [780, 0.09, 'triangle', 0.08]],
  ok: [[523, 0.08, 'sine', 0.09], [659, 0.08, 'sine', 0.09], [784, 0.14, 'sine', 0.09]],
  rank: [[523, 0.1, 'sine', 0.1], [659, 0.1, 'sine', 0.1], [784, 0.1, 'sine', 0.1], [1047, 0.25, 'sine', 0.1]],
  error: [[180, 0.14, 'square', 0.04]],
};
export const SOUND_NAMES = Object.keys(TONES);
export function createSound() {
  let ctx = null, enabled = true, last = 0;
  function play(name) {
    if (!enabled || !TONES[name]) return;
    try {
      const now = performance.now(); if (name === 'click' && now - last < 60) return; last = now;
      if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ctx = new AC(); }
      if (ctx.state === 'suspended') ctx.resume();
      let at = ctx.currentTime;
      for (const [freq, dur, type, vol] of TONES[name]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        o.connect(g); g.connect(ctx.destination); o.start(at); o.stop(at + dur + 0.02); at += dur * 0.8;
      }
    } catch (e) { /* звук не критичен */ }
  }
  return { play, setEnabled: (v) => { enabled = !!v; } };
}
