import * as THREE from 'three';

// The page starts here: a 3D snow globe with a miniature Chicago inside.
// Drag to spin, click to shake the snow up again.

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

// ---------- Renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(app.clientWidth, app.clientHeight);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
app.appendChild(renderer.domElement);

// ---------- Scene & camera ----------
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, app.clientWidth / app.clientHeight, 0.1, 120);
// Look down into the globe, the way you would look at a real one.
camera.position.set(0, 1.42, 3.28);
camera.lookAt(0, 0.1, -0.05);

// Deterministic randomness, so the city looks the same every time the page loads.
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261203);

// ---------- Sky: a winter night behind the globe ----------
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    uTop: { value: new THREE.Color(0x050a16) },
    uMid: { value: new THREE.Color(0x0d1a33) },
    uBottom: { value: new THREE.Color(0x1d3350) },
  },
  vertexShader: `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 uTop;
    uniform vec3 uMid;
    uniform vec3 uBottom;
    varying vec3 vDir;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 col = mix(uBottom, uMid, smoothstep(0.30, 0.62, h));
      col = mix(col, uTop, smoothstep(0.58, 1.0, h));

      // A scatter of stars: one small point per cell, so they stay tiny.
      vec2 sp = vec2(atan(vDir.z, vDir.x) * 9.0, asin(clamp(vDir.y, -1.0, 1.0)) * 14.0);
      vec2 cell = floor(sp);
      vec2 f = fract(sp);
      float pick = hash(cell);
      vec2 starPos = vec2(hash(cell + 1.37), hash(cell + 2.71));
      float d = distance(f, starPos);
      float star = smoothstep(0.09, 0.0, d) * step(0.972, pick);
      float twinkle = 0.55 + 0.45 * hash(cell + 7.7);
      col += vec3(0.85, 0.9, 1.0) * star * twinkle * smoothstep(0.35, 0.85, h);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(70, 32, 20), skyMat);
scene.add(sky);

// ---------- Lights ----------
scene.add(new THREE.AmbientLight(0x8fa8cc, 0.7));
const key = new THREE.DirectionalLight(0xfff4e2, 1.5);
key.position.set(2.6, 4.2, 3.2);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = -1.4;
key.shadow.camera.right = 1.4;
key.shadow.camera.top = 1.4;
key.shadow.camera.bottom = -1.4;
key.shadow.camera.near = 0.5;
key.shadow.camera.far = 12;
key.shadow.bias = -0.002;
scene.add(key);
const rim = new THREE.DirectionalLight(0x6f9ad6, 0.55);
rim.position.set(-3, 1.8, -2.6);
scene.add(rim);
const inside = new THREE.PointLight(0xffe6bb, 0.55, 7);
inside.position.set(-0.1, 0.85, -0.2);
scene.add(inside);

// ---------- The globe ----------
const globe = new THREE.Group();
scene.add(globe);

const DOME_R = 1.0;
const FLOOR_R = 0.9;

// Glass dome: mostly clear, with a bright rim where the curve catches the light.
const dome = new THREE.Mesh(
  new THREE.SphereGeometry(DOME_R, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uTint: { value: new THREE.Color(0xbddcff) },
      uRim: { value: new THREE.Color(0xeaf4ff) },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uTint;
      uniform vec3 uRim;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float f = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), 2.6);
        float a = 0.05 + f * 0.5;
        vec3 col = mix(uTint, uRim, f);
        gl_FragColor = vec4(col, a);
      }
    `,
  }),
);
dome.renderOrder = 4;
globe.add(dome);

