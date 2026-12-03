import * as THREE from 'three';

// The page starts here: a 3D snow globe with a miniature Chicago inside.
// Drag to spin, click to shake and swirl the snow.
const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

// ---- Renderer (transparent so the page's CSS backdrop shows through) ----
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(app.clientWidth, app.clientHeight);
app.appendChild(renderer.domElement);

// ---- Scene & camera ----
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, app.clientWidth / app.clientHeight, 0.1, 100);
camera.position.set(0, 0.5, 3.1);
camera.lookAt(0, 0.38, 0);

// ---- Lights ----
scene.add(new THREE.AmbientLight(0xffffff, 0.55));
const key = new THREE.DirectionalLight(0xffffff, 1.1);
key.position.set(2.5, 4, 3);
scene.add(key);
const fill = new THREE.DirectionalLight(0xbcd7ff, 0.4);
fill.position.set(-3, 1.5, -2);
scene.add(fill);
const inside = new THREE.PointLight(0xfff2d8, 0.7, 6);
inside.position.set(0, 0.9, 0);
scene.add(inside);

// ---- The spinning part of the globe (glass dome + contents) ----
const globe = new THREE.Group();
scene.add(globe);

const DOME_R = 1.0;

// Glass dome: top hemisphere of a sphere.
const dome = new THREE.Mesh(
  new THREE.SphereGeometry(DOME_R, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2),
  new THREE.MeshPhysicalMaterial({
    color: 0xcfe6ff,
    metalness: 0,
    roughness: 0.08,
    transparent: true,
    opacity: 0.13,
    side: THREE.FrontSide,
    depthWrite: false,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
  }),
);
dome.renderOrder = 2;
globe.add(dome);

// Snowy floor inside the dome.
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(0.9, 48),
  new THREE.MeshStandardMaterial({ color: 0xf5f9ff, roughness: 0.9 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = 0.03;
globe.add(ground);

// ---- A windowed facade texture (lit windows) ----
function makeFacadeTexture(base: string, lit: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx === null) throw new Error('canvas 2d context unavailable');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 256);
  const cols = 5;
  const rows = 10;
  const cw = 128 / cols;
  const ch = 256 / rows;
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      ctx.fillStyle = Math.random() < lit ? '#ffe9a8' : '#141a26';
      ctx.fillRect(x * cw + 3, y * ch + 3, cw - 6, ch - 6);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// A boxy tower with lit windows on the sides and a snow roof on top.
function makeBuilding(w: number, h: number, d: number, base: string, lit: number): THREE.Mesh {
  const tex = makeFacadeTexture(base, lit);
  tex.repeat.set(Math.max(1, Math.round(w / 0.08)), Math.max(1, Math.round(h / 0.08)));
  const side = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.1 });
  const roof = new THREE.MeshStandardMaterial({ color: 0xf5f9ff, roughness: 0.8 });
  // BoxGeometry face order: [right, left, top, bottom, front, back]
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, roof, roof, side, side]);
}

function makeWillisTower(): THREE.Group {
  const g = new THREE.Group();
  const tiers: Array<[number, number, number, string, number]> = [
    [0.16, 0.42, 0.16, '#2a3550', 0.7],
    [0.13, 0.2, 0.13, '#2a3550', 0.7],
    [0.1, 0.1, 0.1, '#2a3550', 0.7],
  ];
  let y = 0;
  for (const [w, h, d, base, lit] of tiers) {
    const b = makeBuilding(w, h, d, base, lit);
    b.position.y = y + h / 2;
    g.add(b);
    y += h;
  }
  // The twin antenna spires that make Willis Tower unmistakable.
  const spireMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b8, roughness: 0.5, metalness: 0.6 });
  for (const x of [-0.03, 0.03]) {
    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.009, 0.16, 6),
      spireMat,
    );
    spire.position.set(x, y + 0.08, 0);
    g.add(spire);
  }
  return g;
}

function makeHancockTower(): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-0.055, 0.055]) {
    const b = makeBuilding(0.1, 0.6, 0.1, '#233046', 0.65);
    b.position.set(x, 0.3, 0);
    g.add(b);
  }
  return g;
}

// ---- Miniature Chicago skyline ----
const chicago = new THREE.Group();

const willis = makeWillisTower();
willis.position.set(-0.16, 0.03, -0.12);
chicago.add(willis);

const handcock = makeHancockTower();
handcock.position.set(-0.32, 0.03, 0.05);
chicago.add(handcock);

// The Aon Center: a tall, pale tower (second tallest in Chicago).
const aon = makeBuilding(0.13, 0.62, 0.13, '#c9d4e6', 0.3);
aon.position.set(0.18, 0.03 + 0.62 / 2, -0.1);
chicago.add(aon);

