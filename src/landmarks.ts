import * as THREE from 'three';
import {
  GROUND_Y,
  WATER_Y,
  clampHeightToDome,
  mulberry32,
  registerNightLit,
  shoreX,
} from './utils';
import { getFacadeTextures, getMarinaCityTextures, makeSnowflakeTexture } from './textures';

export interface LandmarksResult {
  group: THREE.Group;
  ferrisWheel: THREE.Group;
  beacons: THREE.Mesh[];
  fountainJets: THREE.Group;
  update: (time: number, nightFactor: number) => void;
}

interface BuildingStyle {
  base: string;
  windowDay: string;
  litRatio: number;
  cols: number;
  rows: number;
  seed: number;
  style?: 'grid' | 'horizontal' | 'vertical' | 'xbrace';
  roofColor?: number;
  metalness?: number;
  roughness?: number;
  emissiveTint?: number;
  nightGlow?: number;
}

function makeBuildingMesh(w: number, h: number, d: number, opts: BuildingStyle): THREE.Mesh {
  const { map, emissiveMap } = getFacadeTextures(
    opts.base,
    opts.windowDay,
    opts.litRatio,
    opts.cols,
    opts.rows,
    opts.seed,
    opts.style ?? 'grid',
  );

  const sideMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      map,
      emissiveMap,
      emissive: new THREE.Color(opts.emissiveTint ?? 0xffdf9e),
      emissiveIntensity: 0,
      roughness: opts.roughness ?? 0.65,
      metalness: opts.metalness ?? 0.25,
    }),
    opts.nightGlow ?? 1.7,
    0.05,
  );

  const roofMat = new THREE.MeshStandardMaterial({
    color: opts.roofColor ?? 0xe8eff8,
    roughness: 0.85,
    metalness: 0.05,
  });

  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [
    sideMat,
    sideMat,
    roofMat,
    roofMat,
    sideMat,
    sideMat,
  ]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeAviationBeacon(beacons: THREE.Mesh[]): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xff2a2a,
    emissive: new THREE.Color(0xff2222),
    emissiveIntensity: 2.0,
    roughness: 0.3,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 8), mat);
  beacons.push(m);
  return m;
}

// ---------- Iconic Chicago Skyscrapers ----------

// Willis Tower (Sears Tower): authentic 9-tube bundled stepped silhouette + twin white antennae.
function makeWillisTower(beacons: THREE.Mesh[]): THREE.Group {
  const g = new THREE.Group();
  const tubeW = 0.032;
  const step = 0.0315;
  // Authentic 3x3 relative heights (50, 66, 90, 108 floors)
  const heights = [
    0.26, 0.36, 0.26,
    0.36, 0.54, 0.45,
    0.45, 0.54, 0.36,
  ];
  for (let i = 0; i < 9; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const h = heights[i]!;
    const tube = makeBuildingMesh(tubeW, h, tubeW, {
      base: '#191f2a',
      windowDay: '#2a3446',
      litRatio: 0.52,
      cols: 4,
      rows: Math.round(h * 44),
      seed: 100 + i * 17,
      metalness: 0.45,
      roughness: 0.4,
      roofColor: 0x3b4454,
      nightGlow: 1.85,
    });
    tube.position.set((col - 1) * step, h / 2, (row - 1) * step);
    g.add(tube);
  }

  // Twin iconic white broadcast antennae on the two 108-story tubes
  const spireMat = new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.35, metalness: 0.5 });
  const spirePositions: Array<[number, number]> = [
    [0, 0],
    [0, step],
  ];
  for (const [sx, sz] of spirePositions) {
    const baseSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0045, 0.125, 8), spireMat);
    baseSpire.position.set(sx, 0.54 + 0.0625, sz);
    g.add(baseSpire);

    const beacon = makeAviationBeacon(beacons);
    beacon.position.set(sx, 0.54 + 0.128, sz);
    g.add(beacon);
  }
  return g;
}

// 875 N Michigan Ave (John Hancock Center): tapered dark steel with X-bracing, crown light band, twin masts.
function makeHancockTower(beacons: THREE.Mesh[]): THREE.Group {
  const g = new THREE.Group();
  const h = 0.46;
  const { map, emissiveMap } = getFacadeTextures(
    '#161b26',
    '#273347',
    0.5,
    6,
    24,
    202,
    'xbrace',
  );
  const bodyMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      map,
      emissiveMap,
      emissive: new THREE.Color(0xffe0a8),
      emissiveIntensity: 0,
      roughness: 0.42,
      metalness: 0.5,
    }),
    1.8,
    0.05,
  );

  // 4-sided tapered frustum rotated 45 deg so flat sides align with N/S/E/W
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.058, h, 4), bodyMat);
  body.rotation.y = Math.PI / 4;
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Signature glowing white crown band near the top
  const bandMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xeef6ff),
      emissiveIntensity: 0,
      roughness: 0.2,
    }),
    2.2,
    0.1,
  );
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.007, 0.054), bandMat);
  band.position.y = h - 0.022;
  g.add(band);

  // Twin white antennae
  const mastMat = new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.35, metalness: 0.5 });
  for (const mx of [-0.015, 0.015]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0038, 0.105, 8), mastMat);
    mast.position.set(mx, h + 0.052, 0);
    g.add(mast);
    const beacon = makeAviationBeacon(beacons);
    beacon.position.set(mx, h + 0.107, 0);
    g.add(beacon);
  }
  return g;
}

