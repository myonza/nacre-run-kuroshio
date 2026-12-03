import { WIDTH, HEIGHT, COLORS, TOTAL_LAPS, TRACK_WIDTH, clamp } from './config.js';
import { drawEnvironment, drawTrack } from './track.js';
import { CARS, drawCar } from './cars.js';

const mono = (size, weight = 400) => `${weight} ${size}px "Courier New", monospace`;
const sans = (size, weight = 400) => `${weight} ${size}px Arial, Helvetica, sans-serif`;

function text(ctx, str, x, y, size, color, align = 'left', weight = 400, font = 'sans') {
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.font = font === 'mono' ? mono(size, weight) : sans(size, weight); ctx.fillText(String(str), x, y);
}

function wrapText(ctx, str, x, y, maxWidth, lineHeight, size, color) {
  ctx.font = sans(size); ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const words = str.split(' ');
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      ctx.fillText(line, x, y); y += lineHeight; line = word;
    } else line = candidate;
  }
  if (line) ctx.fillText(line, x, y);
}

function rounded(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}

function brand(ctx, x, y, scale = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = COLORS.cyan; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(20, -18); ctx.lineTo(15, 0); ctx.lineTo(35, 0); ctx.lineTo(13, 24); ctx.lineTo(17, 7); ctx.lineTo(0, 7); ctx.closePath(); ctx.fill();
  text(ctx, 'NACRE', 47, 0, 26, COLORS.cream, 'left', 900);
  text(ctx, 'RUN', 48, 22, 15, COLORS.cyan, 'left', 700);
  ctx.restore();
}

