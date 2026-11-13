import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import helvetiker_regular from 'three/examples/fonts/helvetiker_regular.typeface.json';

const HPI = Math.PI / 2;
const TAU = Math.PI * 2;
const HALF = 0.5;
const T = HALF + 0.035;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 100);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0x3a4048, 0.5));

const key = new THREE.DirectionalLight(0xffffff, 0.85);
key.position.set(4, 6, 8);
scene.add(key);

const fill = new THREE.DirectionalLight(0xbfd4ff, 0.5);
fill.position.set(-6, -3, 4);
scene.add(fill);

const rim = new THREE.DirectionalLight(0xffffff, 0.7);
rim.position.set(0, -4, -6);
scene.add(rim);

const clockGroup = new THREE.Group();
scene.add(clockGroup);

const cubeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.02 });
const digitMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.42, metalness: 0.2 });

const roundedBoxGeo = new RoundedBoxGeometry(1, 1, 1, 5, 0.1);

const geoCache = new Map();
let textOpts = null;

function getGeo(str) {
  let g = geoCache.get(str);
  if (!g) {
    g = new TextGeometry(str, textOpts);
    g.computeBoundingBox();
    const b = g.boundingBox;
    g.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -(b.min.z + b.max.z) / 2);
    geoCache.set(str, g);
  }
  return g;
}

const SLOTS_Y = [
  { p: [0, 0, T],  r: [0, 0, 0] },
  { p: [T, 0, 0],  r: [0, HPI, 0] },
  { p: [0, 0, -T], r: [0, Math.PI, 0] },
  { p: [-T, 0, 0], r: [0, -HPI, 0] }
];
const SLOTS_X = [
  { p: [0, 0, T],  r: [0, 0, 0] },
  { p: [0, T, 0],  r: [-HPI, 0, 0] },
  { p: [0, 0, -T], r: [Math.PI, 0, 0] },
  { p: [0, -T, 0], r: [HPI, 0, 0] }
];

class Spinner {
  constructor(x, axis, speed, slots, yaw = 0, sync = 0, valueAt = null) {
    this.axis = axis;
    this.speed = speed;
    this.sync = sync;
    this.valueAt = valueAt;
    this.group = new THREE.Group();
    this.group.position.x = x;
    this.group.rotation.y = yaw;
    clockGroup.add(this.group);

    this.group.add(new THREE.Mesh(roundedBoxGeo, cubeMat));

    this.meshes = slots.map((s) => {
      const m = new THREE.Mesh(getGeo('00'), digitMat);
      m.position.set(...s.p);
      m.rotation.set(...s.r);
      this.group.add(m);
      return m;
    });
    this.faceValues = this.meshes.map(() => '');
  }

  setValue(str) {
    const g = getGeo(str);
    this.meshes.forEach((m, i) => { m.geometry = g; this.faceValues[i] = str; });
  }

  faceTarget(i, tau) {
    const Ni = (((-this.sync * i) % 4) + 4) % 4;
    const Nlast = Ni + 4 * Math.floor((tau - Ni) / 4);
    return this.valueAt((tau - Nlast < 1) ? Nlast : Nlast + 4);
  }

  initSync() {
    const tau = Date.now() / 1000;
    this.group.rotation.y = (this.sync * HPI * tau) % TAU;
    this.meshes.forEach((m, i) => {
      const str = this.faceTarget(i, tau);
      m.geometry = getGeo(str);
      this.faceValues[i] = str;
    });
  }

  update(dt) {
    if (this.sync) {
      const tau = Date.now() / 1000;
      this.group.rotation.y = (this.sync * HPI * tau) % TAU;
      for (let i = 0; i < this.meshes.length; i++) {
        const str = this.faceTarget(i, tau);
        if (str === this.faceValues[i]) continue;
        const a = wrap360(i * 90 + this.sync * 90 * tau);
        if (a > 110 && a < 250) {
          this.meshes[i].geometry = getGeo(str);
          this.faceValues[i] = str;
        }
      }
      return;
    }
    this.group.rotation[this.axis] += this.speed * dt;
  }
}

