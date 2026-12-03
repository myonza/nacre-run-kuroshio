export const CARS = [
  {
    id: 'nacre', name: 'NACRE GT', type: 'BALANCED', number: '07', color: '#eafffb', accent: '#ffffff',
    maxSpeed: 322, acceleration: 112, grip: 7.8, handling: 1.0,
    stats: [78, 82, 84], blurb: 'The all-rounder. Forgiving grip and relentless pace.'
  },
  {
    id: 'mire', name: 'MIRE RS', type: 'AGILE', number: '21', color: '#43dec9', accent: '#d9fff7',
    maxSpeed: 307, acceleration: 126, grip: 9.8, handling: 1.18,
    stats: [88, 91, 72], blurb: 'Featherweight reflexes. Owns the tidal chicanes.'
  },
  {
    id: 'reef', name: 'REEF V12', type: 'TOP SPEED', number: '88', color: '#ff7468', accent: '#ffe1cf',
    maxSpeed: 342, acceleration: 102, grip: 6.9, handling: 0.88,
    stats: [72, 76, 96], blurb: 'A thunderous straight-line weapon. Brave the long sweepers.'
  }
];

export function drawCar(ctx, x, y, angle, color, accent = '#fff', options = {}) {
  const player = !!options.player;
  const braking = !!options.braking;
  const scale = options.scale || 1;
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);

  if (player) {
    ctx.fillStyle = '#00000045'; ctx.beginPath(); ctx.ellipse(2, 5, 34, 20, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#030a12';
  for (const xx of [-17, 17]) for (const yy of [-18, 18]) {
    ctx.save(); ctx.translate(xx, yy); ctx.rotate(xx < 0 ? options.steer || 0 : 0); ctx.fillRect(-8, -4, 16, 8); ctx.restore();
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-31, -12); ctx.lineTo(-22, -19); ctx.lineTo(17, -18); ctx.lineTo(31, -10);
  ctx.lineTo(34, 0); ctx.lineTo(31, 10); ctx.lineTo(17, 18); ctx.lineTo(-22, 19); ctx.lineTo(-31, 12); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#06111f90'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = accent; ctx.beginPath(); ctx.moveTo(28, -8); ctx.lineTo(34, 0); ctx.lineTo(28, 8); ctx.lineTo(21, 5); ctx.lineTo(21, -5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0a2638'; ctx.beginPath(); ctx.moveTo(-10, -13); ctx.lineTo(10, -12); ctx.lineTo(15, 0); ctx.lineTo(10, 12); ctx.lineTo(-10, 13); ctx.lineTo(-15, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#65e9dc'; ctx.beginPath(); ctx.moveTo(2, -10); ctx.lineTo(10, -9); ctx.lineTo(13, 0); ctx.lineTo(10, 9); ctx.lineTo(2, 10); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff90'; ctx.fillRect(-26, -13, 9, 3); ctx.fillRect(-26, 10, 9, 3);
  ctx.fillStyle = '#06111f'; ctx.fillRect(-30, -15, 5, 30);
  ctx.fillStyle = accent; ctx.fillRect(-29, -13, 2, 26);
  ctx.fillStyle = '#ff3c2e'; ctx.fillRect(-32, -13, 3, 5); ctx.fillRect(-32, 8, 3, 5);
  if (braking) {
    ctx.shadowColor = '#ff3b2f'; ctx.shadowBlur = 18; ctx.fillStyle = '#ff695b'; ctx.fillRect(-33, -14, 4, 8); ctx.fillRect(-33, 6, 4, 8);
  }
  if (player) {
    ctx.shadowBlur = 0; ctx.fillStyle = '#43dec9'; ctx.beginPath(); ctx.moveTo(40, 0); ctx.lineTo(32, -6); ctx.lineTo(32, 6); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
