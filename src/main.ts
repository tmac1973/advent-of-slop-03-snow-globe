import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createWaterSystem } from './water';
import { createChicagoLandmarks } from './landmarks';
import { createCityLife } from './life';
import { createGlobeSystem } from './globe';
import { createDayNightSystem } from './dayNight';
import { createFireworksSystem } from './fireworks';
import { createSoundSystem } from './audio';
import { CAMERA_PRESETS, createUI, type CameraPreset } from './ui';
import { makeSnowflakeTexture } from './textures';
import { mulberry32 } from './utils';

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

// ---------- Renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(app.clientWidth, app.clientHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
app.appendChild(renderer.domElement);

// ---------- Scene & Camera ----------
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, app.clientWidth / app.clientHeight, 0.05, 140);
camera.position.set(...CAMERA_PRESETS[0]!.position);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 0.85; // Zoom right in to inspect cars, the Bean, boats, and Navy Pier!
controls.maxDistance = 5.4;
controls.maxPolarAngle = Math.PI * 0.495; // Keep above the wooden table plane
controls.minPolarAngle = 0.14;
controls.target.set(...CAMERA_PRESETS[0]!.target);
controls.autoRotate = true;
controls.autoRotateSpeed = 0.35;

// ---------- Day/Night Lighting & Sky ----------
const dayNight = createDayNightSystem(scene, renderer);
const sound = createSoundSystem();

// ---------- Snow Globe + Chicago Miniature ----------
const globeSys = createGlobeSystem();
scene.add(globeSys.baseGroup);
scene.add(globeSys.globeGroup);

const waterSys = createWaterSystem();
globeSys.globeGroup.add(waterSys.group);

const landmarks = createChicagoLandmarks();
globeSys.globeGroup.add(landmarks.group);

const cityLife = createCityLife();
globeSys.globeGroup.add(cityLife.group);

const fireworks = createFireworksSystem(() => sound.playFireworkBurst());
globeSys.globeGroup.add(fireworks.group);

// ---------- Ambient Snow Falling Outside the Globe ----------
const rand = mulberry32(99012);
const OUT_SNOW = 500;
const outPos = new Float32Array(OUT_SNOW * 3);
const outSpeed = new Float32Array(OUT_SNOW);
for (let i = 0; i < OUT_SNOW; i++) {
  outPos[i * 3] = (rand() - 0.5) * 14;
  outPos[i * 3 + 1] = rand() * 8 - 3;
  outPos[i * 3 + 2] = (rand() - 0.5) * 12;
  outSpeed[i] = 0.2 + rand() * 0.38;
}
const outGeo = new THREE.BufferGeometry();
outGeo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
const outSnow = new THREE.Points(
  outGeo,
  new THREE.PointsMaterial({
    map: makeSnowflakeTexture(),
    size: 0.08,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  }),
);
scene.add(outSnow);

// ---------- Camera Preset Transitions ----------
let camLerpActive = false;
const desiredCamPos = new THREE.Vector3(...CAMERA_PRESETS[0]!.position);
const desiredTarget = new THREE.Vector3(...CAMERA_PRESETS[0]!.target);

function goToPreset(preset: CameraPreset): void {
  desiredCamPos.set(...preset.position);
  desiredTarget.set(...preset.target);
  camLerpActive = true;
  controls.autoRotate = preset.id === 'overview';
  ui.setActivePreset(preset.id);
}

// Cancel preset glide & auto-rotate when the user manually interacts
controls.addEventListener('start', () => {
  camLerpActive = false;
  controls.autoRotate = false;
  ui.setActivePreset(null);
});

// ---------- Time of Day & UI ----------
// Start at early night / deep twilight (19.6) so the skyline & headlights immediately sparkle,
// and gently cycle through the full 24 hours.
let currentHour = 19.6;
let cyclePlaying = true;
const HOURS_PER_SECOND = 24 / 75; // Full 24h cycle every 75 seconds

function triggerShake(): void {
  globeSys.shake();
  sound.playShake();
}

const ui = createUI(document.body, currentHour, {
  onShake: () => triggerShake(),
  onFireworks: () => fireworks.launchBurst(),
  onToggleSound: () => sound.toggle(),
  onSelectPreset: (preset) => goToPreset(preset),
  onTimeScrub: (hour) => {
    currentHour = hour;
  },
  onToggleCycle: (playing) => {
    cyclePlaying = playing;
  },
});

// Short click on the canvas shakes the snow globe (without interfering with orbit drags!)
let downX = 0;
let downY = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  downX = e.clientX;
  downY = e.clientY;
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - downX, e.clientY - downY) < 5) {
    triggerShake();
  }
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && e.target === document.body) {
    e.preventDefault();
    triggerShake();
  }
});

// Expose a lightweight debug hook for preview screenshots
declare global {
  interface Window {
    __chicagoGlobe?: {
      setHour: (h: number) => void;
      setPlaying: (p: boolean) => void;
      selectPreset: (id: string) => void;
      shake: () => void;
      fireworks: () => void;
    };
  }
}
window.__chicagoGlobe = {
  setHour(h: number) {
    currentHour = h;
    ui.syncHour(h);
  },
  setPlaying(p: boolean) {
    cyclePlaying = p;
  },
  selectPreset(id: string) {
    const p = CAMERA_PRESETS.find((x) => x.id === id);
    if (p) {
      camera.position.set(...p.position);
      controls.target.set(...p.target);
      controls.autoRotate = false;
      camLerpActive = false;
      controls.update();
      ui.setActivePreset(p.id);
    }
  },
  shake() {
    triggerShake();
  },
  fireworks() {
    fireworks.launchBurst();
  },
};

// ---------- Main Animation Loop ----------
const clock = new THREE.Clock();

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (cyclePlaying) {
    currentHour = (currentHour + HOURS_PER_SECOND * dt) % 24;
    ui.syncHour(currentHour);
  }

  // Smooth camera preset glide
  if (camLerpActive) {
    const k = 1 - Math.exp(-dt * 4.5);
    camera.position.lerp(desiredCamPos, k);
    controls.target.lerp(desiredTarget, k);
    if (camera.position.distanceTo(desiredCamPos) < 0.01 && controls.target.distanceTo(desiredTarget) < 0.01) {
      camLerpActive = false;
    }
  }
  controls.update();

  // Update day/night cycle & lighting
  const dn = dayNight.update(currentHour, t);

  // Update water, landmarks, living city, fireworks, and snow globe
  waterSys.update(t, dn.lightDir, dn.waterDeep, dn.waterShallow, dn.waterSpec, dn.nightFactor);
  landmarks.update(t, dn.nightFactor);
  cityLife.update(t, dt, dn.nightFactor);
  fireworks.update(t, dt, currentHour, dn.nightFactor);

  const camDist = camera.position.distanceTo(controls.target);
  globeSys.update(t, dt, camDist, dn.lightDir, dn.nightFactor);

  // Outside snow drift
  for (let i = 0; i < OUT_SNOW; i++) {
    let y = outPos[i * 3 + 1]! - outSpeed[i]! * dt;
    let x = outPos[i * 3]! + Math.sin(t * 0.45 + i) * 0.0018;
    if (y < -3.2) {
      y = 5.0;
      x = (rand() - 0.5) * 14;
      outPos[i * 3 + 2] = (rand() - 0.5) * 12;
    }
    outPos[i * 3] = x;
    outPos[i * 3 + 1] = y;
  }
  outGeo.attributes['position']!.needsUpdate = true;

  renderer.render(scene, camera);
}

animate();

window.addEventListener('resize', () => {
  const w = app.clientWidth;
  const h = app.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
});
