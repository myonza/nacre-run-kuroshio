export const WIDTH = 1440;
export const HEIGHT = 900;
export const TOTAL_LAPS = 3;
export const TRACK_WIDTH = 148;
export const COLORS = {
  ink: '#06111f', cream: '#eafffb', gold: '#a9f3e4', coral: '#ff7468',
  cyan: '#43dec9', road: '#1b2c40', roadEdge: '#d9fff7', grass: '#082c38',
  grassDark: '#041e2b', sea: '#031526', seaLight: '#0b5365', white: '#ffffff'
};

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const mod = (n, m) => ((n % m) + m) % m;
export const ease = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