// Trump International Hotel & Tower: sleek reflective blue-silver stepped glass tower + needle spire.
function makeTrumpTower(beacons: THREE.Mesh[]): THREE.Group {
  const g = new THREE.Group();
  const tiers: Array<[number, number, number, number, number]> = [
    // [w, h, d, offsetX, offsetZ]
    [0.068, 0.16, 0.044, 0, 0],
    [0.054, 0.29, 0.038, -0.005, 0],
    [0.04, 0.42, 0.032, -0.01, 0],
  ];
  for (let i = 0; i < tiers.length; i++) {
    const [w, h, d, ox, oz] = tiers[i]!;
    const mesh = makeBuildingMesh(w, h, d, {
      base: '#6f8da8',
      windowDay: '#9ec0dc',
      litRatio: 0.46,
      cols: 6,
      rows: Math.round(h * 45),
      seed: 310 + i * 19,
      style: 'horizontal',
      metalness: 0.65,
      roughness: 0.22,
      roofColor: 0xdbe7f2,
      emissiveTint: 0xdceeff,
      nightGlow: 1.5,
    });
    mesh.position.set(ox, h / 2, oz);
    g.add(mesh);
  }
  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0012, 0.0035, 0.09, 8),
    new THREE.MeshStandardMaterial({ color: 0xe6eef6, metalness: 0.7, roughness: 0.3 }),
  );
  spire.position.set(-0.01, 0.42 + 0.045, 0);
  g.add(spire);
  const beacon = makeAviationBeacon(beacons);
  beacon.position.set(-0.01, 0.42 + 0.092, 0);
  g.add(beacon);
  return g;
}

// Aon Center: tall crisp white-granite vertical monolith overlooking Millennium Park.
function makeAonCenter(): THREE.Group {
  const g = new THREE.Group();
  const h = 0.45;
  const body = makeBuildingMesh(0.068, h, 0.056, {
    base: '#dce3ec',
    windowDay: '#6d7b8c',
    litRatio: 0.38,
    cols: 8,
    rows: 22,
    seed: 401,
    style: 'vertical',
    roughness: 0.5,
    metalness: 0.15,
    roofColor: 0xf0f4fa,
    nightGlow: 1.5,
  });
  body.position.y = h / 2;
  g.add(body);

  // Illuminated crown trim
  const crownMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xfff1d4),
      emissiveIntensity: 0,
    }),
    1.6,
    0.05,
  );
  const crown = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.008, 0.058), crownMat);
  crown.position.y = h - 0.006;
  g.add(crown);
  return g;
}

// Two Prudential Plaza: stepped granite tower with signature pyramid crown & tall needle spire.
function makeTwoPrudential(): THREE.Group {
  const g = new THREE.Group();
  const body = makeBuildingMesh(0.062, 0.32, 0.062, {
    base: '#aeb8c6',
    windowDay: '#465468',
    litRatio: 0.45,
    cols: 6,
    rows: 16,
    seed: 505,
    roughness: 0.55,
    metalness: 0.25,
    nightGlow: 1.5,
  });
  body.position.y = 0.16;
  g.add(body);

  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.044, 0.085, 4),
    new THREE.MeshStandardMaterial({ color: 0xc2ccd8, roughness: 0.5, metalness: 0.3 }),
  );
  cone.rotation.y = Math.PI / 4;
  cone.position.y = 0.32 + 0.0425;
  cone.castShadow = true;
  g.add(cone);

  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.001, 0.0028, 0.075, 6),
    new THREE.MeshStandardMaterial({ color: 0xe2eaf2, metalness: 0.7, roughness: 0.3 }),
  );
  spire.position.y = 0.32 + 0.085 + 0.035;
  g.add(spire);
  return g;
}

// St. Regis Chicago (Vista Tower): three stepped blue-green undulating glass frustum towers!
function makeStRegis(): THREE.Group {
  const g = new THREE.Group();
  const heights = [0.36, 0.28, 0.21];
  const xs = [-0.028, 0, 0.028];
  for (let i = 0; i < 3; i++) {
    const h = heights[i]!;
    const segs = 4;
    const sh = h / segs;
    for (let s = 0; s < segs; s++) {
      const w = s % 2 === 0 ? 0.026 : 0.021;
      const seg = makeBuildingMesh(w, sh + 0.002, w, {
        base: '#3b7c8e',
        windowDay: '#72b6c8',
        litRatio: 0.5,
        cols: 4,
        rows: 5,
        seed: 610 + i * 20 + s,
        style: 'horizontal',
        metalness: 0.65,
        roughness: 0.2,
        emissiveTint: 0xdff6ff,
        nightGlow: 1.5,
      });
      seg.position.set(xs[i]!, s * sh + sh / 2, 0);
      g.add(seg);
    }
  }
  return g;
}

