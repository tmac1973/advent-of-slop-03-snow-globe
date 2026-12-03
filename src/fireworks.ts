import * as THREE from 'three';
import { DOME_CENTER_Y, DOME_R, WATER_Y, mulberry32 } from './utils';
import { makeSnowflakeTexture } from './textures';

export interface FireworksSystem {
  group: THREE.Group;
  launchBurst: () => void;
  update: (time: number, dt: number, hour: number, nightFactor: number) => void;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
  size: number;
}

interface Rocket {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  targetY: number;
  color: THREE.Color;
}

const PALETTE = [
  0xffd86b, // warm gold
  0xff5c7a, // ruby pink
  0x66d9ff, // ice cyan
  0xff944d, // amber orange
  0x9eff8a, // emerald mint
  0xd699ff, // lavender
];

export function createFireworksSystem(onBurstSound?: () => void): FireworksSystem {
  const group = new THREE.Group();
  const rand = mulberry32(20260704);

  const MAX_PARTICLES = 900;
  const particles: Particle[] = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    particles.push({
      active: false,
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      r: 1,
      g: 1,
      b: 1,
      size: 0.03,
    });
  }

  const posArr = new Float32Array(MAX_PARTICLES * 3);
  const colArr = new Float32Array(MAX_PARTICLES * 3);
  const sizeArr = new Float32Array(MAX_PARTICLES);
  const alphaArr = new Float32Array(MAX_PARTICLES);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colArr, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphaArr, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: makeSnowflakeTexture() },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = aColor;
        vAlpha = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * (280.0 / max(-mv.z, 0.25)), 1.0, 22.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 tex = texture2D(uMap, gl_PointCoord);
        if (tex.a < 0.02 || vAlpha <= 0.01) discard;
        gl_FragColor = vec4(vColor * 1.4, tex.a * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.renderOrder = 5;
  group.add(points);

  // Brief flash light that illuminates the lake & skyline when a firework bursts!
  const flashLight = new THREE.PointLight(0xffd888, 0, 1.8, 2.0);
  flashLight.position.set(0.45, 0.55, -0.22);
  group.add(flashLight);

  const rockets: Rocket[] = [];
  let cursor = 0;

  function allocParticle(): Particle {
    const p = particles[cursor]!;
    cursor = (cursor + 1) % MAX_PARTICLES;
    return p;
  }

  function spawnRocket(): void {
    // Launch near Navy Pier & Monroe Harbor, safely inside the glass dome
    const x = 0.34 + rand() * 0.28;
    const z = -0.36 + rand() * 0.38;
    const targetY = 0.44 + rand() * 0.24;
    const color = new THREE.Color(PALETTE[Math.floor(rand() * PALETTE.length)]!);
    rockets.push({
      x,
      y: WATER_Y + 0.04,
      z,
      vx: (rand() - 0.5) * 0.04,
      vy: 0.62 + rand() * 0.16,
      vz: (rand() - 0.5) * 0.04,
      targetY,
      color,
    });
  }

  function explode(rx: number, ry: number, rz: number, baseColor: THREE.Color): void {
    const count = 68 + Math.floor(rand() * 28);
    const secondaryColor = new THREE.Color(PALETTE[Math.floor(rand() * PALETTE.length)]!);
    const twoTone = rand() > 0.45;

    for (let i = 0; i < count; i++) {
      const p = allocParticle();
      // Fibonacci-ish random sphere burst
      const u = rand() * 2 - 1;
      const phi = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const speed = (0.28 + rand() * 0.24) * (i % 5 === 0 ? 0.55 : 1.0);

      p.active = true;
      p.x = rx;
      p.y = ry;
      p.z = rz;
      p.vx = s * Math.cos(phi) * speed;
      p.vy = u * speed + 0.06;
      p.vz = s * Math.sin(phi) * speed;
      p.life = 0;
      p.maxLife = 1.15 + rand() * 0.7;

      const c = twoTone && i % 3 === 0 ? secondaryColor : baseColor;
      p.r = Math.min(1, c.r + (rand() - 0.3) * 0.18);
      p.g = Math.min(1, c.g + (rand() - 0.3) * 0.18);
      p.b = Math.min(1, c.b + (rand() - 0.3) * 0.18);
      p.size = 0.036 + rand() * 0.028;
    }

    flashLight.position.set(rx, ry, rz);
    flashLight.color.copy(baseColor);
    flashLight.intensity = 2.6;
    onBurstSound?.();
  }

  let autoTimer = 0;
  let burstQueue = 0;
  let queueTimer = 0;

  return {
    group,
    launchBurst() {
      // Queue a mini 4-rocket celebratory salvo!
      burstQueue = Math.min(burstQueue + 4, 8);
      queueTimer = 0;
    },
    update(_time: number, dt: number, hour: number, nightFactor: number) {
      // Automatic Navy Pier fireworks show during prime night (21:15 to 23:45)
      if (nightFactor > 0.72 && hour >= 21.25 && hour <= 23.75) {
        autoTimer -= dt;
        if (autoTimer <= 0) {
          spawnRocket();
          autoTimer = 1.6 + rand() * 2.1;
        }
      }

      // Process manual salvo queue
      if (burstQueue > 0) {
        queueTimer -= dt;
        if (queueTimer <= 0) {
          spawnRocket();
          burstQueue--;
          queueTimer = 0.28 + rand() * 0.22;
        }
      }

      // Update rising rockets + leave faint golden trail sparks
      for (let i = rockets.length - 1; i >= 0; i--) {
        const rk = rockets[i]!;
        rk.x += rk.vx * dt;
        rk.y += rk.vy * dt;
        rk.z += rk.vz * dt;
        rk.vy -= 0.28 * dt;

        // Trail spark
        const tp = allocParticle();
        tp.active = true;
        tp.x = rk.x;
        tp.y = rk.y;
        tp.z = rk.z;
        tp.vx = (rand() - 0.5) * 0.015;
        tp.vy = -0.02;
        tp.vz = (rand() - 0.5) * 0.015;
        tp.life = 0;
        tp.maxLife = 0.22;
        tp.r = 1.0;
        tp.g = 0.88;
        tp.b = 0.65;
        tp.size = 0.016;

        if (rk.y >= rk.targetY || rk.vy <= 0.06) {
          explode(rk.x, rk.y, rk.z, rk.color);
          rockets.splice(i, 1);
        }
      }

      // Decay flash light
      flashLight.intensity *= Math.exp(-dt * 5.5);

      // Update burst particles (kept strictly inside the glass dome)
      const maxR = DOME_R - 0.05;
      const drag = Math.exp(-1.7 * dt);
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = particles[i]!;
        if (!p.active) {
          alphaArr[i] = 0;
          continue;
        }
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          alphaArr[i] = 0;
          continue;
        }

        p.vy -= 0.22 * dt;
        p.vx *= drag;
        p.vy *= drag;
        p.vz *= drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;

        // Clamp inside dome
        const dy = p.y - DOME_CENTER_Y;
        const d3 = Math.hypot(p.x, dy, p.z);
        if (d3 > maxR) {
          const s = maxR / d3;
          p.x *= s;
          p.y = DOME_CENTER_Y + dy * s;
          p.z *= s;
        }

        const prog = p.life / p.maxLife;
        const fade = (1 - prog) * (1 - prog);
        const twinkle = prog > 0.5 ? 0.65 + 0.35 * Math.sin(p.life * 38 + i) : 1.0;

        posArr[i * 3] = p.x;
        posArr[i * 3 + 1] = p.y;
        posArr[i * 3 + 2] = p.z;
        colArr[i * 3] = p.r;
        colArr[i * 3 + 1] = p.g;
        colArr[i * 3 + 2] = p.b;
        sizeArr[i] = p.size * (1 - prog * 0.4);
        alphaArr[i] = fade * twinkle;
      }

      geo.attributes['position']!.needsUpdate = true;
      geo.attributes['aColor']!.needsUpdate = true;
      geo.attributes['aSize']!.needsUpdate = true;
      geo.attributes['aAlpha']!.needsUpdate = true;
    },
  };
}