// A scatter of other towers, on either side of the river.
const others: Array<[number, number, number, number, number, string, number]> = [
  [-0.3, -0.28, 0.1, 0.4, 0.1, '#2f3a55', 0.6],
  [-0.38, -0.05, 0.1, 0.34, 0.1, '#26314a', 0.6],
  [-0.15, 0.25, 0.1, 0.38, 0.1, '#313c58', 0.6],
  [-0.25, 0.2, 0.1, 0.3, 0.1, '#2b3650', 0.6],
  [-0.32, 0.1, 0.1, 0.42, 0.1, '#2f3a55', 0.6],
  [-0.2, -0.3, 0.1, 0.28, 0.1, '#26314a', 0.6],
  [0.18, 0.1, 0.1, 0.44, 0.1, '#2a3550', 0.6],
  [0.3, 0.0, 0.1, 0.36, 0.1, '#313c58', 0.6],
  [0.3, 0.25, 0.1, 0.3, 0.1, '#2b3650', 0.6],
  [0.18, -0.35, 0.1, 0.34, 0.1, '#26314a', 0.6],
];
for (const [x, z, w, h, d, base, lit] of others) {
  const b = makeBuilding(w, h, d, base, lit);
  b.position.set(x, 0.03 + h / 2, z);
  chicago.add(b);
}

// The Chicago River: a flattened S-curve running north-south through the city.
const riverPath = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0, 0.5),
  new THREE.Vector3(-0.06, 0, 0.15),
  new THREE.Vector3(0.06, 0, -0.1),
  new THREE.Vector3(0, 0, -0.5),
]);
const river = new THREE.Mesh(
  new THREE.TubeGeometry(riverPath, 64, 0.07, 8),
  new THREE.MeshStandardMaterial({ color: 0x3a6ea5, roughness: 0.3, metalness: 0.1 }),
);
river.scale.y = 0.18;
river.position.y = 0.045;
chicago.add(river);

// Bridges across the river.
const bridgeMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.6, metalness: 0.2 });
for (const [bz, bx] of [[0.35, -0.01], [-0.25, 0.03]] as Array<[number, number]>) {
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.06), bridgeMat);
  bridge.position.set(bx, 0.05, bz);
  chicago.add(bridge);
}

// Lake Michigan: a semicircular body of water on the east side (the lake is east of Chicago).
const lakeShape = new THREE.Shape();
lakeShape.absarc(0, 0, 0.38, 0, Math.PI, false);
lakeShape.lineTo(0.38, 0);
const lake = new THREE.Mesh(
  new THREE.ShapeGeometry(lakeShape),
  new THREE.MeshStandardMaterial({ color: 0x2f6f9e, roughness: 0.3, metalness: 0.05, side: THREE.DoubleSide }),
);
lake.rotateX(-Math.PI / 2);
lake.position.set(0.5, 0.04, 0);
chicago.add(lake);

chicago.position.set(0, 0, 0);
globe.add(chicago);

// ---- The fixed base (the stand does not spin) ----
const base = new THREE.Mesh(
  new THREE.CylinderGeometry(0.9, 1.05, 0.28, 48),
  new THREE.MeshStandardMaterial({ color: 0x7a4a2b, roughness: 0.7, metalness: 0.05 }),
);
base.position.y = -0.14;
scene.add(base);

const rim = new THREE.Mesh(
  new THREE.CylinderGeometry(0.98, 0.98, 0.05, 48),
  new THREE.MeshStandardMaterial({ color: 0x5a3620, roughness: 0.7 }),
);
rim.position.y = 0.025;
scene.add(rim);

// ---- Falling snow (points with a soft round texture) ----
const SNOW_COUNT = 800;
const snowPos = new Float32Array(SNOW_COUNT * 3);
const px = new Float32Array(SNOW_COUNT);
const py = new Float32Array(SNOW_COUNT);
const pz = new Float32Array(SNOW_COUNT);
const vx = new Float32Array(SNOW_COUNT);
const vy = new Float32Array(SNOW_COUNT);
const vz = new Float32Array(SNOW_COUNT);
const falling = new Uint8Array(SNOW_COUNT);
const swayPhase = new Float32Array(SNOW_COUNT);
const swayAmp = new Float32Array(SNOW_COUNT);
const swayFreq = new Float32Array(SNOW_COUNT);

// Snow physics: gravity pulls snow down, drag slows it so it falls gently.
// When the globe is shaken, the snow is flung up and falls again.
const GRAVITY = 1.5;
const DRAG = 1.5;
const GROUND_Y = 0.04;
const SHAKE_VY_MIN = 1.3;
const SHAKE_VY_MAX = 1.9;
const SHAKE_VX = 0.8;

function makeSnowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx === null) throw new Error('canvas 2d context unavailable');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.8)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function resetParticle(i: number): void {
  // A random point inside the upper dome (radius 0.88).
  const r = 0.88 * Math.cbrt(Math.random());
  const theta = Math.acos(Math.random()); // 0..PI/2 (upper hemisphere)
  const phi = Math.random() * Math.PI * 2;
  px[i] = r * Math.sin(theta) * Math.cos(phi);
  py[i] = r * Math.cos(theta);
  pz[i] = r * Math.sin(theta) * Math.sin(phi);
  vx[i] = 0;
  vy[i] = 0;
  vz[i] = 0;
  falling[i] = 1;
  swayPhase[i] = Math.random() * Math.PI * 2;
  swayAmp[i] = 0.03 + Math.random() * 0.06;
  swayFreq[i] = 0.6 + Math.random() * 1.2;
  snowPos[i * 3] = px[i];
  snowPos[i * 3 + 1] = py[i];
  snowPos[i * 3 + 2] = pz[i];
}
for (let i = 0; i < SNOW_COUNT; i++) resetParticle(i);

const snowGeo = new THREE.BufferGeometry();
const snowPosAttr = new THREE.BufferAttribute(snowPos, 3);
snowGeo.setAttribute('position', snowPosAttr);
const snowMat = new THREE.PointsMaterial({
  size: 0.06,
  map: makeSnowTexture(),
  color: 0xffffff,
  transparent: true,
  opacity: 0.9,
  depthWrite: false,
  sizeAttenuation: true,
});
const snow = new THREE.Points(snowGeo, snowMat);
snow.renderOrder = 1;
globe.add(snow);

// ---- Interaction: drag to spin, click to shake ----
let dragging = false;
let lastX = 0;
let lastY = 0;
let moved = 0;
let targetYaw = 0;
let currentYaw = 0;
let shake = 0;

function doShake(): void {
  shake = 1;
  for (let i = 0; i < SNOW_COUNT; i++) {
    falling[i] = 1;
    vy[i] = SHAKE_VY_MIN + Math.random() * (SHAKE_VY_MAX - SHAKE_VY_MIN); // flung upward
    vx[i] = (Math.random() - 0.5) * SHAKE_VX;
    vz[i] = (Math.random() - 0.5) * SHAKE_VX;
  }
}

const el = renderer.domElement;
el.style.touchAction = 'none';
el.addEventListener('pointerdown', (e) => {
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  moved = 0;
});
window.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  moved += Math.abs(dx) + Math.abs(dy);
  targetYaw -= dx * 0.005;
});
window.addEventListener('pointerup', () => {
  if (!dragging) return;
  dragging = false;
  if (moved < 6) doShake();
});

// ---- Main loop ----
const clock = new THREE.Clock();
function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // Slow auto-rotate while idle.
  if (!dragging) targetYaw += dt * 0.15;
  const lerp = 1 - Math.exp(-dt * 3);
  currentYaw += (targetYaw - currentYaw) * lerp;

  // Shake decays; adds a brief wobble to the spin (the globe never tilts).
  shake *= Math.exp(-dt * 1.5);
  if (shake < 0.001) shake = 0;
  const wobble = shake * 0.1;
  globe.rotation.y = currentYaw + (Math.random() - 0.5) * wobble;
  globe.rotation.x = 0;

  // Update snow: it falls and sways, then settles on the ground. Shaken snow rises and falls again.
  const dragFactor = Math.exp(-DRAG * dt);
  for (let i = 0; i < SNOW_COUNT; i++) {
    let ix = px[i]!;
    let iy = py[i]!;
    let iz = pz[i]!;
    let ixv = vx[i]!;
    let iyv = vy[i]!;
    let izv = vz[i]!;
    if (falling[i] === 1) {
      iyv -= GRAVITY * dt;
      ixv *= dragFactor;
      iyv *= dragFactor;
      izv *= dragFactor;
      ix += ixv * dt;
      iz += izv * dt;
      iy += iyv * dt;
      if (iy <= GROUND_Y) {
        // Settled: rest on the ground with a little height variation so the bed has texture.
        iy = GROUND_Y + Math.random() * 0.04;
        iyv = 0;
        falling[i] = 0;
      }
    }
    if (falling[i] === 1) {
      // A gentle sway while falling.
      const sw = swayAmp[i]!;
      const sw1 = Math.sin(t * swayFreq[i]! + swayPhase[i]!);
      snowPos[i * 3] = ix + sw1 * sw;
      snowPos[i * 3 + 1] = iy;
      snowPos[i * 3 + 2] = iz + Math.cos(t * swayFreq[i]! + swayPhase[i]!) * sw * 0.7;
    } else {
      snowPos[i * 3] = ix;
      snowPos[i * 3 + 1] = iy;
      snowPos[i * 3 + 2] = iz;
    }
    px[i] = ix;
    py[i] = iy;
    pz[i] = iz;
    vx[i] = ixv;
    vy[i] = iyv;
    vz[i] = izv;
  }
  snowPosAttr.needsUpdate = true;

  renderer.render(scene, camera);
}
animate();

// ---- Resize ----
window.addEventListener('resize', () => {
  const w = app.clientWidth;
  const h = app.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
});
