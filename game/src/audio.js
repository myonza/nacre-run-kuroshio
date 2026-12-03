export class RaceAudio {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }
  init() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.18; this.master.connect(this.ctx.destination);
      this.engine = this.ctx.createOscillator(); this.engine.type = 'sawtooth';
      this.filter = this.ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 500;
      this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
      this.engine.connect(this.filter); this.filter.connect(this.engineGain); this.engineGain.connect(this.master); this.engine.start();
      this.sub = this.ctx.createOscillator(); this.sub.type = 'triangle';
      this.subGain = this.ctx.createGain(); this.subGain.gain.value = 0;
      this.sub.connect(this.subGain); this.subGain.connect(this.master); this.sub.start();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  update(speed, maxSpeed, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, ratio = Math.min(speed / maxSpeed, 1);
    this.engine.frequency.setTargetAtTime(48 + ratio * 145, t, 0.05);
    this.sub.frequency.setTargetAtTime(24 + ratio * 42, t, 0.08);
    this.filter.frequency.setTargetAtTime(260 + ratio * 1100, t, 0.06);
    this.engineGain.gain.setTargetAtTime(active ? 0.14 + ratio * 0.14 : 0, t, 0.08);
    this.subGain.gain.setTargetAtTime(active ? 0.12 : 0, t, 0.08);
  }
  beep(freq = 660, duration = 0.13, volume = 0.28) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'square'; o.frequency.value = freq; g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + duration);
  }
  finish() { this.beep(784, 0.18, 0.2); setTimeout(() => this.beep(988, 0.18, 0.2), 180); setTimeout(() => this.beep(1318, 0.5, 0.2), 360); }
  toggle() { this.enabled = !this.enabled; if (this.master) this.master.gain.value = this.enabled ? 0.18 : 0; return this.enabled; }
}
