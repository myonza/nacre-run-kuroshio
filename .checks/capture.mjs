import { spawn } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url).pathname;
const profile = `${root}.checks/chrome-profile`;
await mkdir(profile, { recursive: true });
const chrome = spawn('chromium', [
  '--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--allow-file-access-from-files', '--remote-debugging-port=9222',
  `--user-data-dir=${profile}`, '--window-size=1280,800', 'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe'] });
let errors = '';
chrome.stderr.on('data', d => errors += d);

async function waitPage() {
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
      const page = list.find(p => p.type === 'page');
      if (page) return page;
    } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error(`Chrome did not start: ${errors}`);
}
const page = await waitPage();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let seq = 0;
const pending = new Map();
const runtimeErrors = [];
const networkRequests = [];
ws.onmessage = event => {
  const msg = JSON.parse(event.data);
  if (msg.method === 'Network.requestWillBeSent') networkRequests.push(msg.params.request.url);
  if (msg.id) {
    const p = pending.get(msg.id); pending.delete(msg.id);
    msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result);
  } else if (msg.method === 'Runtime.exceptionThrown') runtimeErrors.push(msg.params.exceptionDetails);
};
function cdp(method, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
await cdp('Runtime.enable');
await cdp('Page.enable');
await cdp('Network.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
async function shoot(url, path, quality = 88) {
  await cdp('Page.navigate', { url });
  await sleep(900);
  const layout = await cdp('Runtime.evaluate', { expression: `JSON.stringify({inner:[innerWidth,innerHeight],dpr:devicePixelRatio,app:document.querySelector('#app').getBoundingClientRect().toJSON(),canvas:document.querySelector('canvas').getBoundingClientRect().toJSON(),canvasPixels:[document.querySelector('canvas').width,document.querySelector('canvas').height]})`, returnByValue: true });
  const pixels = await cdp('Runtime.evaluate', { expression: `(()=>{const c=document.querySelector('canvas'),x=c.getContext('2d');return JSON.stringify([[52,0],[897,300],[920,300],[1150,300],[720,450]].map(([a,b])=>Array.from(x.getImageData(a,b,1,1).data)))})()`, returnByValue: true });
  const diagnostics = await cdp('Runtime.evaluate', { expression: `(()=>{const c=document.querySelector('canvas'),x=c.getContext('2d'),d=x.getImageData(0,0,c.width,1).data;let runs=[],st=null;for(let i=0;i<c.width;i++){let b=d[i*4]+d[i*4+1]+d[i*4+2]<24;if(b&&st===null)st=i;if(!b&&st!==null){runs.push([st,i-1]);st=null}}if(st!==null)runs.push([st,c.width-1]);return JSON.stringify({runs,transform:x.getTransform().toJSON(),globalAlpha:x.globalAlpha,composite:x.globalCompositeOperation,clip:'unknown'})})()`, returnByValue: true });
  const diag = JSON.parse(diagnostics.result.value);
  if (!diag.transform.isIdentity) throw new Error(`Canvas state leak in ${path}: ${JSON.stringify(diag.transform)}`);
  console.log(path, '1280×800 capture, transform identity, samples', pixels.result.value);
  const result = await cdp('Page.captureScreenshot', { format: 'jpeg', quality, fromSurface: true, captureBeyondViewport: false });
  await writeFile(path, Buffer.from(result.data, 'base64'));
  console.log(`${path}: ${Buffer.from(result.data, 'base64').length} bytes`);
}
await shoot(`file://${root}game/index.html?preview=race`, `${root}screenshots/01-race-cover.jpg`, 91);
await shoot(`file://${root}game/index.html?preview=garage`, `${root}screenshots/02-car-garage.jpg`, 90);
await shoot(`file://${root}game/index.html?preview=finish`, `${root}screenshots/03-finish-results.jpg`, 90);

// Text-fit checks for the densest HUD and garage copy.
await cdp('Page.navigate', { url: `file://${root}game/index.html?preview=garage&test=1` });
await sleep(400);
const textFit = await cdp('Runtime.evaluate', { expression: `(()=>{const c=document.querySelector('canvas'),x=c.getContext('2d');const measure=(s,f)=>{x.font=f;return x.measureText(s).width};return JSON.stringify({controls:measure('DRIVE  •  SPACE HANDBRAKE  •  HOLD MOUSE TO DRIVE','700 10px "Courier New", monospace'),event:measure('KUROSHIO NIGHT GP','700 12px "Courier New", monospace'),blurbs:['The all-rounder. Forgiving grip and relentless pace.','Featherweight reflexes. Owns the tidal chicanes.','A thunderous straight-line weapon. Brave the long sweepers.'].map(s=>measure(s,'12px Arial'))})})()`, returnByValue: true });
const fits = JSON.parse(textFit.result.value);
if (fits.controls > 360 || fits.event > 138 || fits.blurbs.some(w => w > 340)) throw new Error(`Text overflow: ${JSON.stringify(fits)}`);
console.log('Text-fit checks passed:', JSON.stringify(fits));

// Structural safe-frame check for the panorama, player car, and separated HUD panels.
await cdp('Page.navigate', { url: `file://${root}game/index.html?preview=race&test=1` });
await sleep(500);
const layoutInfo = await cdp('Runtime.evaluate', { expression: `JSON.stringify(window.__nacreTest.layout())`, returnByValue: true });
const layout = JSON.parse(layoutInfo.result.value);
if (layout.track.left < 24 || layout.track.right > 1416 || layout.track.top < 112 || layout.track.bottom > 876) throw new Error(`Track outside safe frame: ${JSON.stringify(layout.track)}`);
if (layout.vehicles.length !== 4 || layout.vehicles.filter(v => !v.player).length !== 3) throw new Error(`Preview pack visibility failed: ${JSON.stringify(layout.vehicles)}`);
if (layout.player.scale < 2 || layout.player.right - layout.player.left < 70) throw new Error(`Player car is not prominent enough: ${JSON.stringify(layout.player)}`);
for (const v of layout.vehicles) {
  if (v.left < 24 || v.right > 1416 || v.top < 112 || v.bottom > 876) throw new Error(`Vehicle outside safe frame: ${JSON.stringify(v)}`);
  if (v.roadClearance <= 0) throw new Error(`Vehicle crosses the road edge: ${JSON.stringify(v)}`);
  if (!v.player && v.right - v.left < 50) throw new Error(`AI car is too small: ${JSON.stringify(v)}`);
  for (const h of layout.hud) {
    const overlap = v.left < h.right && v.right > h.left && v.top < h.bottom && v.bottom > h.top;
    if (overlap) throw new Error(`Vehicle/HUD overlap: ${v.name} / ${h.name}`);
  }
}
for (let i = 0; i < layout.vehicles.length; i++) for (let j = i + 1; j < layout.vehicles.length; j++) {
  const a = layout.vehicles[i], b = layout.vehicles[j];
  const overlap = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  if (overlap) throw new Error(`Vehicle overlap: ${a.name} / ${b.name}`);
}
for (let i = 0; i < layout.hud.length; i++) for (let j = i + 1; j < layout.hud.length; j++) {
  const a = layout.hud[i], b = layout.hud[j];
  const overlap = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  if (overlap) throw new Error(`HUD overlap: ${a.name} / ${b.name}`);
}
const vehiclePixels = await cdp('Runtime.evaluate', { expression: `(()=>{const l=window.__nacreTest.layout(),c=document.querySelector('canvas'),x=c.getContext('2d');return JSON.stringify(l.vehicles.map(v=>{const d=x.getImageData(Math.max(0,Math.floor(v.left)),Math.max(0,Math.floor(v.top)),Math.ceil(v.right-v.left),Math.ceil(v.bottom-v.top)).data;const col=v.color.match(/[a-f0-9]{2}/gi).map(h=>parseInt(h,16));let n=0;for(let i=0;i<d.length;i+=4){if(Math.hypot(d[i]-col[0],d[i+1]-col[1],d[i+2]-col[2])<42)n++}return {name:v.name,player:v.player,coloredPixels:n}}))})()`, returnByValue: true });
const pixelResult = JSON.parse(vehiclePixels.result.value);
console.log('Preview vehicle geometry:', JSON.stringify(layout.vehicles), 'pixels:', JSON.stringify(pixelResult));
if (pixelResult.find(v => v.player).coloredPixels < 100 || pixelResult.filter(v => !v.player).some(v => v.coloredPixels < 60)) throw new Error(`Rendered vehicle pixels too low: ${JSON.stringify(pixelResult)}`);
console.log('Panorama, vehicle prominence, road containment, HUD separation, and rendered-pixel checks passed:', JSON.stringify({ layout, pixelResult }));

// Interactive test: real countdown, keyboard acceleration/steering, mouse drive, and pause/resume.
const dataset = async () => JSON.parse((await cdp('Runtime.evaluate', { expression: `JSON.stringify({...document.querySelector('canvas').dataset})`, returnByValue: true })).result.value);
const key = async (type, keyName, code, vk) => {
  await cdp('Input.dispatchKeyEvent', { type, key: keyName, code, windowsVirtualKeyCode: vk });
};
await cdp('Page.navigate', { url: `file://${root}game/index.html` });
await sleep(500);
await key('keyDown', 'Enter', 'Enter', 13); await key('keyUp', 'Enter', 'Enter', 13);
await sleep(4000);
await key('keyDown', 'w', 'KeyW', 87);
await sleep(1800);
const accelerated = await dataset();
if (Number(accelerated.speed) < 30) throw new Error(`Keyboard acceleration failed: ${JSON.stringify(accelerated)}`);
await key('keyDown', 'd', 'KeyD', 68);
await sleep(550);
await key('keyUp', 'd', 'KeyD', 68);
const steered = await dataset();
if (Number(steered.lateral) <= Number(accelerated.lateral) + 1) throw new Error(`Keyboard steering failed: ${JSON.stringify({accelerated, steered})}`);
await key('keyUp', 'w', 'KeyW', 87);
await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1100, y: 400 });
await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: 1100, y: 400, button: 'left', buttons: 1, clickCount: 1 });
await sleep(700);
await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 1100, y: 400, button: 'left', buttons: 0, clickCount: 1 });
const mouseDriven = await dataset();
if (Number(mouseDriven.speed) <= Number(steered.speed)) throw new Error(`Mouse drive failed: ${JSON.stringify({steered, mouseDriven})}`);
await key('keyDown', 'Escape', 'Escape', 27); await key('keyUp', 'Escape', 'Escape', 27);
await sleep(100);
if ((await dataset()).paused !== 'true') throw new Error('Pause input failed');
await key('keyDown', 'Escape', 'Escape', 27); await key('keyUp', 'Escape', 'Escape', 27);
await sleep(100);
if ((await dataset()).paused !== 'false') throw new Error('Resume input failed');
const active = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 85, fromSurface: true });
await writeFile(`${root}.checks/interactive-driving.jpg`, Buffer.from(active.data, 'base64'));
if (runtimeErrors.length) throw new Error(`Runtime errors: ${JSON.stringify(runtimeErrors)}`);
console.log('Interactive keyboard, mouse, pause/resume test passed:', JSON.stringify({ accelerated, steered, mouseDriven }));