const spinners = [];
const SPACING = 1.3;
let span = 0;

function buildClock() {
  const cfg = [
    { axis: 'y', sync: -1, slots: SLOTS_Y, value: hourAt },
    { axis: 'x', speed: TAU / 5, slots: SLOTS_X },
    { axis: 'y', sync: 1, slots: SLOTS_Y, value: secAt } 
  ];
  cfg.forEach((c, i) => {
    spinners.push(new Spinner((i - 1) * SPACING, c.axis, c.speed || 0, c.slots, c.yaw || 0, c.sync || 0, c.value || null));
  });
  span = SPACING * 2 + 1;
}

function fitCamera() {
  if (!span) return;
  const f = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const halfW = span / 2 + 3.0;
  const halfH = 1.4;
  const dist = Math.max(halfW / (f * camera.aspect), halfH / f) + 1;
  camera.position.set(0, 0, dist);
  camera.lookAt(0, 0, 0);
}

const pad = n => String(n).padStart(2, '0');
const wrap360 = a => ((a % 360) + 360) % 360;
const secAt = N => pad(((N % 60) + 60) % 60);
const hourAt = N => pad(new Date(N * 1000).getHours());

let last = ['', '', ''];
let lastT = 0;

function loop(t) {
  requestAnimationFrame(loop);
  const dt = lastT ? Math.min((t - lastT) / 1000, 0.1) : 0;
  lastT = t;

  const d = new Date();
  const v = [pad(d.getHours()), pad(d.getMinutes()), pad(d.getSeconds())];
  for (let i = 0; i < 3; i++) {
    if (!spinners[i].sync && v[i] !== last[i]) spinners[i].setValue(v[i]);
  }
  last = v;

  for (const s of spinners) s.update(dt);
  renderer.render(scene, camera);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  fitCamera();
});

async function start() {
  try {
    const font = new FontLoader().parse(helvetiker_regular);
    textOpts = {
      font: font,
      size: 0.5,
      height: 0.06,
      curveSegments: 8,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 3
    };
    for (let v = 0; v < 60; v++) getGeo(pad(v));

    buildClock();
    fitCamera();

    const d0 = new Date();
    last = [pad(d0.getHours()), pad(d0.getMinutes()), pad(d0.getSeconds())];
    spinners.forEach((s, i) => {
      if (s.sync) s.initSync(); else s.setValue(last[i]);
    });

    window.__clockReady = true;
    requestAnimationFrame(loop);
  } catch (e) {
    window.__startFallback();
    throw e;
  }
}

start();

const music = document.getElementById('music');
const musicHint = document.getElementById('musicHint');
let musicOn = false;
let mutedByUser = false;

function musicCorrect() {
  if (!musicOn || music.paused) return;
  const dur = music.duration;
  if (!isFinite(dur) || dur <= 0) return;
  const want = new Date().getSeconds() % dur;
  if (Math.abs(music.currentTime - want) > 0.15) music.currentTime = want;
}

function musicStart() {
  if (musicOn) return;
  music.play().then(() => {
    musicOn = true;
    mutedByUser = false;
    music.muted = false;
    if (musicHint) musicHint.remove();
    musicCorrect();
  }).catch(() => {});
}

function musicToggle() {
  if (!musicOn) { musicStart(); return; }
  mutedByUser = !mutedByUser;
  music.muted = mutedByUser;
}

addEventListener('pointerdown', (e) => {
  if (e.button === 0) musicToggle();
});
addEventListener('keydown', musicStart);

music.addEventListener('loadedmetadata', musicCorrect);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    music.muted = true;
  } else {
    music.muted = mutedByUser;
    musicCorrect();
  }
});

let lastSec = -1;
setInterval(() => {
  const s = new Date().getSeconds();
  if (s !== lastSec) {
    lastSec = s;
    musicCorrect();
  }
}, 250);