// Snow-covered ground, with a faint street grid showing through.
function makeGroundTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx === null) throw new Error('canvas 2d context unavailable');
  const g = ctx.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, '#dbe6f2');
  g.addColorStop(1, '#c2d1e4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Streets: a soft grid of lines, a bit denser toward the city (upper left).
  ctx.strokeStyle = 'rgba(155,178,205,0.28)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  // Main avenues.
  ctx.strokeStyle = 'rgba(128,155,190,0.32)';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(FLOOR_R, 96),
  new THREE.MeshStandardMaterial({ map: makeGroundTexture(), color: 0xffffff, roughness: 0.92 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = 0.03;
ground.receiveShadow = true;
globe.add(ground);

// ---------- Water: one shader for the lake and the river ----------
const SHORE_X = 0.16; // the shoreline: Lake Michigan lies east of this
const LIGHT_DIR = new THREE.Vector3(2.6, 4.2, 3.2).normalize();

// The floor of the globe sits at y = 0.03 and the water is a little deeper, so
// the ground never pokes up through the troughs of the waves.
const WATER_Y = 0.055;

const waterVertexShader = `
  uniform float uTime;
  uniform float uAmp;
  varying vec3 vLocal;
  varying vec3 vNormal;
  varying vec3 vView;

  float waveHeight(vec2 p, float t) {
    float h = 0.0;
    h += sin(p.x * 5.0 + t * 1.10) * 0.50;
    h += sin(p.y * 6.3 - t * 0.90) * 0.40;
    h += sin((p.x + p.y) * 3.7 + t * 0.60) * 0.35;
    h += sin((p.x - p.y) * 8.1 - t * 1.70) * 0.18;
    return h;
  }

  void main() {
    vec3 pos = position;
    vec2 p = pos.xz;
    float e = 0.02;
    float h = waveHeight(p, uTime);
    float hx = waveHeight(p + vec2(e, 0.0), uTime);
    float hz = waveHeight(p + vec2(0.0, e), uTime);

    pos.y += h * uAmp;
    vLocal = pos;
    vNormal = normalize(vec3(-(hx - h) / e, 1.0, -(hz - h) / e));

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const waterFragmentShader = `
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uLight;
  uniform float uTime;
  uniform float uIsLake;
  uniform float uShoreX;
  uniform float uFloorR;
  varying vec3 vLocal;
  varying vec3 vNormal;
  varying vec3 vView;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    // The shoreline is a gentle curve rather than a straight line.
    float shoreAt(float z) {
      return uShoreX + 0.035 * sin(z * 2.2);
    }

    void main() {
      if (uIsLake > 0.5) {
        // Only the water east of the shoreline, inside the floor of the globe.
        if (vLocal.x < shoreAt(vLocal.z)) discard;
        if (length(vLocal.xz) > uFloorR) discard;
      }

      vec3 n = normalize(vNormal);
      vec3 v = normalize(vView);
      float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
      vec3 col = mix(uDeep, uShallow, fres);

      vec3 h = normalize(uLight + v);
      float spec = pow(max(dot(n, h), 0.0), 70.0);
      col += uLight * spec * 1.4;

      // Glitter on the surface.
      vec2 gp = floor(vLocal.xz * 42.0);
      float g = step(0.986, hash(gp + floor(uTime * 3.0)));
      float sparkle = g * pow(max(dot(n, h), 0.0), 8.0);
      col += vec3(1.0, 0.98, 0.92) * sparkle * 2.2;

      // Foam along the shoreline.
      if (uIsLake > 0.5) {
        float foam = smoothstep(shoreAt(vLocal.z) + 0.09, shoreAt(vLocal.z), vLocal.x);
        col = mix(col, vec3(0.85, 0.92, 1.0), foam * 0.5);
        // A soft edge where the water meets the rim of the globe.
        float edge = smoothstep(uFloorR, uFloorR - 0.05, length(vLocal.xz));
        col = mix(vec3(0.78, 0.86, 0.96), col, edge);
      }

      gl_FragColor = vec4(col, 1.0);
    }
`;

function makeWaterMaterial(isLake: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAmp: { value: isLake ? 0.014 : 0.009 },
      uIsLake: { value: isLake ? 1 : 0 },
      uShoreX: { value: SHORE_X },
      uFloorR: { value: FLOOR_R },
      uDeep: { value: new THREE.Color(0x1d4f7a) },
      uShallow: { value: new THREE.Color(0x4e97c4) },
      uLight: { value: new THREE.Color(0xffeccc) },
    },
    vertexShader: waterVertexShader,
    fragmentShader: waterFragmentShader,
  });
}

// The lake: a plane over the whole floor, cut back to the shoreline in the shader.
const lakeGeo = new THREE.PlaneGeometry(FLOOR_R * 2, FLOOR_R * 2, 90, 90);
lakeGeo.rotateX(-Math.PI / 2);
const lakeMat = makeWaterMaterial(true);
const lake = new THREE.Mesh(lakeGeo, lakeMat);
lake.position.y = WATER_Y;
lake.renderOrder = 1;
globe.add(lake);

// The Chicago River: it comes in from the west, curves past the north side of
// Grant Park and empties into the lake just at the shoreline.
const riverCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-0.62, 0, -0.62),
  new THREE.Vector3(-0.5, 0, -0.46),
  new THREE.Vector3(-0.34, 0, -0.34),
  new THREE.Vector3(-0.14, 0, -0.3),
  new THREE.Vector3(0.0, 0, -0.32),
  new THREE.Vector3(0.12, 0, -0.36),
  new THREE.Vector3(0.19, 0, -0.39),
]);

function makeRiverRibbon(curve: THREE.CatmullRomCurve3, width: number): THREE.BufferGeometry {
  const path = curve.getPoints(40);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const dir = new THREE.Vector3();
  const perp = new THREE.Vector3();
  let dist = 0;
  for (let i = 0; i < path.length; i++) {
    const p = path[i]!;
    const prev = path[Math.max(0, i - 1)]!;
    const next = path[Math.min(path.length - 1, i + 1)]!;
    dir.subVectors(next, prev);
    dir.y = 0;
    if (dir.lengthSq() === 0) dir.set(0, 0, 1);
    dir.normalize();
    perp.set(-dir.z, 0, dir.x).multiplyScalar(width / 2);
    if (i > 0) dist += p.distanceTo(path[i - 1]!);
    positions.push(p.x - perp.x, 0, p.z - perp.z);
    positions.push(p.x + perp.x, 0, p.z + perp.z);
    uvs.push(dist * 4, 0, dist * 4, 1);
    if (i < path.length - 1) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const riverMat = makeWaterMaterial(false);
const river = new THREE.Mesh(makeRiverRibbon(riverCurve, 0.05), riverMat);
river.position.y = WATER_Y + 0.002;
river.renderOrder = 1;
globe.add(river);

// ---------- The city ----------
const chicago = new THREE.Group();
globe.add(chicago);

function makeFacadeTexture(base: string, lit: number, cols: number, rows: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 192;
  const ctx = c.getContext('2d');
  if (ctx === null) throw new Error('canvas 2d context unavailable');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 96, 192);
  const cw = 96 / cols;
  const ch = 192 / rows;
  const r = mulberry32(9001 + cols * 31 + rows);
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      ctx.fillStyle = r() < lit ? '#ffe6a0' : '#141a26';
      ctx.fillRect(x * cw + 1.5, y * ch + 1.5, cw - 3, ch - 3);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

interface BuildingOpts {
  cols?: number;
  rows?: number;
  roof?: number;
  snowRoof?: boolean;
  metalness?: number;
  roughness?: number;
}

// A tower with lit windows on the sides and a snowy roof.
function makeBuilding(w: number, h: number, d: number, base: string, lit: number, opts: BuildingOpts = {}): THREE.Mesh {
  const cols = opts.cols ?? 4;
  const rows = opts.rows ?? 8;
  const tex = makeFacadeTexture(base, lit, cols, rows);
  tex.repeat.set(Math.max(1, Math.round(w / 0.07)), Math.max(1, Math.round(h / 0.06)));
  const side = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: opts.roughness ?? 0.85,
    metalness: opts.metalness ?? 0.1,
  });
  const roof = new THREE.MeshStandardMaterial({ color: opts.roof ?? 0xeef4fb, roughness: 0.8 });
  // BoxGeometry face order: [right, left, top, bottom, front, back]
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, roof, roof, side, side]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Willis Tower: nine bundled tubes stepping up, with two antennae.
function makeWillisTower(): THREE.Group {
  const g = new THREE.Group();
  const tubeW = 0.062;
  const step = 0.068;
  const heights = [0.5, 0.5, 0.34, 0.34, 0.34, 0.34, 0.5, 0.5, 0.34];
  for (let i = 0; i < 9; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const h = heights[i]!;
    const tube = makeBuilding(tubeW, h, tubeW, '#39445e', 0.72, { cols: 3, rows: 10, metalness: 0.25 });
    tube.position.set((col - 1) * step, h / 2, (row - 1) * step);
    g.add(tube);
  }
  const spireMat = new THREE.MeshStandardMaterial({ color: 0xb6c0d0, roughness: 0.4, metalness: 0.7 });
  for (const [sx, sz] of [[-step, -step], [step, -step]] as Array<[number, number]>) {
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.009, 0.15, 6), spireMat);
    spire.position.set(sx, 0.57, sz);
    g.add(spire);
  }
  return g;
}

// Hancock Tower: a tapered black tower with two masts.
function makeHancockTower(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.062, 0.58, 4),
    new THREE.MeshStandardMaterial({ color: 0x1b2233, roughness: 0.45, metalness: 0.45 }),
  );
  body.rotation.y = Math.PI / 4;
  body.position.y = 0.29;
  body.castShadow = true;
  g.add(body);
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x99a4b6, roughness: 0.4, metalness: 0.7 });
  for (const x of [-0.018, 0.018]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.11, 6), mastMat);
    mast.position.set(x, 0.62, 0);
    g.add(mast);
  }
  return g;
}

// The Aon Center: a tall white slab.
function makeAonCenter(): THREE.Group {
  const g = new THREE.Group();
  const body = makeBuilding(0.075, 0.54, 0.075, '#dfe7f2', 0.22, { cols: 3, rows: 12, roughness: 0.6 });
  body.position.y = 0.27;
  g.add(body);
  return g;
}

// Marina City: the two round corn-cob towers.
function makeMarinaCity(): THREE.Group {
  const g = new THREE.Group();
  for (const [x, z] of [[-0.045, 0], [0.045, 0]] as Array<[number, number]>) {
    const cob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.04, 0.4, 14),
      new THREE.MeshStandardMaterial({ color: 0x9aa6b8, roughness: 0.8 }),
    );
    cob.position.set(x, 0.2, z);
    cob.castShadow = true;
    g.add(cob);
  }
  return g;
}

// The Board of Trade: a stepped Art Deco tower with a pyramid top.
function makeBoardOfTrade(): THREE.Group {
  const g = new THREE.Group();
  let w = 0.085;
  let y = 0;
  for (const h of [0.16, 0.11, 0.07]) {
    const step = makeBuilding(w, h, w, '#8e97a8', 0.5, { cols: 3, rows: 5 });
    step.position.y = y + h / 2;
    g.add(step);
    y += h;
    w *= 0.82;
  }
  const pyramid = new THREE.Mesh(
    new THREE.ConeGeometry(w * 0.8, 0.06, 4),
    new THREE.MeshStandardMaterial({ color: 0xe8eef7, roughness: 0.7 }),
  );
  pyramid.position.y = y + 0.03;
  pyramid.rotation.y = Math.PI / 4;
  g.add(pyramid);
  return g;
}

// Navy Pier's Ferris wheel, on a pier out in the lake.
const ferris = new THREE.Group();
function makeFerrisWheel(): THREE.Group {
  const g = new THREE.Group();
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf5, roughness: 0.45, metalness: 0.4 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.005, 8, 40), rimMat);
  g.add(ring);
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0xc6cede, roughness: 0.5, metalness: 0.4 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.004, 0.004), spokeMat);
    spoke.position.set(Math.cos(a) * 0.029, Math.sin(a) * 0.029, 0);
    spoke.rotation.z = a;
    g.add(spoke);
    const car = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.012, 0.012),
      new THREE.MeshStandardMaterial({ color: 0xd8443f, roughness: 0.6 }),
    );
    car.position.set(Math.cos(a) * 0.062, Math.sin(a) * 0.062, 0);
    g.add(car);
  }
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.009, 0.016, 10),
    new THREE.MeshStandardMaterial({ color: 0x9aa4b6, roughness: 0.5, metalness: 0.5 }),
  );
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  return g;
}
const wheel = makeFerrisWheel();
// The wheel stands above the water on its pier.
wheel.position.y = 0.125;
ferris.add(wheel);
for (const x of [-0.035, 0.035]) {
  const leg = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.1, 0.006),
    new THREE.MeshStandardMaterial({ color: 0xb9c3d2, roughness: 0.5, metalness: 0.5 }),
  );
  leg.position.set(x, 0.062, 0);
  leg.rotation.z = x > 0 ? -0.35 : 0.35;
  ferris.add(leg);
}
const pier = new THREE.Mesh(
  new THREE.BoxGeometry(0.2, 0.014, 0.1),
  new THREE.MeshStandardMaterial({ color: 0x6b5540, roughness: 0.9 }),
);
pier.position.set(0, 0.042, 0);
pier.receiveShadow = true;
ferris.add(pier);
ferris.position.set(0.46, 0, -0.2);
chicago.add(ferris);

// ---------- Landmarks ----------
const willis = makeWillisTower();
willis.position.set(-0.34, 0.03, -0.42);
chicago.add(willis);

const hancock = makeHancockTower();
hancock.position.set(-0.52, 0.03, -0.62);
chicago.add(hancock);

const aon = makeAonCenter();
aon.position.set(-0.24, 0.03, -0.62);
chicago.add(aon);

const marina = makeMarinaCity();
marina.position.set(-0.68, 0.03, -0.4);
chicago.add(marina);

const bot = makeBoardOfTrade();
bot.position.set(-0.28, 0.03, -0.2);
chicago.add(bot);

// ---------- The rest of the Loop: a grid of towers around the landmarks ----------
const taken: Array<[number, number, number]> = [
  [-0.34, -0.42, 0.16],
  [-0.52, -0.62, 0.15],
  [-0.24, -0.62, 0.13],
  [-0.68, -0.4, 0.13],
  [-0.28, -0.2, 0.12],
];

function isTaken(x: number, z: number): boolean {
  for (const [tx, tz, tr] of taken) {
    if (Math.hypot(x - tx, z - tz) < tr) return true;
  }
  return false;
}

const palettes: Array<[string, number]> = [
  ['#2f3a55', 0.6],
  ['#26314a', 0.65],
  ['#313c58', 0.55],
  ['#2b3650', 0.6],
  ['#3a4560', 0.5],
  ['#39445e', 0.6],
];

for (let gx = 0; gx < 5; gx++) {
  for (let gz = 0; gz < 5; gz++) {
    const x = -0.66 + gx * 0.108;
    const z = -0.66 + gz * 0.108;
    if (isTaken(x, z)) continue;
    const h = 0.1 + rand() * 0.16;
    const [base, lit] = palettes[Math.floor(rand() * palettes.length)]!;
    const b = makeBuilding(0.075 + rand() * 0.02, h, 0.075 + rand() * 0.02, base, lit, {
      cols: 3,
      rows: 5,
    });
    b.position.set(x, 0.03 + h / 2, z);
    chicago.add(b);
  }
}

// A few towers in Streeterville, north-east of the Loop.
for (let i = 0; i < 9; i++) {
  const x = -0.2 + rand() * 0.42;
  const z = -0.72 + rand() * 0.3;
  if (x > SHORE_X - 0.06) continue;
  const h = 0.12 + rand() * 0.2;
  const [base, lit] = palettes[Math.floor(rand() * palettes.length)]!;
  const b = makeBuilding(0.06 + rand() * 0.02, h, 0.06 + rand() * 0.02, base, lit, { cols: 3, rows: 6 });
  b.position.set(x, 0.03 + h / 2, z);
  chicago.add(b);
}

// ---------- Grant Park, between the city and the lake ----------
const GRANT = { x0: -0.1, x1: SHORE_X - 0.02, z0: -0.2, z1: 0.32 };

const parkGround = new THREE.Mesh(
  new THREE.PlaneGeometry(GRANT.x1 - GRANT.x0, GRANT.z1 - GRANT.z0),
  new THREE.MeshStandardMaterial({ color: 0x3f5c48, roughness: 1 }),
);
parkGround.rotation.x = -Math.PI / 2;
parkGround.position.set((GRANT.x0 + GRANT.x1) / 2, 0.034, (GRANT.z0 + GRANT.z1) / 2);
parkGround.receiveShadow = true;
chicago.add(parkGround);

// Paths through the park.
const pathMat = new THREE.MeshStandardMaterial({ color: 0xb9c3cf, roughness: 1 });
for (const pz of [-0.02, 0.16]) {
  const path = new THREE.Mesh(new THREE.BoxGeometry(GRANT.x1 - GRANT.x0, 0.004, 0.012), pathMat);
  path.position.set((GRANT.x0 + GRANT.x1) / 2, 0.038, pz);
  chicago.add(path);
}
const pathNS = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.004, GRANT.z1 - GRANT.z0), pathMat);
pathNS.position.set(0.1, 0.038, (GRANT.z0 + GRANT.z1) / 2);
chicago.add(pathNS);

// Snow-capped trees.
function makeTree(h: number): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.007, h * 0.3, 6),
    new THREE.MeshStandardMaterial({ color: 0x4a3627, roughness: 1 }),
  );
  trunk.position.y = h * 0.15;
  g.add(trunk);
  const foliage = new THREE.MeshStandardMaterial({ color: 0x2c4a34, roughness: 1 });
  const snow = new THREE.MeshStandardMaterial({ color: 0xf2f7ff, roughness: 0.9 });
  for (const [r, hh, y] of [[0.022, 0.4, 0.32], [0.016, 0.34, 0.52], [0.011, 0.26, 0.68]] as Array<[number, number, number]>) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h * hh, 8), foliage);
    cone.position.y = y * h;
    cone.castShadow = true;
    g.add(cone);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.82, h * hh * 0.42, 8), snow);
    cap.position.y = y * h + h * hh * 0.28;
    g.add(cap);
  }
  return g;
}

for (let i = 0; i < 34; i++) {
  const x = GRANT.x0 + 0.02 + rand() * (GRANT.x1 - GRANT.x0 - 0.04);
  const z = GRANT.z0 + 0.02 + rand() * (GRANT.z1 - GRANT.z0 - 0.04);
  // Keep the paths clear.
  if (Math.abs(z - -0.02) < 0.018 || Math.abs(z - 0.16) < 0.018 || Math.abs(x - 0.1) < 0.016) continue;
  const tree = makeTree(0.075 + rand() * 0.045);
  tree.position.set(x, 0.035, z);
  chicago.add(tree);
}

// The bandstand on the park's west side.
const bandstand = new THREE.Group();
const bandFloor = new THREE.Mesh(
  new THREE.CylinderGeometry(0.022, 0.024, 0.012, 12),
  new THREE.MeshStandardMaterial({ color: 0x8a94a4, roughness: 0.9 }),
);
bandstand.add(bandFloor);
const bandRoof = new THREE.Mesh(
  new THREE.ConeGeometry(0.024, 0.022, 12),
  new THREE.MeshStandardMaterial({ color: 0xe9eff8, roughness: 0.8 }),
);
bandRoof.position.y = 0.022;
bandstand.add(bandRoof);
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2;
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.002, 0.002, 0.014, 5),
    new THREE.MeshStandardMaterial({ color: 0xd6dee9, roughness: 0.8 }),
  );
  post.position.set(Math.cos(a) * 0.019, 0.013, Math.sin(a) * 0.019);
  bandstand.add(post);
}
bandstand.position.set(GRANT.x0 + 0.05, 0.038, GRANT.z1 - 0.07);
chicago.add(bandstand);

// ---------- Millennium Park and the Bean ----------
const millennium = new THREE.Mesh(
  new THREE.PlaneGeometry(0.3, 0.34),
  new THREE.MeshStandardMaterial({ color: 0x4a5f4e, roughness: 1 }),
);
millennium.rotation.x = -Math.PI / 2;
millennium.position.set(-0.24, 0.034, 0.16);
millennium.receiveShadow = true;
chicago.add(millennium);

const bean = new THREE.Mesh(
  new THREE.SphereGeometry(0.045, 32, 20),
  new THREE.MeshStandardMaterial({ color: 0xd8dee8, roughness: 0.08, metalness: 1 }),
);
bean.scale.set(1, 0.42, 1);
bean.position.set(-0.22, 0.05, 0.2);
bean.castShadow = true;
chicago.add(bean);

for (let i = 0; i < 8; i++) {
  const x = -0.36 + rand() * 0.26;
  const z = 0.02 + rand() * 0.3;
  const tree = makeTree(0.07 + rand() * 0.04);
  tree.position.set(x, 0.035, z);
  chicago.add(tree);
}

// ---------- The foreground: a row of trees along the lakeside promenade ----------
// They stand on the snowy shore, west of the water.
for (let i = 0; i < 9; i++) {
  const x = -0.62 + i * 0.075;
  const tree = makeTree(0.07 + rand() * 0.035);
  tree.position.set(x, 0.035, 0.42 + rand() * 0.05);
  chicago.add(tree);
}

// ---------- The fixed base ----------
// The base is a wooden drum; its top is below the snowy floor, so the
// floor of the globe is never hidden by it.
const base = new THREE.Mesh(
  new THREE.CylinderGeometry(0.9, 1.05, 0.28, 64),
  new THREE.MeshStandardMaterial({ color: 0x7a4a2b, roughness: 0.7, metalness: 0.05 }),
);
base.position.y = -0.14;
base.receiveShadow = true;
scene.add(base);

// A rounded wooden lip around the edge of the floor.
const baseLip = new THREE.Mesh(
  new THREE.TorusGeometry(0.9, 0.032, 12, 64),
  new THREE.MeshStandardMaterial({ color: 0x5a3620, roughness: 0.7 }),
);
baseLip.rotation.x = Math.PI / 2;
baseLip.position.y = 0.004;
scene.add(baseLip);

// ---------- Snow inside the globe ----------
const SNOW_COUNT = 2000;

const snowVertexShader = `
  attribute float aSize;
  attribute float aAlpha;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (260.0 / max(-mv.z, 0.001));
    gl_Position = projectionMatrix * mv;
  }
`;

const snowFragmentShader = `
  uniform sampler2D uMap;
  varying float vAlpha;
  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    if (tex.a < 0.02) discard;
    gl_FragColor = vec4(tex.rgb, tex.a * vAlpha);
  }
`;

function makeSnowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx === null) throw new Error('canvas 2d context unavailable');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const snowPos = new Float32Array(SNOW_COUNT * 3);
const snowSize = new Float32Array(SNOW_COUNT);
const snowAlpha = new Float32Array(SNOW_COUNT);
const sx = new Float32Array(SNOW_COUNT);
const sy = new Float32Array(SNOW_COUNT);
const sz = new Float32Array(SNOW_COUNT);
const svx = new Float32Array(SNOW_COUNT);
const svy = new Float32Array(SNOW_COUNT);
const svz = new Float32Array(SNOW_COUNT);
const falling = new Uint8Array(SNOW_COUNT);
const swayPhase = new Float32Array(SNOW_COUNT);
const swayAmp = new Float32Array(SNOW_COUNT);
const swayFreq = new Float32Array(SNOW_COUNT);

// Snow physics: gravity pulls the snow down and drag slows it, so it drifts
// gently. When the globe is shaken the snow is flung up and spirals down.
const GRAVITY = 0.5;
const DRAG = 0.95;
const GROUND_Y = 0.06;
const SHAKE_VY_MIN = 1.3;
const SHAKE_VY_MAX = 1.9;
const SHAKE_VX = 0.55;
// A tangential velocity makes the snow spiral as it falls.
const SWIRL = 0.9;
// The snow stays inside the dome: it never travels past this radius.
const SNOW_R = 0.94;

function resetParticle(i: number): void {
  const r = 0.9 * Math.cbrt(rand());
  const theta = Math.acos(rand());
  const phi = rand() * Math.PI * 2;
  sx[i] = r * Math.sin(theta) * Math.cos(phi);
  sy[i] = r * Math.cos(theta);
  sz[i] = r * Math.sin(theta) * Math.sin(phi);
  svx[i] = 0;
  svy[i] = 0;
  svz[i] = 0;
  falling[i] = 1;
  swayPhase[i] = rand() * Math.PI * 2;
  swayAmp[i] = 0.025 + rand() * 0.05;
  swayFreq[i] = 0.6 + rand() * 1.2;
  snowSize[i] = 0.028 + rand() * 0.055;
  snowAlpha[i] = 0.5 + rand() * 0.5;
  snowPos[i * 3] = sx[i];
  snowPos[i * 3 + 1] = sy[i];
  snowPos[i * 3 + 2] = sz[i];
}
for (let i = 0; i < SNOW_COUNT; i++) resetParticle(i);

const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSize, 1));
snowGeo.setAttribute('aAlpha', new THREE.BufferAttribute(snowAlpha, 1));
const snowMat = new THREE.ShaderMaterial({
  uniforms: { uMap: { value: makeSnowTexture() } },
  vertexShader: snowVertexShader,
  fragmentShader: snowFragmentShader,
  transparent: true,
  depthWrite: false,
});
const snow = new THREE.Points(snowGeo, snowMat);
snow.renderOrder = 3;
globe.add(snow);

// ---------- Snow falling in the room, outside the globe ----------
const OUT_SNOW = 700;
const outPos = new Float32Array(OUT_SNOW * 3);
const outSize = new Float32Array(OUT_SNOW);
const outAlpha = new Float32Array(OUT_SNOW);
const outSpeed = new Float32Array(OUT_SNOW);
for (let i = 0; i < OUT_SNOW; i++) {
  outPos[i * 3] = (rand() - 0.5) * 16;
  outPos[i * 3 + 1] = rand() * 8 - 3;
  outPos[i * 3 + 2] = (rand() - 0.5) * 12;
  outSize[i] = 0.03 + rand() * 0.06;
  outAlpha[i] = 0.12 + rand() * 0.3;
  outSpeed[i] = 0.25 + rand() * 0.45;
}
const outGeo = new THREE.BufferGeometry();
outGeo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
outGeo.setAttribute('aSize', new THREE.BufferAttribute(outSize, 1));
outGeo.setAttribute('aAlpha', new THREE.BufferAttribute(outAlpha, 1));
const outSnow = new THREE.Points(
  outGeo,
  new THREE.ShaderMaterial({
    uniforms: { uMap: { value: makeSnowTexture() } },
    vertexShader: snowVertexShader,
    fragmentShader: snowFragmentShader,
    transparent: true,
    depthWrite: false,
  }),
);
outSnow.renderOrder = 5;
scene.add(outSnow);

// ---------- Interaction: drag to spin, click to shake ----------
let dragging = false;
let lastX = 0;
let lastY = 0;
let moved = 0;
// The default angle puts the lake and Grant Park in front of the city.
const START_YAW = -0.6;
let targetYaw = START_YAW;
let currentYaw = START_YAW;
let shake = 0;

function doShake(): void {
  shake = 1;
  for (let i = 0; i < SNOW_COUNT; i++) {
    falling[i] = 1;
    svy[i] = SHAKE_VY_MIN + rand() * (SHAKE_VY_MAX - SHAKE_VY_MIN);
    // A random direction, so the snow is flung outwards and spins.
    const a = rand() * Math.PI * 2;
    const push = SHAKE_VX * (0.4 + rand() * 0.6);
    svx[i] = Math.cos(a) * push;
    svz[i] = Math.sin(a) * push;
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

// ---------- Main loop ----------
const clock = new THREE.Clock();
function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (!dragging) targetYaw += dt * 0.035;
  const lerp = 1 - Math.exp(-dt * 3);
  currentYaw += (targetYaw - currentYaw) * lerp;

  shake *= Math.exp(-dt * 1.5);
  if (shake < 0.001) shake = 0;
  const wobble = shake * 0.09;
  globe.rotation.y = currentYaw + (Math.random() - 0.5) * wobble;
  globe.rotation.x = 0;

  // The water ripples, the Ferris wheel turns.
  lakeMat.uniforms['uTime']!.value = t;
  riverMat.uniforms['uTime']!.value = t;
  wheel.rotation.z = t * 0.25;

  // Snow inside the globe.
  const dragFactor = Math.exp(-DRAG * dt);
  for (let i = 0; i < SNOW_COUNT; i++) {
    let ix = sx[i]!;
    let iy = sy[i]!;
    let iz = sz[i]!;
    let ixv = svx[i]!;
    let iyv = svy[i]!;
    let izv = svz[i]!;
    if (falling[i] === 1) {
      iyv -= GRAVITY * dt;
      ixv *= dragFactor;
      iyv *= dragFactor;
      izv *= dragFactor;

      // A gentle spiral around the centre of the globe, so shaken snow swirls.
      const rx = ix;
      const rz = iz;
      const rl = Math.hypot(rx, rz);
      if (rl > 0.0001) {
        ixv += (-rz / rl) * SWIRL * dt;
        izv += (rx / rl) * SWIRL * dt;
      }

      ix += ixv * dt;
      iz += izv * dt;
      iy += iyv * dt;

      // Keep the snow inside the dome: bounce it off the glass.
      const flat = Math.hypot(ix, iz);
      const ceiling = Math.sqrt(Math.max(0, SNOW_R * SNOW_R - flat * flat));
      if (iy > ceiling) {
        // Reflect downwards and slow it down.
        iy = ceiling;
        iyv = -Math.abs(iyv) * 0.25;
        ixv *= 0.6;
        izv *= 0.6;
      }
      if (flat > SNOW_R) {
        // Reflect back towards the middle.
        const s = SNOW_R / flat;
        ix = rx * s;
        iz = rz * s;
        const nx = -rz / flat;
        const nz = rx / flat;
        const dot = ixv * nx + izv * nz;
        ixv -= 2 * dot * nx;
        izv -= 2 * dot * nz;
      }

      if (iy <= GROUND_Y) {
        iy = GROUND_Y + rand() * 0.035;
        iyv = 0;
        falling[i] = 0;
      }
    }
    if (falling[i] === 1) {
      const sw = swayAmp[i]!;
      const ph = swayPhase[i]!;
      const fq = swayFreq[i]!;
      snowPos[i * 3] = ix + Math.sin(t * fq + ph) * sw;
      snowPos[i * 3 + 1] = iy;
      snowPos[i * 3 + 2] = iz + Math.cos(t * fq + ph) * sw * 0.7;
    } else {
      snowPos[i * 3] = ix;
      snowPos[i * 3 + 1] = iy;
      snowPos[i * 3 + 2] = iz;
    }
    sx[i] = ix;
    sy[i] = iy;
    sz[i] = iz;
    svx[i] = ixv;
    svy[i] = iyv;
    svz[i] = izv;
  }
  snowGeo.attributes['position']!.needsUpdate = true;

  // Snow falling outside the globe.
  for (let i = 0; i < OUT_SNOW; i++) {
    let y = outPos[i * 3 + 1]! - outSpeed[i]! * dt;
    let x = outPos[i * 3]! + Math.sin(t * 0.4 + i) * 0.002;
    if (y < -3.5) {
      y = 5;
      x = (rand() - 0.5) * 16;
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
