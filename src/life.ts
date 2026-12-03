import * as THREE from 'three';
import { GROUND_Y, WATER_Y, mulberry32, registerNightLit, shoreX } from './utils';

export interface CityLifeSystem {
  group: THREE.Group;
  update: (time: number, dt: number, nightFactor: number) => void;
}

interface CarAgent {
  mesh: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  t: number;
  speed: number;
  closed: boolean;
}

interface BoatAgent {
  mesh: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  t: number;
  speed: number;
  bobPhase: number;
}

function makeCarMesh(color: number, isBus: boolean): THREE.Group {
  const g = new THREE.Group();
  const len = isBus ? 0.026 : 0.015;
  const wid = isBus ? 0.0085 : 0.0075;
  const hgt = isBus ? 0.0095 : 0.0055;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(wid, hgt, len),
    new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.3 }),
  );
  body.position.y = hgt / 2 + 0.0015;
  body.castShadow = true;
  g.add(body);

  if (!isBus) {
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(wid * 0.84, 0.0038, len * 0.52),
      new THREE.MeshStandardMaterial({ color: 0x222c3a, roughness: 0.25, metalness: 0.5 }),
    );
    cabin.position.set(0, hgt + 0.003, -len * 0.05);
    g.add(cabin);
  }

  // Warm-white headlights (+Z is forward)
  const headMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e0,
      emissive: new THREE.Color(0xfff0c2),
      emissiveIntensity: 0,
      roughness: 0.2,
    }),
    3.0,
    0.1,
  );
  // Subtle headlight beam cone on the street at night
  const beamMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0xffeeb8,
      emissive: new THREE.Color(0xffeaa8),
      emissiveIntensity: 0,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      roughness: 1,
    }),
    1.8,
    0.0,
  );

  for (const ox of [-wid * 0.3, wid * 0.3]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.0018, 0.0016, 0.001), headMat);
    hl.position.set(ox, 0.0038, len / 2 + 0.0004);
    g.add(hl);
  }
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.028, 8, 1, true), beamMat);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 0.0028, len / 2 + 0.014);
  g.add(beam);

  // Red taillights (-Z is rear)
  const tailMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0xcc2222,
      emissive: new THREE.Color(0xff2a2a),
      emissiveIntensity: 0,
      roughness: 0.3,
    }),
    2.6,
    0.08,
  );
  for (const ox of [-wid * 0.3, wid * 0.3]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.0018, 0.0016, 0.001), tailMat);
    tl.position.set(ox, 0.0038, -len / 2 - 0.0004);
    g.add(tl);
  }

  return g;
}

function makeSailboat(hullColor: number): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.008, 0.036),
    new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.5 }),
  );
  hull.position.y = 0.003;
  hull.castShadow = true;
  g.add(hull);

  // Pointed bow
  const bow = new THREE.Mesh(
    new THREE.ConeGeometry(0.0098, 0.016, 4),
    new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.5 }),
  );
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(0.72, 1, 0.55);
  bow.position.set(0, 0.003, 0.025);
  g.add(bow);

  // Mast
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0009, 0.0012, 0.048, 6),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.4 }),
  );
  mast.position.set(0, 0.028, 0.002);
  g.add(mast);

  // Mainsail (flat triangular prism)
  const sailShape = new THREE.Shape();
  sailShape.moveTo(0, 0);
  sailShape.lineTo(0, 0.04);
  sailShape.lineTo(-0.022, 0.002);
  sailShape.closePath();
  const sailGeo = new THREE.ShapeGeometry(sailShape);
  sailGeo.rotateY(Math.PI / 2);
  const sail = new THREE.Mesh(
    sailGeo,
    new THREE.MeshStandardMaterial({ color: 0xf8fbff, roughness: 0.8, side: THREE.DoubleSide }),
  );
  sail.position.set(0, 0.01, 0.001);
  sail.castShadow = true;
  g.add(sail);

  // Masthead warm navigation light at night
  const navLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.0022, 6, 6),
    registerNightLit(
      new THREE.MeshStandardMaterial({
        color: 0xffe4a0,
        emissive: new THREE.Color(0xffd880),
        emissiveIntensity: 0,
      }),
      2.5,
      0.05,
    ),
  );
  navLight.position.set(0, 0.053, 0.002);
  g.add(navLight);

  return g;
}