function drawMinimap(ctx, track, racers, x, y, scale = 0.105) {
  rounded(ctx, x - 18, y - 18, 340, 195, 14, '#06111fe0', '#a9f3e425');
  text(ctx, 'KUROSHIO CAUSEWAY', x + 4, y + 2, 11, '#ffffff85', 'left', 700, 'mono');
  ctx.save(); ctx.translate(x + 4, y + 75); ctx.scale(scale, scale); ctx.translate(-960, -730);
  ctx.beginPath();
  track.points.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
  ctx.closePath(); ctx.strokeStyle = '#a9f3e425'; ctx.lineWidth = 50; ctx.stroke();
  ctx.strokeStyle = '#779caa'; ctx.lineWidth = 13; ctx.stroke();
  for (const r of racers) {
    const p = track.world(r.s);
    ctx.fillStyle = r.player ? COLORS.cream : r.color; ctx.beginPath(); ctx.arc(p.x, p.y, r.player ? 45 : 30, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  text(ctx, 'LIVE CIRCUIT MAP', x + 4, y + 159, 9, '#ffffff55', 'left', 400, 'mono');
}

function worldView(ctx, track, camera, zoom, time = 0, foreground = null) {
  ctx.save(); ctx.translate(WIDTH / 2, HEIGHT / 2 + 28); ctx.scale(zoom, zoom); ctx.translate(-camera.x, -camera.y);
  drawEnvironment(ctx, track, time);
  drawTrack(ctx, track);
  if (foreground) foreground(ctx);
  ctx.restore();
}

function drawRacers(ctx, track, racers, preview = false) {
  const sorted = [...racers].sort((a, b) => b.s - a.s);
  for (const r of sorted) {
    if (preview && r.previewVisible === false) continue;
    const p = track.world(r.s, r.lateral);
    const scale = preview ? (r.previewScale || (r.player ? 2.15 : 1.7)) : 1.08;
    if (preview) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
      ctx.fillStyle = `${r.color}2e`; ctx.beginPath(); ctx.ellipse(0, 0, 48, 30, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    drawCar(ctx, p.x, p.y, p.angle + r.slip * 0.09, r.color, r.accent, { player: r.player, braking: r.braking, scale });
    if (!preview && !r.player) text(ctx, r.car.number, p.x, p.y - 35, 14, '#ffffffaa', 'center', 700, 'mono');
  }
}

export function renderRace(ctx, track, game, now) {
  const p = game.player;
  // Fixed, centered panorama: the complete circuit and every car stay inside the safe frame.
  const zoom = 0.53;
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  worldView(ctx, track, track.center, zoom, game.preview ? 0 : now, ctx => drawRacers(ctx, track, game.racers, game.preview));
  const playerWorld = track.world(p.s, p.lateral);
  const playerX = WIDTH / 2 + (playerWorld.x - track.center.x) * zoom;
  const playerY = HEIGHT / 2 + 28 + (playerWorld.y - track.center.y) * zoom;
  const markerRadius = game.preview ? 52 : 25;
  ctx.strokeStyle = '#43dec9aa'; ctx.lineWidth = game.preview ? 3 : 2; ctx.beginPath(); ctx.arc(playerX, playerY, markerRadius, 0, Math.PI * 2); ctx.stroke();
  text(ctx, 'YOU', playerX, playerY - markerRadius - 12, game.preview ? 12 : 10, COLORS.cyan, 'center', 700, 'mono');

  const vig = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 300, WIDTH / 2, HEIGHT / 2, 850);
  vig.addColorStop(0, '#020a1300'); vig.addColorStop(1, '#020a1388'); ctx.fillStyle = vig; ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Top HUD: three separated, non-overlapping panels.
  brand(ctx, 38, 35, 0.86);
  rounded(ctx, 560, 24, 290, 82, 12, '#06111fe8', '#a9f3e425');
  text(ctx, 'LAP', 586, 47, 12, '#ffffff80', 'left', 700, 'mono');
  text(ctx, `${p.lap + 1}`, 586, 82, 42, COLORS.cream, 'left', 700, 'mono');
  text(ctx, `/ ${TOTAL_LAPS}`, 627, 84, 21, '#ffffff70', 'left', 400, 'mono');
  text(ctx, 'KUROSHIO NIGHT GP', 828, 48, 12, COLORS.cyan, 'right', 700, 'mono');
  text(ctx, game.formatTime(game.raceTime), 828, 82, 25, COLORS.cream, 'right', 700, 'mono');

  rounded(ctx, 1228, 24, 174, 82, 12, '#06111fe8', '#a9f3e425');
  text(ctx, 'POSITION', 1248, 47, 11, '#ffffff80', 'left', 700, 'mono');
  text(ctx, `${game.position}`, 1248, 82, 42, COLORS.cyan, 'left', 700, 'mono');
  text(ctx, `/ ${game.racers.length}`, 1293, 84, 21, '#ffffff70', 'left', 400, 'mono');

  rounded(ctx, 38, 124, 365, 5, 3, '#a9f3e425');
  rounded(ctx, 38, 124, 365 * p.progress, 5, 3, COLORS.cyan);
  text(ctx, `SECTOR ${p.sector + 1}/3`, 38, 148, 10, '#ffffff85', 'left', 700, 'mono');
  text(ctx, `${Math.round(p.progress * 100)}% RACE`, 403, 148, 10, '#ffffff85', 'right', 700, 'mono');

  drawMinimap(ctx, track, game.racers, 44, 645);

  // Speedometer is fully contained; controls have their own strip below it.
  const cx = 1205, cy = 714, radius = 82;
  rounded(ctx, 1008, 620, 394, 210, 22, '#06111fe8', '#a9f3e425');
  ctx.beginPath(); ctx.arc(cx, cy, radius, Math.PI * 0.78, Math.PI * 2.22);
  ctx.strokeStyle = '#a9f3e425'; ctx.lineWidth = 12; ctx.stroke();
  const t = clamp(p.speed / p.car.maxSpeed, 0, 1);
  ctx.beginPath(); ctx.arc(cx, cy, radius, Math.PI * 0.78, Math.PI * 0.78 + Math.PI * 1.44 * t);
  ctx.strokeStyle = t > 0.88 ? COLORS.coral : COLORS.cyan; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.stroke();
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * 0.78 + i / 8 * Math.PI * 1.44;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 67, cy + Math.sin(a) * 67); ctx.lineTo(cx + Math.cos(a) * 74, cy + Math.sin(a) * 74);
    ctx.strokeStyle = '#ffffff70'; ctx.lineWidth = 2; ctx.stroke();
  }
  text(ctx, Math.round(p.speed), cx, cy - 2, 58, COLORS.cream, 'center', 700, 'mono');
  text(ctx, 'KM/H', cx, cy + 38, 11, '#ffffff80', 'center', 700, 'mono');
  text(ctx, 'GEAR', 1038, 654, 10, '#ffffff70', 'left', 700, 'mono');
  text(ctx, p.gear || 'N', 1038, 691, 32, COLORS.cyan, 'left', 700, 'mono');
  text(ctx, p.offroad ? 'OFF TRACK' : p.boosting ? 'SLIPSTREAM' : 'TRACTION OK', 1370, 654, 10, p.offroad ? COLORS.coral : COLORS.cyan, 'right', 700, 'mono');
  text(ctx, `${Math.round(p.speed * 0.62)} RPM`, 1370, 691, 16, '#ffffff90', 'right', 400, 'mono');

  rounded(ctx, 420, 846, 510, 36, 10, '#06111feb', '#a9f3e425');
  text(ctx, 'W', 440, 864, 13, p.throttle > 0 ? COLORS.cyan : '#ffffff50', 'center', 700, 'mono');
  text(ctx, 'A', 469, 864, 13, p.steer < -0.1 ? COLORS.cyan : '#ffffff50', 'center', 700, 'mono');
  text(ctx, 'S', 498, 864, 13, p.braking ? COLORS.coral : '#ffffff50', 'center', 700, 'mono');
  text(ctx, 'D', 527, 864, 13, p.steer > 0.1 ? COLORS.cyan : '#ffffff50', 'center', 700, 'mono');
  text(ctx, 'DRIVE  •  SPACE HANDBRAKE  •  HOLD MOUSE TO DRIVE', 550, 864, 10, '#ffffff85', 'left', 700, 'mono');

  if (game.countdown > 0) drawCountdown(ctx, game.countdown);
  if (game.paused) drawPause(ctx);
}