// Marina City: twin iconic cylindrical "corncob" towers along the north bank of the river.
function makeMarinaCity(): THREE.Group {
  const g = new THREE.Group();
  const { map, emissiveMap } = getMarinaCityTextures();
  const cobMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      map,
      emissiveMap,
      emissive: new THREE.Color(0xffe0a6),
      emissiveIntensity: 0,
      roughness: 0.7,
      metalness: 0.15,
    }),
    1.65,
    0.05,
  );
  const topMat = new THREE.MeshStandardMaterial({ color: 0xd8e0ea, roughness: 0.7 });

  for (const ox of [-0.028, 0.028]) {
    const cob = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.024, 0.27, 18), [
      cobMat,
      topMat,
      topMat,
    ]);
    cob.position.set(ox, 0.135, 0);
    cob.castShadow = true;
    cob.receiveShadow = true;
    g.add(cob);

    // Rooftop penthouse cylinder
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.022, 12), topMat);
    core.position.set(ox, 0.281, 0);
    g.add(core);
  }
  return g;
}

// Crain Communications Building (Diamond Building) on Michigan Ave.
function makeDiamondBuilding(): THREE.Group {
  const g = new THREE.Group();
  const h = 0.27;
  const body = makeBuildingMesh(0.056, h, 0.044, {
    base: '#9da9b8',
    windowDay: '#4b5a6e',
    litRatio: 0.48,
    cols: 5,
    rows: 14,
    seed: 711,
    roughness: 0.45,
    metalness: 0.35,
    nightGlow: 1.5,
  });
  body.position.y = h / 2;
  g.add(body);

  // Signature slanted glowing diamond crown
  const diamondMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0xd4dde8,
      emissive: new THREE.Color(0xfff0cc),
      emissiveIntensity: 0,
      roughness: 0.35,
      metalness: 0.3,
    }),
    1.5,
    0.05,
  );
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.039, 0.068, 4), diamondMat);
  crown.rotation.y = Math.PI / 4;
  crown.scale.set(1, 1, 0.78);
  crown.position.y = h + 0.034;
  crown.castShadow = true;
  g.add(crown);
  return g;
}

// Chicago Board of Trade: stepped Art Deco limestone tower with pitched roof & golden Ceres.
function makeBoardOfTrade(): THREE.Group {
  const g = new THREE.Group();
  const steps: Array<[number, number, number]> = [
    [0.072, 0.12, 0.064],
    [0.056, 0.095, 0.05],
    [0.042, 0.075, 0.038],
  ];
  let y = 0;
  for (let i = 0; i < steps.length; i++) {
    const [w, h, d] = steps[i]!;
    const seg = makeBuildingMesh(w, h, d, {
      base: '#b9b4a8',
      windowDay: '#4a4e58',
      litRatio: 0.46,
      cols: 5,
      rows: 7,
      seed: 800 + i * 13,
      roughness: 0.75,
      metalness: 0.1,
      nightGlow: 1.5,
    });
    seg.position.y = y + h / 2;
    g.add(seg);
    y += h;
  }

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(0.03, 0.048, 4),
    new THREE.MeshStandardMaterial({ color: 0x5c6870, roughness: 0.65, metalness: 0.3 }),
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.y = y + 0.024;
  g.add(roof);

  // Tiny golden Ceres statue
  const ceres = new THREE.Mesh(
    new THREE.CylinderGeometry(0.002, 0.003, 0.016, 6),
    registerNightLit(
      new THREE.MeshStandardMaterial({
        color: 0xe8c468,
        emissive: new THREE.Color(0xffd570),
        emissiveIntensity: 0,
        metalness: 0.8,
        roughness: 0.25,
      }),
      1.6,
      0.1,
    ),
  );
  ceres.position.y = y + 0.052;
  g.add(ceres);
  return g;
}

// Wrigley Building: iconic white terracotta clock tower, brightly uplighted at night!
function makeWrigleyBuilding(): THREE.Group {
  const g = new THREE.Group();
  const mat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0xf4f0e8,
      emissive: new THREE.Color(0xfff1d6),
      emissiveIntensity: 0,
      roughness: 0.6,
    }),
    0.55,
    0.02,
  );
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.12, 0.036), mat);
  base.position.y = 0.06;
  base.castShadow = true;
  g.add(base);

  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.085, 0.026), mat);
  tower.position.set(0.008, 0.12 + 0.0425, 0);
  tower.castShadow = true;
  g.add(tower);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.038, 8), mat);
  spire.position.set(0.008, 0.205 + 0.019, 0);
  g.add(spire);
  return g;
}

// Tribune Tower: Neo-Gothic limestone tower with buttressed crown.
function makeTribuneTower(): THREE.Group {
  const g = new THREE.Group();
  const body = makeBuildingMesh(0.044, 0.18, 0.044, {
    base: '#c7c0b4',
    windowDay: '#4c525e',
    litRatio: 0.44,
    cols: 4,
    rows: 10,
    seed: 912,
    roughness: 0.75,
    nightGlow: 1.4,
  });
  body.position.y = 0.09;
  g.add(body);

  const crownMat = new THREE.MeshStandardMaterial({ color: 0xd4cdc0, roughness: 0.7 });
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.045, 8), crownMat);
  crown.position.y = 0.18 + 0.022;
  g.add(crown);
  return g;
}

