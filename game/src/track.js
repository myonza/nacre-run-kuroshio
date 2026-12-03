import { COLORS, TRACK_WIDTH, mod, lerp } from './config.js';

const CONTROL = [
  [470, 1200], [920, 1290], [1370, 1260], [1630, 1110], [1740, 860],
  [1650, 640], [1450, 550], [1550, 370], [1430, 220], [1160, 175],
  [890, 240], [690, 430], [480, 365], [300, 520], [235, 750],
  [350, 940], [500, 1045], [520, 1120]
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1].map(i => 0.5 * ((2 * p1[i]) + (-p0[i] + p2[i]) * t +
    (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
    (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3));
}

export class Track {
  constructor() {
    this.points = [];
    this.distances = [0];
    for (let i = 0; i < CONTROL.length; i++) {
      const p0 = CONTROL[mod(i - 1, CONTROL.length)];
      const p1 = CONTROL[i], p2 = CONTROL[(i + 1) % CONTROL.length];
      const p3 = CONTROL[(i + 2) % CONTROL.length];
      for (let j = 0; j < 36; j++) {
        const p = catmull(p0, p1, p2, p3, j / 36);
        const prev = this.points[this.points.length - 1];
        if (prev) this.distances.push(this.distances[this.distances.length - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1]));
        this.points.push(p);
      }
    }
    const first = this.points[0], last = this.points[this.points.length - 1];
    this.distances.push(this.distances[this.distances.length - 1] + Math.hypot(first[0] - last[0], first[1] - last[1]));
    this.length = this.distances[this.distances.length - 1];
    const xs = this.points.map(p => p[0]), ys = this.points.map(p => p[1]);
    this.bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
    this.center = { x: (this.bounds.minX + this.bounds.maxX) / 2, y: (this.bounds.minY + this.bounds.maxY) / 2 };
  }

  pointAt(s) {
    const d = mod(s, this.length);
    let lo = 0, hi = this.points.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (this.distances[mid] <= d) lo = mid; else hi = mid;
    }
    const i = lo % this.points.length;
    const p = this.points[i], q = this.points[(i + 1) % this.points.length];
    const seg = this.distances[lo + 1] - this.distances[lo];
    const t = seg ? (d - this.distances[lo]) / seg : 0;
    return { x: lerp(p[0], q[0], t), y: lerp(p[1], q[1], t), angle: Math.atan2(q[1] - p[1], q[0] - p[0]), index: i };
  }

  world(s, lateral = 0) {
    const p = this.pointAt(s);
    return { x: p.x - Math.sin(p.angle) * lateral, y: p.y + Math.cos(p.angle) * lateral, angle: p.angle };
  }

  curvature(s) {
    const a = this.pointAt(s - 40).angle, b = this.pointAt(s + 40).angle;
    return Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
  }

  path(ctx, offset = 0) {
    ctx.beginPath();
    this.points.forEach((p, i) => {
      const prev = this.points[mod(i - 1, this.points.length)];
      const next = this.points[(i + 1) % this.points.length];
      const angle = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
      const x = p[0] - Math.sin(angle) * offset, y = p[1] + Math.cos(angle) * offset;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
  }
}

function landPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-100, 60); ctx.lineTo(1300, 60); ctx.lineTo(1900, 150);
  ctx.lineTo(1980, 460); ctx.lineTo(1840, 530); ctx.lineTo(1900, 770);
  ctx.lineTo(1810, 1460); ctx.lineTo(1420, 1510); ctx.lineTo(980, 1450);
  ctx.lineTo(500, 1500); ctx.lineTo(-100, 1420); ctx.closePath();
}