function drawCountdown(ctx, value) {
  ctx.fillStyle = '#020a1345'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const n = Math.ceil(value);
  const pulse = 1 + (value % 1) * 0.12;
  ctx.save(); ctx.translate(WIDTH / 2, HEIGHT / 2); ctx.scale(pulse, pulse);
  text(ctx, n > 0 ? n : 'GO', 0, -5, 136, n === 3 ? COLORS.cream : COLORS.cyan, 'center', 900);
  text(ctx, n > 0 ? 'HOLD THE LINE' : 'FULL SEND', 0, 95, 15, COLORS.cream, 'center', 700, 'mono');
  ctx.restore();
  rounded(ctx, 570, 685, 300, 42, 21, '#06111fe8', '#a9f3e425');
  text(ctx, 'W / ↑ TO LAUNCH', 720, 707, 13, COLORS.cream, 'center', 700, 'mono');
}

function drawPause(ctx) {
  ctx.fillStyle = '#020a13cc'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  rounded(ctx, 490, 290, 460, 300, 22, '#0a1b2b', '#a9f3e430');
  text(ctx, 'RACE PAUSED', 720, 354, 36, COLORS.cream, 'center', 900);
  text(ctx, 'Take a breath. The tide can wait.', 720, 406, 16, '#ffffff90', 'center');
  rounded(ctx, 575, 458, 290, 60, 12, COLORS.cyan);
  text(ctx, 'RESUME  [ESC]', 720, 489, 16, COLORS.ink, 'center', 900, 'mono');
  text(ctx, 'R  RESTART RACE     M  AUDIO', 720, 560, 11, '#ffffff75', 'center', 700, 'mono');
}