// ---------- Navy Pier + Centennial Wheel + Lighthouse ----------
function makeNavyPier(beacons: THREE.Mesh[]): { pierGroup: THREE.Group; ferrisWheel: THREE.Group } {
  const pierGroup = new THREE.Group();
  const pierLength = 0.42;
  const pierWidth = 0.088;
  // Deck top well above WATER_Y (0.036) + max wave height (~0.006) -> deck at y = 0.058
  const deckY = WATER_Y + 0.022;

  // Concrete & timber pier deck
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xcbd2dc, roughness: 0.85 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(pierLength, 0.014, pierWidth), deckMat);
  deck.position.set(pierLength / 2, deckY, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  pierGroup.add(deck);

  // Dark wooden/concrete pilings reaching below the lakebed
  const pilingMat = new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.95 });
  for (let i = 0; i <= 7; i++) {
    const px = 0.03 + (i / 7) * (pierLength - 0.05);
    for (const pz of [-pierWidth * 0.42, pierWidth * 0.42]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.038, 6), pilingMat);
      piling.position.set(px, deckY - 0.02, pz);
      pierGroup.add(piling);
    }
  }

  // Navy Pier Exhibition / Festival Hall along the western half of the pier
  const hall = makeBuildingMesh(0.14, 0.032, 0.048, {
    base: '#9c4a3c',
    windowDay: '#526880',
    litRatio: 0.72,
    cols: 8,
    rows: 2,
    seed: 1201,
    roofColor: 0xe6edf6,
    nightGlow: 1.7,
  });
  hall.position.set(0.095, deckY + 0.007 + 0.016, 0);
  pierGroup.add(hall);

  // East End Grand Ballroom (domed pavilion near the tip)
  const ballroomMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0xd8cfc2,
      emissive: new THREE.Color(0xffdfa6),
      emissiveIntensity: 0,
      roughness: 0.6,
    }),
    0.7,
    0.02,
  );
  const ballroom = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.024, 12), ballroomMat);
  ballroom.position.set(pierLength - 0.07, deckY + 0.018, 0);
  pierGroup.add(ballroom);
  const ballroomDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x62807a, roughness: 0.5, metalness: 0.3 }),
  );
  ballroomDome.position.set(pierLength - 0.07, deckY + 0.03, 0);
  pierGroup.add(ballroomDome);

  // Mini Chicago Harbor Lighthouse at the very tip of the pier
  const lhBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.009, 0.036, 10),
    new THREE.MeshStandardMaterial({ color: 0xf0f4f8, roughness: 0.5 }),
  );
  lhBase.position.set(pierLength - 0.018, deckY + 0.024, 0);
  pierGroup.add(lhBase);
  const lhCap = new THREE.Mesh(
    new THREE.ConeGeometry(0.008, 0.012, 10),
    new THREE.MeshStandardMaterial({ color: 0xb8362e, roughness: 0.5 }),
  );
  lhCap.position.set(pierLength - 0.018, deckY + 0.048, 0);
  pierGroup.add(lhCap);
  const lhLight = makeAviationBeacon(beacons);
  lhLight.position.set(pierLength - 0.018, deckY + 0.041, 0);
  pierGroup.add(lhLight);

  // ---------- Centennial Ferris Wheel ----------
  const wheelHolder = new THREE.Group();
  const ferrisWheel = new THREE.Group();
  const radius = 0.068;

  const rimMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0xf0f4fa,
      emissive: new THREE.Color(0xfff0c8),
      emissiveIntensity: 0,
      roughness: 0.35,
      metalness: 0.4,
    }),
    1.8,
    0.05,
  );
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.0038, 8, 36), rimMat);
  ferrisWheel.add(outerRing);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.65, 0.0022, 6, 28), rimMat);
  ferrisWheel.add(innerRing);

  const spokeMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0xd0d8e4,
      emissive: new THREE.Color(0x88ccff),
      emissiveIntensity: 0,
      roughness: 0.4,
      metalness: 0.5,
    }),
    1.1,
    0.02,
  );

  const gondolaMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0xd93d38,
      emissive: new THREE.Color(0xffb866),
      emissiveIntensity: 0,
      roughness: 0.5,
    }),
    1.5,
    0.05,
  );

  const spokes = 16;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(radius, 0.0022, 0.0022), spokeMat);
    spoke.position.set(Math.cos(a) * (radius / 2), Math.sin(a) * (radius / 2), 0);
    spoke.rotation.z = a;
    ferrisWheel.add(spoke);

    const car = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.013), gondolaMat);
    car.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    ferrisWheel.add(car);
  }

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.009, 0.018, 12),
    rimMat,
  );
  hub.rotation.x = Math.PI / 2;
  ferrisWheel.add(hub);

  ferrisWheel.position.y = radius + 0.028;
  wheelHolder.add(ferrisWheel);

  // A-frame support legs standing squarely on the pier deck
  const legMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd8, roughness: 0.45, metalness: 0.55 });
  for (const lz of [-0.012, 0.012]) {
    for (const lx of [-0.03, 0.03]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.105, 0.005), legMat);
      leg.position.set(lx, 0.048, lz);
      leg.rotation.z = lx > 0 ? 0.28 : -0.28;
      wheelHolder.add(leg);
    }
  }

  wheelHolder.position.set(0.245, deckY + 0.007, 0);
  pierGroup.add(wheelHolder);

  // Place Navy Pier starting right at the Streeterville shoreline (z = -0.32)
  const startX = shoreX(-0.32) - 0.025;
  pierGroup.position.set(startX, 0, -0.32);

  return { pierGroup, ferrisWheel };
}

