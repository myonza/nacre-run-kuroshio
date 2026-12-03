import { WIDTH, HEIGHT, TOTAL_LAPS, TRACK_WIDTH, clamp, mod, lerp } from './config.js';
import { Track } from './track.js';
import { CARS } from './cars.js';
import { RaceAudio } from './audio.js';
import { renderGarage, renderRace, renderResults } from './renderer.js';

const canvas = document.querySelector('#game');
const ctx = canvas.getContext('2d', { alpha: false });
ctx.imageSmoothingEnabled = true;
const track = new Track();
const audio = new RaceAudio();
const params = new URLSearchParams(location.search);
const preview = params.get('preview');

const AI_NAMES = ['MARA VOSS', 'JUNO PARK', 'RAFA COSTA', 'NOVA REED', 'ELI SANTOS', 'SORA VALE'];
const AI_CARS = [CARS[1], CARS[2], CARS[0], CARS[1], CARS[0], CARS[2]];
const keys = new Set();
const pointer = { active: false, x: 0, y: 0 };

class Game {
  constructor() {
    this.state = 'garage';
    this.selectedIndex = 0;
    this.selectedCar = CARS[0];
    this.raceTime = 0;
    this.bestLap = Infinity;
    this.countdown = 0;
    this.paused = false;
    this.lastCount = 4;
    this.results = [];
    this.preview = !!preview;
    this.visualTime = 0;
    this.racers = [];
  }
  get player() { return this.racers[0]; }
  get position() { return this.racers.filter(r => r.s > this.player.s).length + 1; }

  resetRace() {
    this.raceTime = 0; this.bestLap = Infinity; this.countdown = 3.65; this.paused = false; this.lastCount = 4; this.results = [];
    this.racers = [{
      player: true, name: 'YOU', car: this.selectedCar, color: this.selectedCar.color, accent: this.selectedCar.accent,
      s: 0, lateral: -27, speed: 0, lateralVel: 0, steer: 0, slip: 0, lapStart: 0, lap: 0,
      finishTime: null, boosting: false, offroad: false, braking: false, gear: 1
    }];
    for (let i = 0; i < 6; i++) {
      const car = AI_CARS[i];
      this.racers.push({
        player: false, name: AI_NAMES[i], car, color: car.color, accent: car.accent,
        s: -38 - Math.floor(i / 2) * 54, lateral: i % 2 ? 28 : -28, speed: 0,
        lateralVel: 0, steer: 0, slip: 0, lapStart: 0, lap: 0, finishTime: null,
        skill: [0.94, 0.91, 0.89, 0.87, 0.85, 0.83][i], seed: i * 1.71 + 0.4
      });
    }
    this.state = 'racing';
  }
  start() { audio.init(); audio.beep(440, 0.08); this.resetRace(); }
  restart() { audio.init(); this.resetRace(); }
  garage() { this.state = 'garage'; this.racers = []; audio.update(0, 1, false); }