export function renderGarage(ctx, track, game) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  worldView(ctx, track, track.center, 0.5, game.preview ? 0 : performance.now());
  ctx.fillStyle = '#020a13d9'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const grad = ctx.createLinearGradient(0, 0, WIDTH, 0); grad.addColorStop(0, '#06111ffa'); grad.addColorStop(0.55, '#06111fc9'); grad.addColorStop(1, '#06111f80');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, WIDTH, HEIGHT);

  brand(ctx, 52, 49, 1.05);
  text(ctx, 'KUROSHIO NIGHT GP', 52, 115, 12, '#ffffff85', 'left', 700, 'mono');
  text(ctx, 'CHOOSE YOUR', 52, 188, 53, COLORS.cream, 'left', 900);
  text(ctx, 'NIGHT MACHINE', 52, 244, 53, COLORS.cyan, 'left', 900);
  text(ctx, 'Three laps. Six rivals. One electric midnight tide.', 54, 302, 17, '#ffffffa0');

  ctx.save(); ctx.translate(1100, 206); ctx.rotate(-0.18);
  ctx.fillStyle = '#43dec918'; ctx.beginPath(); ctx.ellipse(0, 0, 200, 95, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#43dec950'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(0, 0, 215, 106, 0, 0, Math.PI * 2); ctx.stroke();
  drawCar(ctx, 0, 0, 0, game.selectedCar.color, game.selectedCar.accent, { scale: 3.1 }); ctx.restore();
  text(ctx, game.selectedCar.number, 1228, 209, 78, '#ffffff12', 'center', 900, 'mono');
  text(ctx, '01 — KUROSHIO CAUSEWAY', 1378, 78, 12, COLORS.cyan, 'right', 700, 'mono');
  text(ctx, '4.5 KM  /  3 LAPS  /  NIGHT', 1378, 108, 12, '#ffffff85', 'right', 700, 'mono');

  const cardY = 377, cardW = 410, gap = 25;
  CARS.forEach((car, i) => {
    const x = 52 + i * (cardW + gap), selected = car.id === game.selectedCar.id;
    rounded(ctx, x, cardY, cardW, 277, 16, selected ? '#102b3a' : '#091827ee', selected ? car.color : '#a9f3e425');
    if (selected) { ctx.fillStyle = car.color; ctx.fillRect(x + 22, cardY, 62, 4); }
    text(ctx, car.number, x + 26, cardY + 34, 13, selected ? car.color : '#ffffff60', 'left', 700, 'mono');
    text(ctx, car.type, x + cardW - 26, cardY + 34, 11, selected ? car.color : '#ffffff60', 'right', 700, 'mono');
    text(ctx, car.name, x + 26, cardY + 73, 28, COLORS.cream, 'left', 900);
    wrapText(ctx, car.blurb, x + 26, cardY + 103, 270, 16, 12, '#ffffff85');
    drawCar(ctx, x + cardW - 66, cardY + 87, -0.15, car.color, car.accent, { scale: 1.25 });
    ['SPEED', 'ACCEL', 'GRIP'].forEach((label, j) => {
      const yy = cardY + 147 + j * 27;
      text(ctx, label, x + 26, yy, 9, '#ffffff65', 'left', 700, 'mono');
      rounded(ctx, x + 88, yy - 3, 205, 6, 3, '#a9f3e41a');
      rounded(ctx, x + 88, yy - 3, 205 * car.stats[j] / 100, 6, 3, car.color);
      text(ctx, car.stats[j], x + cardW - 28, yy, 10, '#ffffff90', 'right', 700, 'mono');
    });
    rounded(ctx, x + 22, cardY + 229, cardW - 44, 31, 7, selected ? car.color : '#a9f3e40b');
    text(ctx, selected ? '✓  SELECTED' : 'CLICK TO SELECT', x + cardW / 2, cardY + 245, 10, selected ? COLORS.ink : '#ffffff75', 'center', 700, 'mono');
  });

  rounded(ctx, 52, 688, 410, 68, 12, COLORS.cyan);
  text(ctx, 'START RACE  ↵', 257, 722, 20, COLORS.ink, 'center', 900, 'mono');
  text(ctx, '← → SELECT CAR     ENTER START', 487, 710, 12, '#ffffff90', 'left', 700, 'mono');
  text(ctx, 'WASD / ARROWS DRIVE   SPACE HANDBRAKE', 487, 739, 12, '#ffffff90', 'left', 700, 'mono');
  rounded(ctx, 1118, 688, 270, 68, 12, '#091827dd', '#a9f3e425');
  text(ctx, 'LOCAL / OFFLINE', 1253, 710, 11, COLORS.cyan, 'center', 700, 'mono');
  text(ctx, 'ORIGINAL PROCEDURAL AUDIO', 1253, 739, 10, '#ffffff75', 'center', 700, 'mono');
  text(ctx, 'NACRE RUN  •  MIDNIGHT TIDAL SERIES  •  2026', 52, 822, 10, '#ffffff55', 'left', 700, 'mono');
  text(ctx, 'MOUSE + KEYBOARD', 1388, 822, 10, '#ffffff55', 'right', 700, 'mono');
}