function makeTourBoat(): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.009, 0.052),
    new THREE.MeshStandardMaterial({ color: 0x1e3858, roughness: 0.45 }),
  );
  hull.position.y = 0.003;
  hull.castShadow = true;
  g.add(hull);

  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.008, 0.038),
    new THREE.MeshStandardMaterial({ color: 0xf0f4f8, roughness: 0.5 }),
  );
  deck.position.set(0, 0.011, -0.002);
  g.add(deck);

  // Glowing warm cabin windows at night!
  const winMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0x2a3b4e,
      emissive: new THREE.Color(0xffdf99),
      emissiveIntensity: 0,
    }),
    2.2,
    0.05,
  );
  const cabinWin = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.004, 0.028), winMat);
  cabinWin.position.set(0, 0.012, -0.002);
  g.add(cabinWin);

  // Red port / green starboard bow navigation lights
  const portLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.0018, 6, 6),
    registerNightLit(
      new THREE.MeshStandardMaterial({ color: 0xff3030, emissive: new THREE.Color(0xff2020), emissiveIntensity: 0 }),
      2.5,
    ),
  );
  portLight.position.set(0.009, 0.01, 0.022);
  g.add(portLight);

  const stbdLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.0018, 6, 6),
    registerNightLit(
      new THREE.MeshStandardMaterial({ color: 0x30ff60, emissive: new THREE.Color(0x20ff50), emissiveIntensity: 0 }),
      2.5,
    ),
  );
  stbdLight.position.set(-0.009, 0.01, 0.022);
  g.add(stbdLight);

  return g;
}