  formatTime(seconds) {
    if (!Number.isFinite(seconds)) return '--:--.---';
    const ms = Math.max(0, Math.floor(seconds * 1000));
    return `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
  }

  update(dt) {
    if (this.state !== 'racing' || this.paused || this.preview) return;
    this.raceTime += dt;
    if (this.countdown > 0) {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown);
      if (n !== this.lastCount) { this.lastCount = n; audio.beep(n > 0 ? 520 : 980, n > 0 ? 0.1 : 0.3); }
      this.racers.forEach(r => r.speed = Math.max(0, r.speed - 60 * dt));
      if (this.countdown <= 0) audio.beep(980, 0.28);
      return;
    }
    this.updatePlayer(dt);
    for (let i = 1; i < this.racers.length; i++) this.updateAI(this.racers[i], dt);
    this.resolveContacts();
    this.racers.forEach(r => {
      r.lap = clamp(Math.floor(r.s / track.length), 0, TOTAL_LAPS);
      r.progress = clamp((r.lap * track.length + mod(r.s, track.length)) / (TOTAL_LAPS * track.length), 0, 1);
      r.sector = Math.min(2, Math.floor(mod(r.s, track.length) / (track.length / 3)));
    });
    if (this.player.s >= track.length * TOTAL_LAPS) this.finishRace();
  }

  updatePlayer(dt) {
    const p = this.player;
    const up = keys.has('KeyW') || keys.has('ArrowUp');
    const down = keys.has('KeyS') || keys.has('ArrowDown');
    const left = keys.has('KeyA') || keys.has('ArrowLeft');
    const right = keys.has('KeyD') || keys.has('ArrowRight');
    const handbrake = keys.has('Space');
    p.throttle = up || pointer.active ? 1 : 0;
    p.braking = down;
    let steer = (right ? 1 : 0) - (left ? 1 : 0);
    if (pointer.active && !steer) steer = clamp((pointer.x - WIDTH / 2) / 270, -1, 1);
    p.steer += (steer - p.steer) * Math.min(1, dt * 10);
    p.offroad = Math.abs(p.lateral) > TRACK_WIDTH / 2 - 8;
    const curve = track.curvature(p.s);
    const max = p.car.maxSpeed * (p.offroad ? 0.43 : 1);
    if (p.throttle) p.speed += p.car.acceleration * (1 - p.speed / (p.car.maxSpeed * 1.08)) * dt;
    if (p.braking) p.speed -= 265 * dt;
    if (handbrake) p.speed -= 115 * dt;
    p.speed -= (8 + p.speed * 0.11 + curve * p.speed * 1.2) * dt;
    if (p.speed > max) p.speed -= (p.speed - max) * 2.5 * dt;
    p.speed = clamp(p.speed, 0, p.car.maxSpeed * 1.05);
    const speedRatio = clamp(p.speed / 110, 0, 1);
    const grip = p.car.grip * (handbrake ? 1.45 : 1);
    p.lateralVel += p.steer * grip * 50 * speedRatio * dt;
    p.lateralVel *= Math.exp(-dt * (handbrake ? 2.5 : 5.2));
    p.lateral = clamp(p.lateral + p.lateralVel * dt, -TRACK_WIDTH / 2 - 95, TRACK_WIDTH / 2 + 95);
    if (Math.abs(p.lateral) > TRACK_WIDTH / 2 + 50) { p.speed -= 100 * dt; p.lateralVel *= 0.95; }
    const oldS = p.s;
    p.s += p.speed * dt;
    p.slip = lerp(p.slip, p.steer * clamp(p.speed / 200, 0, 1) * (handbrake ? 1.8 : 0.65), dt * 7);
    p.boosting = !p.offroad && p.speed > 260 && Math.abs(p.lateral) < 24 && curve < 0.15;
    p.gear = clamp(Math.ceil(p.speed / 57), 1, 6);
    this.checkLap(p, oldS);
    audio.update(p.speed, p.car.maxSpeed, true);
  }

  checkLap(r, oldS) {
    const oldLap = Math.floor(oldS / track.length), newLap = Math.floor(r.s / track.length);
    if (newLap > oldLap && newLap <= TOTAL_LAPS) {
      const lapTime = this.raceTime - r.lapStart;
      if (r.player) { this.bestLap = Math.min(this.bestLap, lapTime); audio.beep(880, 0.16, 0.2); }
      r.lapStart = this.raceTime;
      if (newLap === TOTAL_LAPS && r.player) r.finishTime = this.raceTime;
    }
  }

  updateAI(r, dt) {
    if (r.finishTime !== null) { r.speed *= Math.exp(-dt); return; }
    const curve = track.curvature(r.s + 30);
    const player = this.player;
    const gap = player.s - r.s;
    let target = r.car.maxSpeed * r.skill * (1 - curve * 1.7);
    if (gap > 30 && gap < 230) target *= 1.045;
    if (gap < -40 && gap > -250) target *= 0.96;
    r.speed += (target - r.speed) * dt * (r.speed < target ? 0.85 : 2.1);
    r.speed = Math.max(0, r.speed);
    let lane = Math.sin(r.s * 0.0024 + r.seed) * 26;
    // Make a clean pass when close behind another car.
    for (const other of this.racers) {
      if (other === r) continue;
      const d = other.s - r.s;
      if (d > 0 && d < 80 && Math.abs(other.lateral - r.lateral) < 30) lane = other.lateral > 0 ? -37 : 37;
    }
    r.lateralVel += ((lane - r.lateral) * 3.2 - r.lateralVel * 4) * dt;
    r.lateral = clamp(r.lateral + r.lateralVel * dt, -TRACK_WIDTH / 2 + 15, TRACK_WIDTH / 2 - 15);
    r.steer = clamp(r.lateralVel / 40, -1, 1); r.slip = r.steer * 0.4;
    r.braking = target < r.speed - 20;
    const oldS = r.s; r.s += r.speed * dt;
    r.lap = clamp(Math.floor(r.s / track.length), 0, TOTAL_LAPS);
    r.progress = clamp((r.lap * track.length + mod(r.s, track.length)) / (TOTAL_LAPS * track.length), 0, 1);
    r.sector = Math.min(2, Math.floor(mod(r.s, track.length) / (track.length / 3)));
    this.checkLap(r, oldS);
    if (r.s >= TOTAL_LAPS * track.length && r.finishTime === null) r.finishTime = this.raceTime;
  }

  resolveContacts() {
    for (let i = 0; i < this.racers.length; i++) for (let j = i + 1; j < this.racers.length; j++) {
      const a = this.racers[i], b = this.racers[j];
      if (Math.abs(a.s - b.s) < 42 && Math.abs(a.lateral - b.lateral) < 25) {
        const side = Math.sign(a.lateral - b.lateral) || 1;
        a.lateral += side * 0.8; b.lateral -= side * 0.8;
        a.speed *= 0.994; b.speed *= 0.994;
      }
    }
  }

  finishRace() {
    const finish = this.raceTime;
    const ordered = [...this.racers].sort((a, b) => {
      if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
      if (a.finishTime !== null) return -1; if (b.finishTime !== null) return 1;
      return b.s - a.s;
    });
    this.results = ordered.map((r, i) => {
      const time = r.finishTime ?? finish + Math.max(0, (TOTAL_LAPS * track.length - r.s) / Math.max(r.speed, 180));
      return { ...r, carName: r.car.name, position: i + 1, timeText: this.formatTime(time), totalTime: time };
    });
    this.state = 'finished'; audio.update(0, 1, false); audio.finish();
  }
}

const game = new Game();

function selectCar(index) {
  game.selectedIndex = mod(index, CARS.length);
  game.selectedCar = CARS[game.selectedIndex];
  audio.init(); audio.beep(440 + game.selectedIndex * 110, 0.06, 0.15);
}

function isInside(x, y, rx, ry, rw, rh) { return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh; }
function pointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: (e.clientX - rect.left) * WIDTH / rect.width, y: (e.clientY - rect.top) * HEIGHT / rect.height };
}

canvas.addEventListener('pointerdown', e => {
  const p = pointerPos(e); pointer.x = p.x; pointer.y = p.y; audio.init();
  if (game.state === 'garage') {
    const cardW = 410, gap = 25;
    for (let i = 0; i < 3; i++) if (isInside(p.x, p.y, 52 + i * (cardW + gap), 377, cardW, 277)) selectCar(i);
    if (isInside(p.x, p.y, 52, 688, 410, 68)) game.start();
  } else if (game.state === 'finished') {
    if (isInside(p.x, p.y, 495, 779, 450, 57)) game.restart();
    if (isInside(p.x, p.y, 615, 844, 210, 34)) game.garage();
  } else if (game.state === 'racing') {
    pointer.active = true;
  }
  canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener('pointermove', e => { const p = pointerPos(e); pointer.x = p.x; pointer.y = p.y; });
canvas.addEventListener('pointerup', () => pointer.active = false);
canvas.addEventListener('pointercancel', () => pointer.active = false);
window.addEventListener('blur', () => { keys.clear(); pointer.active = false; if (game.state === 'racing') game.paused = true; });

window.addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  audio.init();
  if (e.code === 'KeyM') audio.toggle();
  if (game.state === 'garage') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') selectCar(game.selectedIndex - 1);
    if (e.code === 'ArrowRight' || e.code === 'KeyD') selectCar(game.selectedIndex + 1);
    if (e.code === 'Enter' || e.code === 'Space') game.start();
  } else if (game.state === 'finished') {
    if (e.code === 'Enter' || e.code === 'KeyR') game.restart();
    if (e.code === 'KeyB' || e.code === 'Escape') game.garage();
  } else {
    if (e.code === 'Escape' || e.code === 'KeyP') game.paused = !game.paused;
    if (e.code === 'KeyR') game.restart();
  }
});
window.addEventListener('keyup', e => keys.delete(e.code));

function makePreview() {
  if (preview === 'garage') { game.state = 'garage'; return; }
  if (preview === 'finish') {
    game.resetRace(); game.preview = true;
    game.racers.forEach((r, i) => {
      r.s = track.length * 3 - (7 - i) * 55; r.lap = 2; r.progress = 1; r.speed = 0;
      r.finishTime = 102.48 + i * 1.37;
    });
    game.player.s = track.length * 3; game.player.progress = 1; game.player.finishTime = 102.48;
    game.raceTime = 102.48; game.bestLap = 31.824; game.countdown = 0;
    game.results = [...game.racers].sort((a, b) => a.finishTime - b.finishTime).map((r, i) => ({
      ...r, carName: r.car.name, position: i + 1, totalTime: r.finishTime, timeText: game.formatTime(r.finishTime)
    }));
    game.state = 'finished'; return;
  }
  if (preview === 'race') {
    game.resetRace(); game.preview = true; game.countdown = 0; game.raceTime = 68.42; game.bestLap = 32.91;
    // A deliberately spaced preview pack on the fast top straight. Only the player and
    // three AI cars are shown; the remaining field stays classified but off-camera.
    game.player.s = 7200; game.player.lateral = -10; game.player.speed = 267; game.player.steer = 0; game.player.lap = 1;
    game.player.progress = game.player.s / (track.length * TOTAL_LAPS); game.player.sector = 1; game.player.gear = 5; game.player.throttle = 1;
    game.player.previewScale = 2.15; game.player.previewVisible = true;
    const previewPack = [
      { s: 6900, lateral: 30 },
      { s: 7400, lateral: -30 },
      { s: 7600, lateral: 30 }
    ];
    game.racers.forEach((r, i) => {
      if (!i) return;
      const slot = previewPack[i - 1];
      r.previewVisible = !!slot;
      r.previewScale = 1.7;
      r.s = slot ? slot.s : game.player.s - 520 - (i - 4) * 90;
      r.lateral = slot ? slot.lateral : (i % 2 ? 28 : -28);
      r.speed = slot ? 250 + i * 5 : 180;
      r.lap = Math.floor(r.s / track.length);
      r.progress = r.s / (track.length * TOTAL_LAPS);
      r.sector = Math.min(2, Math.floor(mod(r.s, track.length) / (track.length / 3)));
    });
    game.state = 'racing';
  }
}

function frame(now) {
  const dt = Math.min((now - (frame.last || now)) / 1000, 0.033); frame.last = now;
  game.visualTime = now;
  game.update(dt);
  canvas.dataset.state = game.state;
  canvas.dataset.paused = String(game.paused);
  if (game.player) {
    canvas.dataset.lap = String(game.player.lap + 1);
    canvas.dataset.speed = String(Math.round(game.player.speed));
    canvas.dataset.position = String(game.position);
    canvas.dataset.lateral = game.player.lateral.toFixed(2);
  }
  if (game.state === 'garage') renderGarage(ctx, track, game);
  else if (game.state === 'racing') renderRace(ctx, track, game, now);
  else renderResults(ctx, track, game);
  requestAnimationFrame(frame);
}

document.querySelector('#loading')?.remove();
makePreview();
// Opt-in deterministic harness for local browser checks; normal play never exposes it.
if (params.get('test') === '1') {
  window.__nacreTest = Object.freeze({
    layout() {
      const zoom = 0.53, pad = TRACK_WIDTH / 2 + 17;
      const screen = (x, y) => ({ x: WIDTH / 2 + (x - track.center.x) * zoom, y: HEIGHT / 2 + 28 + (y - track.center.y) * zoom });
      const tl = screen(track.bounds.minX - pad, track.bounds.minY - pad);
      const br = screen(track.bounds.maxX + pad, track.bounds.maxY + pad);
      const vehicles = game.racers.filter(r => !game.preview || r.previewVisible !== false).map(r => {
        const scale = game.preview ? (r.previewScale || (r.player ? 2.15 : 1.7)) : 1.08;
        const car = track.world(r.s, r.lateral);
        const ps = screen(car.x, car.y);
        const c = Math.abs(Math.cos(car.angle)), s = Math.abs(Math.sin(car.angle));
        const hw = (42 * c + 25 * s) * scale * zoom;
        const hh = (42 * s + 25 * c) * scale * zoom;
        return {
          name: r.name, player: r.player, color: r.color, scale,
          left: ps.x - hw, top: ps.y - hh, right: ps.x + hw, bottom: ps.y + hh,
          roadClearance: TRACK_WIDTH / 2 - Math.abs(r.lateral) - 25 * scale
        };
      });
      return {
        track: { left: tl.x, top: tl.y, right: br.x, bottom: br.y },
        player: vehicles.find(v => v.player),
        vehicles,
        hud: [
          { name: 'brand', left: 30, top: 20, right: 240, bottom: 80 },
          { name: 'lap', left: 560, top: 24, right: 850, bottom: 106 },
          { name: 'position', left: 1228, top: 24, right: 1402, bottom: 106 },
          { name: 'minimap', left: 26, top: 627, right: 366, bottom: 822 },
          { name: 'speed', left: 1008, top: 620, right: 1402, bottom: 830 },
          { name: 'controls', left: 420, top: 846, right: 930, bottom: 882 }
        ]
      };
    },
    step(seconds, throttle = false, autopilot = false) {
      if (throttle) keys.add('KeyW');
      const frames = Math.ceil(seconds * 60);
      for (let i = 0; i < frames; i++) {
        if (autopilot && game.player) {
          keys.delete('KeyA'); keys.delete('KeyD');
          if (game.player.lateral > -12) keys.add('KeyA');
          else if (game.player.lateral < -38) keys.add('KeyD');
        }
        game.update(1 / 60);
      }
      keys.delete('KeyW'); keys.delete('KeyA'); keys.delete('KeyD');
      return { state: game.state, lap: game.player?.lap, s: game.player?.s, speed: game.player?.speed, lateral: game.player?.lateral, finishTime: game.player?.finishTime, position: game.position, results: game.results.length, drivers: game.results.map(r => ({ name: r.name, car: r.carName })) };
    }
  });
}
requestAnimationFrame(frame);