export function renderResults(ctx, track, game) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  worldView(ctx, track, track.center, 0.55, game.preview ? 0 : performance.now());
  ctx.fillStyle = '#020a13e8'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
  brand(ctx, 52, 47, 0.95);
  text(ctx, 'OFFICIAL RACE RESULT', 1388, 54, 12, COLORS.cyan, 'right', 700, 'mono');
  const won = game.position === 1;
  text(ctx, won ? 'NIGHT TIDE CHAMPION' : 'CHEQUERED FLAG', 720, 155, 53, won ? COLORS.cyan : COLORS.cream, 'center', 900);
  text(ctx, won ? 'You conquered the Kuroshio.' : `P${game.position} finish — the night tide is never far away.`, 720, 207, 17, '#ffffffa0', 'center');

  rounded(ctx, 300, 255, 840, 380, 20, '#091827f2', '#a9f3e425');
  text(ctx, 'POS', 330, 291, 10, '#ffffff70', 'left', 700, 'mono');
  text(ctx, 'DRIVER', 397, 291, 10, '#ffffff70', 'left', 700, 'mono');
  text(ctx, 'MACHINE', 650, 291, 10, '#ffffff70', 'left', 700, 'mono');
  text(ctx, 'TOTAL TIME', 1107, 291, 10, '#ffffff70', 'right', 700, 'mono');
  game.results.forEach((r, i) => {
    const y = 334 + i * 40;
    if (r.player) rounded(ctx, 317, y - 18, 806, 36, 7, '#43dec914', '#43dec940');
    text(ctx, `${i + 1}`, 330, y, 17, i === 0 ? COLORS.cyan : r.player ? COLORS.cream : '#ffffff90', 'left', 700, 'mono');
    text(ctx, r.name || 'UNKNOWN DRIVER', 397, y, 14, r.player ? COLORS.cyan : COLORS.cream, 'left', 700);
    text(ctx, r.carName || r.car?.name || 'UNKNOWN MACHINE', 650, y, 12, '#ffffff85', 'left', 400);
    text(ctx, r.timeText, 1107, y, 14, '#ffffffb0', 'right', 700, 'mono');
  });

  rounded(ctx, 300, 658, 403, 92, 14, '#091827dd', '#a9f3e425');
  text(ctx, 'BEST LAP', 326, 683, 10, '#ffffff75', 'left', 700, 'mono');
  text(ctx, game.formatTime(game.bestLap), 326, 720, 28, COLORS.cream, 'left', 700, 'mono');
  rounded(ctx, 726, 658, 414, 92, 14, '#091827dd', '#a9f3e425');
  text(ctx, 'RACE TIME', 752, 683, 10, '#ffffff75', 'left', 700, 'mono');
  text(ctx, game.formatTime(game.raceTime), 752, 720, 28, COLORS.cream, 'left', 700, 'mono');
  rounded(ctx, 495, 779, 450, 57, 10, COLORS.cyan);
  text(ctx, 'RACE AGAIN  [ENTER]', 720, 808, 16, COLORS.ink, 'center', 900, 'mono');
  text(ctx, 'B  CHANGE CAR', 720, 861, 10, '#ffffff75', 'center', 700, 'mono');
}