// Art Institute of Chicago: Beaux-Arts limestone museum on Michigan Ave + twin iconic bronze lions!
function makeArtInstitute(): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd4cdc0, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x627c74, roughness: 0.65, metalness: 0.25 });

  // Main Beaux-Arts wing
  const main = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.026, 0.088), stoneMat);
  main.position.y = 0.013;
  main.castShadow = true;
  main.receiveShadow = true;
  g.add(main);

  // Copper-green hipped roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.008, 0.078), roofMat);
  roof.position.y = 0.03;
  g.add(roof);

  // Warmly lit arched entrance facing Michigan Ave (-X)
  const archMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0x3b342c,
      emissive: new THREE.Color(0xffdfa0),
      emissiveIntensity: 0,
    }),
    1.5,
    0.05,
  );
  const entrance = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.016, 0.028), archMat);
  entrance.position.set(-0.026, 0.01, 0);
  g.add(entrance);

  // Grand entrance steps
  const steps = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.005, 0.034), stoneMat);
  steps.position.set(-0.034, 0.0025, 0);
  g.add(steps);

  // Iconic twin bronze lions guarding Michigan Ave!
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x3f6b56, roughness: 0.45, metalness: 0.6 });
  for (const lz of [-0.016, 0.016]) {
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.006, 0.006), stoneMat);
    pedestal.position.set(-0.038, 0.003, lz);
    g.add(pedestal);
    const lion = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.005, 0.004), bronzeMat);
    lion.position.set(-0.038, 0.008, lz);
    g.add(lion);
  }
  return g;
}

// ---------- Millennium Park & Grant Park ----------

// Cloud Gate ("The Bean"): curved reflective stainless steel kidney bean!
function makeCloudGate(): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(0.036, 36, 24);
  const pos = geo.attributes['position']!;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Elongate along Z (north-south), narrow along X, arch the underside like the real Bean!
    z *= 1.48;
    x *= 0.88;
    y *= 0.72;
    const arch = Math.exp(-z * z * 750) * 0.014;
    if (y < 0) {
      y = y * 0.45 + arch;
    } else {
      y += arch * 0.35;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xeaf0f8,
    metalness: 0.96,
    roughness: 0.06,
  });
  const bean = new THREE.Mesh(geo, chromeMat);
  bean.position.y = 0.022;
  bean.castShadow = true;
  g.add(bean);
  return g;
}

// Jay Pritzker Pavilion: billowing brushed-steel ribbons + overhead Great Lawn trellis!
function makePritzkerPavilion(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xdce4ee,
    metalness: 0.82,
    roughness: 0.22,
    side: THREE.DoubleSide,
  });

  // Sculptural billowing steel ribbons
  for (let i = 0; i < 4; i++) {
    const r = 0.024 + i * 0.005;
    const ribbon = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r * 0.85, 0.032 + i * 0.006, 12, 1, true, -0.8 + i * 0.25, 1.8),
      steelMat,
    );
    ribbon.position.set(0, 0.022 + i * 0.004, -0.02 + i * 0.006);
    ribbon.rotation.z = (i - 1.5) * 0.18;
    ribbon.castShadow = true;
    g.add(ribbon);
  }

  // Warm illuminated stage opening
  const stageMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0x3a322c,
      emissive: new THREE.Color(0xffcf82),
      emissiveIntensity: 0,
    }),
    1.4,
    0.05,
  );
  const stage = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.018, 0.018), stageMat);
  stage.position.set(0, 0.009, -0.018);
  g.add(stage);

  // Iconic crisscrossing steel trellis pipes over the lawn
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0xc2ccd8, metalness: 0.7, roughness: 0.3 });
  for (let i = 0; i < 3; i++) {
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(0.038, 0.0014, 5, 16, Math.PI),
      pipeMat,
    );
    arch.position.set(0, 0.004, 0.015 + i * 0.026);
    g.add(arch);
  }
  return g;
}

