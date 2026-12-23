// 轻量八音盒音乐（Web Audio 合成，无需外部音频文件）
const MELODY = [
  // Jingle Bells 片段（音名, 拍数）
  ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['E5', 1], ['E5', 2],
  ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5],
  ['E5', 4],
  ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5],
  ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
  ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1],
  ['D5', 2], ['G5', 2],
];

const FREQ = {};
(() => {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  for (let oct = 3; oct <= 7; oct++) {
    names.forEach((n, i) => {
      const midi = (oct + 1) * 12 + i;
      FREQ[`${n}${oct}`] = 440 * Math.pow(2, (midi - 69) / 12);
    });
  }
})();

export class MusicBox {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.timer = null;
    this.step = 0;
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.22;
      // 简易混响感：延迟回声
      this.delay = this.ctx.createDelay(1.0);
      this.delay.delayTime.value = 0.26;
      const fb = this.ctx.createGain();
      fb.gain.value = 0.3;
      const wet = this.ctx.createGain();
      wet.gain.value = 0.3;
      this.master.connect(this.ctx.destination);
      this.master.connect(this.delay);
      this.delay.connect(fb);
      fb.connect(this.delay);
      this.delay.connect(wet);
      wet.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  _note(freq, time, dur) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const osc2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.value = freq * 2;
    g2.gain.value = 0.12;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.5, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, time + Math.max(dur * 0.95, 0.6));
    osc.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(this.master);
    osc.start(time);
    osc2.start(time);
    osc.stop(time + dur + 0.1);
    osc2.stop(time + dur + 0.1);
  }

  chime() {
    if (!this._ensureCtx() || !this.enabled) return;
    const now = this.ctx.currentTime;
    ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => this._note(FREQ[n], now + i * 0.09, 0.8));
  }

  sparkle() {
    if (!this._ensureCtx() || !this.enabled) return;
    const now = this.ctx.currentTime;
    ['G5', 'B5', 'D6', 'G6', 'B6'].forEach((n, i) => this._note(FREQ[n], now + i * 0.06, 0.7));
  }

  toggle() {
    if (!this._ensureCtx()) return false;
    this.enabled = !this.enabled;
    if (this.enabled) {
      this._scheduleLoop();
    } else if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    return this.enabled;
  }

  _scheduleLoop() {
    if (!this.enabled) return;
    const beat = 0.42;
    const now = this.ctx.currentTime + 0.05;
    let t = now;
    // 每次排 4 个音符
    for (let i = 0; i < 4; i++) {
      const [note, len] = MELODY[this.step % MELODY.length];
      this._note(FREQ[note], t, len * beat);
      // 柔和低音伴奏
      if (this.step % 4 === 0) {
        this._note(FREQ[note.replace(/[0-9]/, '3')] * 0.5 || FREQ.C4, t, len * beat * 2);
      }
      t += len * beat;
      this.step++;
    }
    const totalDur = (t - now) * 1000;
    this.timer = setTimeout(() => this._scheduleLoop(), totalDur - 80);
  }
}