export function drawEnvironment(ctx, track, time) {
  // Midnight open water and slow tidal contours.
  ctx.fillStyle = COLORS.sea;
  ctx.fillRect(-300, -300, 2500, 1900);
  ctx.strokeStyle = '#0d526355'; ctx.lineWidth = 2;
  for (let y = -150; y < 1700; y += 54) {
    ctx.beginPath();
    for (let x = -200; x < 2250; x += 30) {
      const yy = y + Math.sin(x * 0.008 + y * 0.02 + time * 0.00012) * 8;
      x === -200 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // Dark reclaimed causeway, with layered pearl surf along its edge.
  landPath(ctx); ctx.fillStyle = COLORS.grass; ctx.fill();
  landPath(ctx); ctx.strokeStyle = '#1a7f8738'; ctx.lineWidth = 30; ctx.stroke();
  landPath(ctx); ctx.strokeStyle = '#55d7c775'; ctx.lineWidth = 12; ctx.stroke();
  landPath(ctx); ctx.strokeStyle = '#d9fff7'; ctx.lineWidth = 3; ctx.stroke();

  // Subtle service-grid lighting clipped to the land mass.
  ctx.save(); landPath(ctx); ctx.clip(); ctx.globalAlpha = 0.1;
  ctx.strokeStyle = '#54d9c8'; ctx.lineWidth = 42;
  for (let x = -1000; x < 2500; x += 150) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 700, 1600); ctx.stroke();
  }
  ctx.restore();

  // Coral channel beacons and their reflected halos.
  for (let i = 0; i < 22; i++) {
    const x = 90 + (i * 181) % 1710;
    const y = 84 + Math.sin(i * 1.7) * 18;
    const glow = ctx.createRadialGradient(x, y, 1, x, y, 30);
    glow.addColorStop(0, '#ff7468aa'); glow.addColorStop(1, '#ff746800');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COLORS.coral; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eafffb'; ctx.fillRect(x - 1, y - 8, 2, 5);
  }

  // Broken tide lines just off the reclaimed edge.
  ctx.strokeStyle = '#bdf8ee38'; ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const y = 112 + i * 178;
    ctx.beginPath(); ctx.moveTo(1810 + i * 5, y); ctx.quadraticCurveTo(1880, y - 20, 1960, y + 8); ctx.stroke();
  }
}

export function drawTrack(ctx, track) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  track.path(ctx);
  ctx.strokeStyle = '#020a13'; ctx.lineWidth = TRACK_WIDTH + 34; ctx.stroke();
  track.path(ctx);
  ctx.strokeStyle = '#54d9c755'; ctx.lineWidth = TRACK_WIDTH + 26; ctx.stroke();
  track.path(ctx);
  ctx.strokeStyle = COLORS.roadEdge; ctx.lineWidth = TRACK_WIDTH + 20; ctx.stroke();
  track.path(ctx);
  ctx.strokeStyle = COLORS.road; ctx.lineWidth = TRACK_WIDTH; ctx.stroke();

  // Pearl / coral curb blocks.
  const step = 34;
  for (let s = 0; s < track.length; s += step) {
    for (const side of [-1, 1]) {
      const a = track.world(s, side * (TRACK_WIDTH / 2 - 3));
      const b = track.world(s + step * 0.82, side * (TRACK_WIDTH / 2 - 3));
      ctx.strokeStyle = Math.floor(s / step) % 2 ? COLORS.cream : COLORS.coral;
      ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  track.path(ctx);
  ctx.setLineDash([28, 34]); ctx.strokeStyle = '#a9f3e438'; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);

  // Teal racing-line markers on corner exits.
  for (let s = 0; s < track.length; s += 90) {
    if (track.curvature(s) > 0.24) {
      const p = track.world(s, -22);
      ctx.fillStyle = '#43dec955'; ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Start / finish checkerboard.
  const start = track.world(0);
  ctx.save(); ctx.translate(start.x, start.y); ctx.rotate(start.angle);
  for (let row = 0; row < 2; row++) for (let col = 0; col < 14; col++) {
    ctx.fillStyle = (row + col) % 2 ? '#07111d' : '#eafffb';
    ctx.fillRect(-18 + row * 18, -TRACK_WIDTH / 2 + col * (TRACK_WIDTH / 14), 18, TRACK_WIDTH / 14);
  }
  ctx.restore();

  // Illuminated finish gantry.
  const g = track.world(0);
  ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.angle);
  ctx.fillStyle = '#07111d'; ctx.fillRect(-15, -TRACK_WIDTH / 2 - 22, 25, TRACK_WIDTH + 44);
  ctx.fillStyle = COLORS.cyan; ctx.fillRect(-13, -TRACK_WIDTH / 2 - 22, 4, TRACK_WIDTH + 44);
  ctx.fillStyle = COLORS.coral; ctx.fillRect(-13, TRACK_WIDTH / 2, 4, 22);
  ctx.restore();

  // Trackside identity boards.
  for (const s of [420, 1120, 2010, 3010]) {
    const p = track.world(s, -TRACK_WIDTH / 2 - 58);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    ctx.fillStyle = '#07111d'; ctx.fillRect(-62, -13, 124, 26);
    ctx.fillStyle = COLORS.cyan; ctx.font = 'bold 12px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('NACRE RUN', 0, 1); ctx.restore();
  }
}