// Deterministically simulate a complete three-lap race in the real browser runtime.
await cdp('Page.navigate', { url: `file://${root}game/index.html?test=1` });
await sleep(500);
await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
await sleep(100);
const raceInfo = await cdp('Runtime.evaluate', { expression: `JSON.stringify(window.__nacreTest.step(180, true, true))`, returnByValue: true });
console.log('Full-race browser result:', raceInfo.result.value);
const raceResult = JSON.parse(raceInfo.result.value);
if (raceResult.state !== 'finished' || raceResult.lap !== 3 || raceResult.results !== 7) {
  throw new Error(`Three-lap race failed: ${JSON.stringify(raceResult)}`);
}
if (raceResult.drivers.length !== 7 || raceResult.drivers.some(d => !d.name || !d.car || d.name.includes('undefined') || d.car.includes('undefined'))) {
  throw new Error(`Classification data failed: ${JSON.stringify(raceResult.drivers)}`);
}
await sleep(100);
const finished = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 85, fromSurface: true });
await writeFile(`${root}.checks/full-race-finish.jpg`, Buffer.from(finished.data, 'base64'));
if (runtimeErrors.length) throw new Error(`Runtime errors: ${JSON.stringify(runtimeErrors)}`);
const external = networkRequests.filter(url => /^https?:/i.test(url));
if (external.length) throw new Error(`External network requests: ${JSON.stringify(external)}`);
console.log(`Network check passed: ${networkRequests.length} local file requests, 0 external requests.`);
ws.close();
chrome.kill('SIGTERM');