// Buckingham Fountain: iconic tiered pink-marble Grant Park centerpiece with animated water jets!
function makeBuckinghamFountain(): { group: THREE.Group; jets: THREE.Group } {
  const g = new THREE.Group();
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xd9b8b0, roughness: 0.75 });
  const basinWaterMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0x4ca6cc,
      emissive: new THREE.Color(0x5ec8ff),
      emissiveIntensity: 0,
      roughness: 0.15,
      metalness: 0.2,
    }),
    1.1,
    0.05,
  );

  // Outer basin rim & water
  const outerRim = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.005, 8, 24), marbleMat);
  outerRim.rotation.x = Math.PI / 2;
  outerRim.position.y = 0.005;
  g.add(outerRim);

  const basinWater = new THREE.Mesh(new THREE.CircleGeometry(0.046, 24), basinWaterMat);
  basinWater.rotation.x = -Math.PI / 2;
  basinWater.position.y = 0.006;
  g.add(basinWater);

  // Three wedding-cake tiers
  const tiers: Array<[number, number, number]> = [
    [0.026, 0.01, 0.01],
    [0.018, 0.01, 0.02],
    [0.01, 0.01, 0.03],
  ];
  for (const [r, h, y] of tiers) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, h, 16), marbleMat);
    t.position.y = y;
    t.castShadow = true;
    g.add(t);
  }

  // Animated sparkling water jets
  const jets = new THREE.Group();
  const jetMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0xe6f6ff,
      emissive: new THREE.Color(0x88dcff),
      emissiveIntensity: 0,
      transparent: true,
      opacity: 0.78,
      roughness: 0.1,
    }),
    1.3,
    0.1,
  );
  const centerJet = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.042, 8), jetMat);
  centerJet.position.y = 0.052;
  jets.add(centerJet);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const subJet = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.024, 6), jetMat);
    subJet.position.set(Math.cos(a) * 0.024, 0.02, Math.sin(a) * 0.024);
    subJet.rotation.z = -Math.cos(a) * 0.3;
    subJet.rotation.x = Math.sin(a) * 0.3;
    jets.add(subJet);
  }
  g.add(jets);

  return { group: g, jets };
}

// Snow-capped evergreen tree
function makeTree(h: number): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.003, 0.0045, h * 0.28, 6),
    new THREE.MeshStandardMaterial({ color: 0x4b3626, roughness: 1 }),
  );
  trunk.position.y = h * 0.14;
  g.add(trunk);

  const foliage = new THREE.MeshStandardMaterial({ color: 0x264832, roughness: 0.95 });
  const snow = new THREE.MeshStandardMaterial({ color: 0xf0f6ff, roughness: 0.85 });
  for (const [r, hh, y] of [
    [0.017, 0.42, 0.32],
    [0.013, 0.35, 0.53],
    [0.0085, 0.27, 0.72],
  ] as Array<[number, number, number]>) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h * hh, 7), foliage);
    cone.position.y = y * h;
    cone.castShadow = true;
    g.add(cone);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.8, h * hh * 0.42, 7), snow);
    cap.position.y = y * h + h * hh * 0.28;
    g.add(cap);
  }
  return g;
}

// Iconic Chicago red/steel bascule drawbridge across the Chicago River
function makeRiverBridge(x: number, z: number, width: number, hasBridgeHouses = false): THREE.Group {
  const g = new THREE.Group();
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.008, 0.068),
    new THREE.MeshStandardMaterial({ color: 0x454e5c, roughness: 0.8 }),
  );
  deck.position.y = WATER_Y + 0.014;
  g.add(deck);

  // Classic Chicago truss side rails
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x7c342e, roughness: 0.65, metalness: 0.35 });
  for (const ox of [-width / 2, width / 2]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, 0.064), trussMat);
    rail.position.set(ox, WATER_Y + 0.022, 0);
    g.add(rail);
  }

  // Limestone bridgehouses (like DuSable / Michigan Ave Bridge)
  if (hasBridgeHouses) {
    const houseMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.75 });
    for (const ox of [-width / 2 - 0.006, width / 2 + 0.006]) {
      for (const oz of [-0.028, 0.028]) {
        const bh = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.024, 0.01), houseMat);
        bh.position.set(ox, WATER_Y + 0.016, oz);
        g.add(bh);
      }
    }
  }
  g.position.set(x, 0, z);
  return g;
}