export function createCityLife(): CityLifeSystem {
  const group = new THREE.Group();
  const rand = mulberry32(887766);

  // ---------- 1. Animated Cars & CTA Buses on Chicago Streets ----------
  const cars: CarAgent[] = [];
  const carColors = [0xd94840, 0x3b6ea5, 0xf2c230, 0xe8edf2, 0x2c3644, 0x4e8c6a, 0xc86432];

  // Build DuSable Lake Shore Drive northbound & southbound curves
  const lsdNorthPts: THREE.Vector3[] = [];
  const lsdSouthPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 18; i++) {
    const z = 0.72 - (i / 18) * 1.44;
    const x = shoreX(z) - 0.038;
    lsdNorthPts.push(new THREE.Vector3(x + 0.007, GROUND_Y, z));
    lsdSouthPts.unshift(new THREE.Vector3(x - 0.007, GROUND_Y, z));
  }
  const lsdNorth = new THREE.CatmullRomCurve3(lsdNorthPts);
  const lsdSouth = new THREE.CatmullRomCurve3(lsdSouthPts);

  // Michigan Ave northbound & southbound
  const michNorth = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.013, GROUND_Y, 0.70),
    new THREE.Vector3(-0.013, GROUND_Y, 0.0),
    new THREE.Vector3(-0.013, GROUND_Y, -0.74),
  ]);
  const michSouth = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.027, GROUND_Y, -0.74),
    new THREE.Vector3(-0.027, GROUND_Y, 0.0),
    new THREE.Vector3(-0.027, GROUND_Y, 0.70),
  ]);

  // State St & Wacker Drive & East-West Loop streets
  const stateNorth = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.175, GROUND_Y, 0.64),
    new THREE.Vector3(-0.175, GROUND_Y, -0.68),
  ]);
  const wackerEast = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.58, GROUND_Y, -0.155),
    new THREE.Vector3(0.20, GROUND_Y, -0.155),
  ]);
  const wackerWest = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.20, GROUND_Y, -0.165),
    new THREE.Vector3(-0.58, GROUND_Y, -0.165),
  ]);
  const illinoisEast = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.60, GROUND_Y, -0.315),
    new THREE.Vector3(0.24, GROUND_Y, -0.315),
  ]);
  const monroeEast = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.68, GROUND_Y, 0.185),
    new THREE.Vector3(-0.03, GROUND_Y, 0.185),
  ]);
  const balboWest = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.19, GROUND_Y, 0.495),
    new THREE.Vector3(-0.58, GROUND_Y, 0.495),
  ]);

  const roadConfigs: Array<{ curve: THREE.CatmullRomCurve3; count: number; speed: number }> = [
    { curve: lsdNorth, count: 6, speed: 0.085 },
    { curve: lsdSouth, count: 6, speed: 0.08 },
    { curve: michNorth, count: 5, speed: 0.06 },
    { curve: michSouth, count: 5, speed: 0.062 },
    { curve: stateNorth, count: 4, speed: 0.055 },
    { curve: wackerEast, count: 3, speed: 0.07 },
    { curve: wackerWest, count: 3, speed: 0.072 },
    { curve: illinoisEast, count: 3, speed: 0.065 },
    { curve: monroeEast, count: 3, speed: 0.065 },
    { curve: balboWest, count: 3, speed: 0.065 },
  ];

  for (const rc of roadConfigs) {
    for (let i = 0; i < rc.count; i++) {
      const isBus = i === 0 && rc.count >= 5;
      const color = isBus ? 0xe6ebf2 : carColors[Math.floor(rand() * carColors.length)]!;
      const mesh = makeCarMesh(color, isBus);
      group.add(mesh);
      cars.push({
        mesh,
        curve: rc.curve,
        t: (i / rc.count + rand() * 0.08) % 1,
        speed: rc.speed * (0.9 + rand() * 0.2),
        closed: false,
      });
    }
  }

  // ---------- 2. Elevated CTA "L" Loop Train ----------
  const L_Y = GROUND_Y + 0.038;
  // Classic rectangular Loop elevated track around State, Wacker, LaSalle, Jackson!
  const loopPts = [
    new THREE.Vector3(-0.18, L_Y, -0.155),
    new THREE.Vector3(-0.34, L_Y, -0.155),
    new THREE.Vector3(-0.34, L_Y, 0.34),
    new THREE.Vector3(-0.18, L_Y, 0.34),
  ];
  const lCurve = new THREE.CatmullRomCurve3(loopPts, true, 'catmullrom', 0.12);

  // Steel elevated viaduct & support columns
  const trackMat = new THREE.MeshStandardMaterial({ color: 0x3f4752, roughness: 0.75, metalness: 0.45 });
  const tubeGeo = new THREE.TubeGeometry(lCurve, 64, 0.0055, 6, true);
  tubeGeo.scale(1, 0.45, 1);
  // Keep vertical position aligned after scale
  const trackMesh = new THREE.Mesh(tubeGeo, trackMat);
  trackMesh.position.y = L_Y * (1 - 0.45);
  group.add(trackMesh);

  for (let i = 0; i < 16; i++) {
    const pt = lCurve.getPointAt(i / 16);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.038, 0.005), trackMat);
    pillar.position.set(pt.x, GROUND_Y + 0.019, pt.z);
    group.add(pillar);
  }

  // 3-car silver metallic CTA "L" train with lit warm windows
  const trainCars: THREE.Group[] = [];
  const trainBodyMat = new THREE.MeshStandardMaterial({ color: 0xd0d8e2, metalness: 0.7, roughness: 0.3 });
  const trainStripeMat = new THREE.MeshStandardMaterial({ color: 0xc8322e, roughness: 0.5 });
  const trainWinMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0x263445,
      emissive: new THREE.Color(0xffe5a8),
      emissiveIntensity: 0,
    }),
    2.2,
    0.1,
  );

  for (let i = 0; i < 3; i++) {
    const car = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.011, 0.032), trainBodyMat);
    hull.position.y = 0.008;
    hull.castShadow = true;
    car.add(hull);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.0114, 0.0022, 0.0322), trainStripeMat);
    stripe.position.y = 0.0055;
    car.add(stripe);

    const wins = new THREE.Mesh(new THREE.BoxGeometry(0.0115, 0.004, 0.027), trainWinMat);
    wins.position.y = 0.0095;
    car.add(wins);

    if (i === 0) {
      const hl = new THREE.Mesh(
        new THREE.BoxGeometry(0.006, 0.0025, 0.001),
        registerNightLit(
          new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: new THREE.Color(0xfff0b8), emissiveIntensity: 0 }),
          3.0,
          0.1,
        ),
      );
      hl.position.set(0, 0.008, 0.0165);
      car.add(hl);
    }
    group.add(car);
    trainCars.push(car);
  }

  // ---------- 3. Boats Cruising Lake Michigan ----------
  const boats: BoatAgent[] = [];

  // South harbor sailboat loop (Monroe Harbor, east of Grant Park)
  const boatCurve1 = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.42, WATER_Y, 0.02),
      new THREE.Vector3(0.68, WATER_Y, 0.14),
      new THREE.Vector3(0.62, WATER_Y, 0.44),
      new THREE.Vector3(0.39, WATER_Y, 0.36),
    ],
    true,
  );
  // Outer lake cruiser loop (around south of Navy Pier)
  const boatCurve2 = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.38, WATER_Y, -0.14),
      new THREE.Vector3(0.76, WATER_Y, -0.12),
      new THREE.Vector3(0.76, WATER_Y, 0.28),
      new THREE.Vector3(0.44, WATER_Y, 0.16),
    ],
    true,
  );
  // North lake sailboat loop (north of Navy Pier)
  const boatCurve3 = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.42, WATER_Y, -0.48),
      new THREE.Vector3(0.64, WATER_Y, -0.52),
      new THREE.Vector3(0.56, WATER_Y, -0.68),
      new THREE.Vector3(0.36, WATER_Y, -0.60),
    ],
    true,
  );

  const boatSpecs: Array<{ mesh: THREE.Group; curve: THREE.CatmullRomCurve3; t: number; speed: number }> = [
    { mesh: makeSailboat(0xffffff), curve: boatCurve1, t: 0.0, speed: 0.022 },
    { mesh: makeSailboat(0x284e78), curve: boatCurve1, t: 0.52, speed: 0.019 },
    { mesh: makeTourBoat(), curve: boatCurve2, t: 0.2, speed: 0.026 },
    { mesh: makeSailboat(0xb83834), curve: boatCurve3, t: 0.1, speed: 0.02 },
    { mesh: makeSailboat(0xf4f8fc), curve: boatCurve3, t: 0.6, speed: 0.017 },
  ];

  for (let i = 0; i < boatSpecs.length; i++) {
    const sp = boatSpecs[i]!;
    group.add(sp.mesh);
    boats.push({
      mesh: sp.mesh,
      curve: sp.curve,
      t: sp.t,
      speed: sp.speed,
      bobPhase: i * 1.7,
    });
  }

  // ---------- 4. Streetlamps along Michigan Ave, Grant Park & Lake Shore Drive ----------
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x262e3a, roughness: 0.6, metalness: 0.5 });
  const bulbMat = registerNightLit(
    new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: new THREE.Color(0xffcf78),
      emissiveIntensity: 0,
      roughness: 0.2,
    }),
    3.2,
    0.05,
  );

  const lampPositions: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const z = -0.62 + i * 0.14;
    lampPositions.push([-0.002, z]); // Michigan Ave east curb
    if (Math.abs(z - -0.22) > 0.06) {
      lampPositions.push([shoreX(z) - 0.056, z]); // Lake Shore Drive
    }
  }
  // Grant Park promenade lamps around Buckingham Fountain
  for (const [lx, lz] of [
    [0.05, 0.34],
    [0.17, 0.34],
    [0.11, 0.24],
    [0.11, 0.44],
    [0.05, -0.02],
  ] as Array<[number, number]>) {
    lampPositions.push([lx, lz]);
  }

  const poleGeo = new THREE.CylinderGeometry(0.0012, 0.0016, 0.028, 5);
  const bulbGeo = new THREE.SphereGeometry(0.0032, 6, 6);
  for (const [lx, lz] of lampPositions) {
    if (Math.hypot(lx, lz) > 0.88) continue;
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(lx, GROUND_Y + 0.014, lz);
    group.add(pole);

    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(lx, GROUND_Y + 0.029, lz);
    group.add(bulb);
  }

  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  let lTrainT = 0;

  return {
    group,
    update(time: number, dt: number, _nightFactor: number) {
      // Update cars
      for (const car of cars) {
        car.t = (car.t + car.speed * dt) % 1;
        car.curve.getPointAt(car.t, tmpPos);
        car.curve.getTangentAt(car.t, tmpTan);
        car.mesh.position.copy(tmpPos);
        car.mesh.rotation.y = Math.atan2(tmpTan.x, tmpTan.z);
      }

      // Update CTA "L" train
      lTrainT = (lTrainT + dt * 0.065) % 1;
      for (let i = 0; i < trainCars.length; i++) {
        const ct = (lTrainT - i * 0.028 + 1) % 1;
        lCurve.getPointAt(ct, tmpPos);
        lCurve.getTangentAt(ct, tmpTan);
        const car = trainCars[i]!;
        car.position.set(tmpPos.x, L_Y + 0.002, tmpPos.z);
        car.rotation.y = Math.atan2(tmpTan.x, tmpTan.z);
      }

      // Update boats on Lake Michigan
      for (const b of boats) {
        b.t = (b.t + b.speed * dt) % 1;
        b.curve.getPointAt(b.t, tmpPos);
        b.curve.getTangentAt(b.t, tmpTan);
        const bob = Math.sin(time * 2.2 + b.bobPhase) * 0.0025;
        b.mesh.position.set(tmpPos.x, WATER_Y + bob, tmpPos.z);
        b.mesh.rotation.y = Math.atan2(tmpTan.x, tmpTan.z);
        b.mesh.rotation.z = Math.sin(time * 1.9 + b.bobPhase) * 0.06;
        b.mesh.rotation.x = Math.cos(time * 1.6 + b.bobPhase) * 0.03;
      }
    },
  };
}