export function createChicagoLandmarks(): LandmarksResult {
  const group = new THREE.Group();
  const beacons: THREE.Mesh[] = [];
  const rand = mulberry32(20261203);

  // ---------- 1. Iconic Landmarks in authentic Chicago geography ----------
  const landmarks: Array<{ mesh: THREE.Object3D; x: number; z: number; radius: number }> = [];

  const place = (obj: THREE.Object3D, x: number, z: number, radius: number) => {
    obj.position.set(x, GROUND_Y, z);
    group.add(obj);
    landmarks.push({ mesh: obj, x, z, radius });
  };

  // West Loop / Loop
  place(makeWillisTower(beacons), -0.37, 0.14, 0.09);
  place(makeBoardOfTrade(), -0.28, 0.28, 0.065);
  place(makeAonCenter(), -0.08, -0.09, 0.06);
  place(makeTwoPrudential(), -0.15, -0.06, 0.055);
  place(makeDiamondBuilding(), -0.08, 0.06, 0.05);
  place(makeStRegis(), 0.08, -0.17, 0.055);

  // River North / Magnificent Mile (north of Chicago River)
  place(makeHancockTower(beacons), -0.09, -0.53, 0.075);
  place(makeTrumpTower(beacons), -0.12, -0.29, 0.055);
  place(makeMarinaCity(), -0.26, -0.29, 0.055);
  place(makeWrigleyBuilding(), -0.05, -0.30, 0.045);
  place(makeTribuneTower(), 0.04, -0.31, 0.045);

  // ---------- 2. Loop, River North & Streeterville Infill Blocks ----------
  const palettes: Array<[string, string, number]> = [
    ['#394558', '#687e99', 0.5],
    ['#2b3547', '#556c8a', 0.55],
    ['#687382', '#95a8be', 0.42],
    ['#7f7870', '#484d57', 0.46],
    ['#485b70', '#80a0bc', 0.48],
    ['#544a46', '#726b66', 0.44],
  ];

  // Street X and Z corridors to keep completely clear for cars!
  const roadXs = [-0.02, -0.18, -0.34, -0.50, -0.66];
  const roadZs = [-0.44, -0.32, -0.22, -0.16, 0.02, 0.18, 0.34, 0.50];

  const isNearRoadOrWater = (x: number, z: number, halfW: number, halfD: number): boolean => {
    // Keep east of Michigan Ave clear for Grant/Millennium Park (except Streeterville north of -0.28)
    if (x + halfW > -0.04 && z > -0.26) return true;
    // Keep clear of Lake Michigan & LSD
    if (x + halfW > shoreX(z) - 0.075) return true;
    // Keep clear of the Chicago River Main, South, and North branches
    if (Math.abs(z - -0.22) < 0.042 + halfD && x > -0.46) return true;
    if (Math.abs(x - -0.44) < 0.032 + halfW && z > -0.24) return true;
    if (z < -0.22 && Math.abs(x - (-0.43 + (z + 0.22) * 0.62)) < 0.035 + halfW) return true;

    for (const rx of roadXs) {
      if (Math.abs(x - rx) < 0.022 + halfW) return true;
    }
    for (const rz of roadZs) {
      if (Math.abs(z - rz) < 0.022 + halfD) return true;
    }
    for (const lm of landmarks) {
      if (Math.hypot(x - lm.x, z - lm.z) < lm.radius + Math.max(halfW, halfD)) return true;
    }
    // Keep comfortably inside floor circle
    if (Math.hypot(x, z) > 0.78) return true;
    return false;
  };

  // Candidate block centers across Loop, West Loop, South Loop, River North, and Streeterville
  const candidates: Array<[number, number, number]> = [
    // Loop blocks (between Michigan, State, LaSalle, Franklin)
    [-0.10, -0.09, 0.24],
    [-0.10, 0.10, 0.22],
    [-0.10, 0.26, 0.20],
    [-0.10, 0.42, 0.17],
    [-0.10, 0.58, 0.12],
    [-0.26, -0.09, 0.25],
    [-0.26, 0.10, 0.24],
    [-0.26, 0.42, 0.16],
    [-0.26, 0.58, 0.11],
    [-0.42, -0.09, 0.20],
    [-0.42, 0.42, 0.14],
    // West of South Branch (West Loop / Fulton Market)
    [-0.58, -0.08, 0.16],
    [-0.58, 0.10, 0.18],
    [-0.58, 0.26, 0.15],
    [-0.58, 0.42, 0.12],
    [-0.72, 0.10, 0.11],
    [-0.72, 0.26, 0.10],
    // River North & Streeterville (north of river)
    [-0.10, -0.38, 0.22],
    [-0.26, -0.38, 0.20],
    [-0.42, -0.38, 0.16],
    [-0.26, -0.52, 0.18],
    [-0.42, -0.52, 0.14],
    [0.06, -0.39, 0.22],
    [0.14, -0.39, 0.18],
    [0.06, -0.52, 0.24],
    [0.14, -0.52, 0.16],
    [-0.08, -0.66, 0.15],
    [0.06, -0.64, 0.14],
  ];

  let bSeed = 2000;
  for (const [cx, cz, baseH] of candidates) {
    // Subdivide each block into 1-2 smaller varied buildings
    const subOffsets: Array<[number, number]> = [
      [-0.026, -0.02],
      [0.026, 0.02],
      [0, 0],
    ];
    for (const [ox, oz] of subOffsets) {
      const bx = cx + ox + (rand() - 0.5) * 0.01;
      const bz = cz + oz + (rand() - 0.5) * 0.01;
      const bw = 0.032 + rand() * 0.022;
      const bd = 0.032 + rand() * 0.022;
      if (isNearRoadOrWater(bx, bz, bw / 2, bd / 2)) continue;

      const rawH = baseH * (0.65 + rand() * 0.65);
      const bh = clampHeightToDome(bx, bz, rawH, Math.max(bw, bd));
      const [baseCol, winCol, lit] = palettes[Math.floor(rand() * palettes.length)]!;
      const b = makeBuildingMesh(bw, bh, bd, {
        base: baseCol,
        windowDay: winCol,
        litRatio: lit,
        cols: 3 + Math.floor(rand() * 3),
        rows: Math.max(4, Math.round(bh * 38)),
        seed: bSeed++,
        style: rand() > 0.6 ? 'horizontal' : 'grid',
        metalness: 0.2 + rand() * 0.35,
        roughness: 0.4 + rand() * 0.35,
        nightGlow: 1.45 + rand() * 0.4,
      });
      b.position.set(bx, GROUND_Y + bh / 2, bz);
      group.add(b);
      landmarks.push({ mesh: b, x: bx, z: bz, radius: Math.max(bw, bd) * 0.65 });
    }
  }

  // ---------- 3. Chicago River Drawbridges ----------
  group.add(makeRiverBridge(0.20, -0.215, 0.034, false)); // Lake Shore Dr bridge
  group.add(makeRiverBridge(-0.02, -0.218, 0.038, true)); // DuSable / Michigan Ave bridge
  group.add(makeRiverBridge(-0.18, -0.215, 0.028, false)); // State St bridge
  group.add(makeRiverBridge(-0.34, -0.215, 0.028, false)); // LaSalle St bridge

  // ---------- 4. Navy Pier & Centennial Wheel ----------
  const { pierGroup, ferrisWheel } = makeNavyPier(beacons);
  group.add(pierGroup);

  // ---------- 5. Millennium Park & Grant Park ----------
  const bean = makeCloudGate();
  bean.position.set(0.035, GROUND_Y, -0.025);
  group.add(bean);

  const pritzker = makePritzkerPavilion();
  pritzker.position.set(0.115, GROUND_Y, -0.04);
  group.add(pritzker);

  const { group: fountain, jets: fountainJets } = makeBuckinghamFountain();
  fountain.position.set(0.11, GROUND_Y, 0.34);
  group.add(fountain);

  // Art Institute of Chicago on Michigan Ave (between Millennium Park & Grant Park)
  const artInstitute = makeArtInstitute();
  artInstitute.position.set(0.038, GROUND_Y, 0.14);
  group.add(artInstitute);

  // Subtle dreamy night glow halos on the Centennial Wheel & Buckingham Fountain
  const glowTex = makeSnowflakeTexture();
  const wheelGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffd996,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const wheelGlow = new THREE.Sprite(wheelGlowMat);
  wheelGlow.scale.set(0.24, 0.24, 1);
  wheelGlow.position.set(shoreX(-0.32) - 0.025 + 0.245, WATER_Y + 0.022 + 0.1, -0.32);
  group.add(wheelGlow);

  const fountainGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0x7ad6ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const fountainGlow = new THREE.Sprite(fountainGlowMat);
  fountainGlow.scale.set(0.18, 0.12, 1);
  fountainGlow.position.set(0.11, GROUND_Y + 0.045, 0.34);
  group.add(fountainGlow);

  // Trees framing Grant Park, Millennium Park, and the Lakefront Trail
  const treePositions: Array<[number, number, number]> = [];
  // Formal tree rows lining Grant Park promenades
  for (let i = 0; i < 6; i++) {
    const z = 0.14 + i * 0.085;
    if (Math.abs(z - 0.34) < 0.075) continue;
    treePositions.push([0.04, z, 0.055 + rand() * 0.025]);
    treePositions.push([0.175, z, 0.055 + rand() * 0.025]);
  }
  // Additional organic clusters in Grant Park & Museum Campus (south end)
  for (let i = 0; i < 28; i++) {
    const tx = 0.015 + rand() * 0.175;
    const tz = 0.10 + rand() * 0.56;
    // Keep Buckingham Fountain plaza, Art Institute & main paths clear
    if (Math.hypot(tx - 0.11, tz - 0.34) < 0.082) continue;
    if (Math.hypot(tx - 0.038, tz - 0.14) < 0.068) continue;
    if (Math.abs(tx - 0.11) < 0.022 || Math.abs(tz - 0.34) < 0.022) continue;
    if (Math.hypot(tx, tz) > 0.82) continue;
    treePositions.push([tx, tz, 0.048 + rand() * 0.032]);
  }
  // Millennium Park border trees
  for (const [tx, tz] of [
    [0.02, -0.10],
    [0.06, -0.11],
    [0.16, -0.09],
    [0.17, 0.05],
    [0.02, 0.07],
  ] as Array<[number, number]>) {
    treePositions.push([tx, tz, 0.048 + rand() * 0.02]);
  }

  for (const [tx, tz, th] of treePositions) {
    const tree = makeTree(th);
    tree.position.set(tx, GROUND_Y, tz);
    group.add(tree);
  }

  return {
    group,
    ferrisWheel,
    beacons,
    fountainJets,
    update(time: number, nightFactor: number) {
      // Smoothly turn the Centennial Wheel
      ferrisWheel.rotation.z = time * 0.28;

      // Pulse red aviation warning beacons at dusk/night
      const blink = Math.sin(time * 3.2) > 0.15 ? 1.0 : 0.12;
      const beaconPower = (0.3 + nightFactor * 2.4) * blink;
      for (const b of beacons) {
        (b.material as THREE.MeshStandardMaterial).emissiveIntensity = beaconPower;
      }

      // Gentle animated bounce on Buckingham Fountain water jets
      const jetScale = 0.88 + 0.16 * Math.sin(time * 4.5);
      fountainJets.scale.set(1, jetScale, 1);

      // Soft dreamy night halos
      wheelGlowMat.opacity = nightFactor * 0.34;
      fountainGlowMat.opacity = nightFactor * 0.32;
    },
  };
}
