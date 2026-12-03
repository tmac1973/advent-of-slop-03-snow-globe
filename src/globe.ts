import * as THREE from 'three';
import { DOME_CENTER_Y, DOME_R, FLOOR_R, GROUND_Y, mulberry32 } from './utils';
import { makeBrassPlaqueTexture, makeCityGroundTexture, makeSnowflakeTexture } from './textures';

export interface GlobeSystem {
  globeGroup: THREE.Group;
  baseGroup: THREE.Group;
  shake: () => void;
  update: (
    time: number,
    dt: number,
    cameraDist: number,
    lightDir: THREE.Vector3,
    nightFactor: number,
  ) => void;
}

export function createGlobeSystem(): GlobeSystem {
  const globeGroup = new THREE.Group();
  const baseGroup = new THREE.Group();
  const rand = mulberry32(314159);

  // ---------- 1. Snow-covered Chicago ground disk ----------
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(FLOOR_R, 128),
    new THREE.MeshStandardMaterial({
      map: makeCityGroundTexture(),
      roughness: 0.9,
      metalness: 0.04,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = GROUND_Y;
  ground.receiveShadow = true;
  globeGroup.add(ground);

  // Subtle snowy rim ring where the ground meets the glass
  const snowRim = new THREE.Mesh(
    new THREE.TorusGeometry(FLOOR_R, 0.022, 10, 96),
    new THREE.MeshStandardMaterial({ color: 0xe6effa, roughness: 0.92 }),
  );
  snowRim.rotation.x = Math.PI / 2;
  snowRim.position.y = GROUND_Y + 0.004;
  globeGroup.add(snowRim);

  // ---------- 2. Spherical Glass Dome ----------
  // Compute exact polar angle where sphere (center DOME_CENTER_Y, radius DOME_R) meets y = 0.005
  const phiMax = Math.acos((0.005 - DOME_CENTER_Y) / DOME_R);
  const domeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uTint: { value: new THREE.Color(0xcce4ff) },
      uRim: { value: new THREE.Color(0xf2f8ff) },
      uLightDir: { value: new THREE.Vector3(0.5, 0.7, 0.5).normalize() },
      uOpacityScale: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uTint;
      uniform vec3 uRim;
      uniform vec3 uLightDir;
      uniform float uOpacityScale;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 v = normalize(vViewDir);
        vec3 l = normalize(uLightDir);

        float ndv = max(dot(n, v), 0.0);
        float fresnel = pow(1.0 - ndv, 3.0);

        // Crisp curved glass specular highlights (primary key + soft studio secondary)
        vec3 h1 = normalize(l + v);
        float spec1 = pow(max(dot(n, h1), 0.0), 110.0) * 0.85;
        vec3 h2 = normalize(normalize(vec3(-0.6, 0.8, 0.4)) + v);
        float spec2 = pow(max(dot(n, h2), 0.0), 48.0) * 0.28;

        vec3 col = mix(uTint, uRim, fresnel) + vec3(1.0) * (spec1 + spec2);
        float alpha = (0.025 + fresnel * 0.44 + spec1 * 0.7 + spec2 * 0.35) * uOpacityScale;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
      }
    `,
  });

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(DOME_R, 72, 48, 0, Math.PI * 2, 0, phiMax),
    domeMat,
  );
  dome.position.y = DOME_CENTER_Y;
  dome.renderOrder = 6;
  globeGroup.add(dome);

  // ---------- 3. Turned Walnut Base, Brass Collar & "CHICAGO" Plaque ----------
  const lathePts = [
    new THREE.Vector2(0.0, -0.34),
    new THREE.Vector2(1.14, -0.34),
    new THREE.Vector2(1.16, -0.31),
    new THREE.Vector2(1.12, -0.26),
    new THREE.Vector2(1.05, -0.18),
    new THREE.Vector2(1.02, -0.06),
    new THREE.Vector2(1.03, -0.01),
    new THREE.Vector2(0.99, 0.02),
    new THREE.Vector2(0.0, 0.02),
  ];
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x4f2c19,
    roughness: 0.48,
    metalness: 0.08,
  });
  const woodBase = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 72), woodMat);
  woodBase.receiveShadow = true;
  woodBase.castShadow = true;
  baseGroup.add(woodBase);

  // Brushed brass trim rings
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9b366,
    roughness: 0.3,
    metalness: 0.85,
  });
  const topRing = new THREE.Mesh(new THREE.TorusGeometry(1.015, 0.018, 12, 72), brassMat);
  topRing.rotation.x = Math.PI / 2;
  topRing.position.y = 0.008;
  baseGroup.add(topRing);

  const bottomRing = new THREE.Mesh(new THREE.TorusGeometry(1.145, 0.012, 10, 72), brassMat);
  bottomRing.rotation.x = Math.PI / 2;
  bottomRing.position.y = -0.315;
  baseGroup.add(bottomRing);

  // Curved brass "CHICAGO" nameplate mounted on the front of the walnut base
  const plaqueArc = 0.46;
  const plaqueGeo = new THREE.CylinderGeometry(
    1.055,
    1.088,
    0.115,
    24,
    1,
    true,
    -plaqueArc / 2,
    plaqueArc,
  );
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: makeBrassPlaqueTexture(),
    roughness: 0.32,
    metalness: 0.72,
  });
  const plaque = new THREE.Mesh(plaqueGeo, plaqueMat);
  plaque.position.y = -0.165;
  plaque.rotation.y = 0.45;
  baseGroup.add(plaque);

  // Soft dark-wood tabletop contact shadow & warm halo so the globe feels grounded
  const tableGeo = new THREE.CircleGeometry(2.6, 64);
  tableGeo.rotateX(-Math.PI / 2);
  const tableMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uNightFactor: { value: 0.5 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uNightFactor;
      varying vec2 vUv;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        // Dark contact shadow right under the walnut base (d ~ 0.44), fading softly outward
        float shadow = smoothstep(0.68, 0.40, d) * 0.65;
        float rim = smoothstep(0.95, 0.45, d) * 0.16;
        vec3 col = mix(vec3(0.08, 0.11, 0.18), vec3(0.02, 0.03, 0.06), uNightFactor);
        gl_FragColor = vec4(col, shadow + rim);
      }
    `,
  });
  const tableDisc = new THREE.Mesh(tableGeo, tableMat);
  tableDisc.position.y = -0.342;
  baseGroup.add(tableDisc);

  // ---------- 4. Interior Snow Particle System ----------
  const SNOW_COUNT = 2200;
  const snowPos = new Float32Array(SNOW_COUNT * 3);
  const snowSize = new Float32Array(SNOW_COUNT);
  const snowAlpha = new Float32Array(SNOW_COUNT);
  const sx = new Float32Array(SNOW_COUNT);
  const sy = new Float32Array(SNOW_COUNT);
  const sz = new Float32Array(SNOW_COUNT);
  const svx = new Float32Array(SNOW_COUNT);
  const svy = new Float32Array(SNOW_COUNT);
  const svz = new Float32Array(SNOW_COUNT);
  const swayPhase = new Float32Array(SNOW_COUNT);
  const swayAmp = new Float32Array(SNOW_COUNT);
  const swayFreq = new Float32Array(SNOW_COUNT);

  const SNOW_BOUND_R = DOME_R - 0.045;
  let shakeEnergy = 0;

  function spawnFlake(i: number, randomHeight: boolean): void {
    // Uniform rejection sampling inside the sphere so flakes never clump along the center axis
    for (let attempt = 0; attempt < 24; attempt++) {
      const x = (rand() * 2 - 1) * SNOW_BOUND_R;
      const z = (rand() * 2 - 1) * SNOW_BOUND_R;
      const yMin = randomHeight ? GROUND_Y + 0.04 : DOME_CENTER_Y + 0.25;
      const yMax = DOME_CENTER_Y + SNOW_BOUND_R;
      const y = yMin + rand() * (yMax - yMin);
      const dy = y - DOME_CENTER_Y;
      if (x * x + dy * dy + z * z <= SNOW_BOUND_R * SNOW_BOUND_R) {
        sx[i] = x;
        sy[i] = y;
        sz[i] = z;
        break;
      }
    }
    svx[i] = 0;
    svy[i] = -0.04 - rand() * 0.07;
    svz[i] = 0;
    swayPhase[i] = rand() * Math.PI * 2;
    swayAmp[i] = 0.014 + rand() * 0.026;
    swayFreq[i] = 0.7 + rand() * 1.1;
    snowSize[i] = 0.018 + rand() * 0.032;
    snowAlpha[i] = 0.45 + rand() * 0.45;
  }

  for (let i = 0; i < SNOW_COUNT; i++) {
    spawnFlake(i, true);
    snowPos[i * 3] = sx[i]!;
    snowPos[i * 3 + 1] = sy[i]!;
    snowPos[i * 3 + 2] = sz[i]!;
  }

  const snowTex = makeSnowflakeTexture();
  const snowVertexShader = `
    attribute float aSize;
    attribute float aAlpha;
    varying float vAlpha;
    void main() {
      vAlpha = aAlpha;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = clamp(aSize * (250.0 / max(-mv.z, 0.25)), 1.5, 16.0);
      gl_Position = projectionMatrix * mv;
    }
  `;
  const snowFragmentShader = `
    uniform sampler2D uMap;
    uniform float uBrightness;
    varying float vAlpha;
    void main() {
      vec4 tex = texture2D(uMap, gl_PointCoord);
      if (tex.a < 0.03) discard;
      gl_FragColor = vec4(tex.rgb * uBrightness, tex.a * vAlpha);
    }
  `;

  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSize, 1));
  snowGeo.setAttribute('aAlpha', new THREE.BufferAttribute(snowAlpha, 1));

  const snowMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: snowTex },
      uBrightness: { value: 1.0 },
    },
    vertexShader: snowVertexShader,
    fragmentShader: snowFragmentShader,
    transparent: true,
    depthWrite: false,
  });

  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.renderOrder = 4;
  globeGroup.add(snowPoints);

  function triggerShake(): void {
    shakeEnergy = 1.0;
    for (let i = 0; i < SNOW_COUNT; i++) {
      const a = rand() * Math.PI * 2;
      const spd = 0.35 + rand() * 0.75;
      svx[i] = Math.cos(a) * spd;
      svy[i] = 0.75 + rand() * 1.15;
      svz[i] = Math.sin(a) * spd;
    }
  }

  return {
    globeGroup,
    baseGroup,
    shake: triggerShake,
    update(time, dt, cameraDist, lightDir, nightFactor) {
      // Update glass dome lighting & smoothly fade glass glare when zoomed very close!
      (domeMat.uniforms['uLightDir']!.value as THREE.Vector3).copy(lightDir);
      const zoomFade = Math.max(0.18, Math.min(1.0, (cameraDist - 1.15) / 1.0));
      domeMat.uniforms['uOpacityScale']!.value = zoomFade;

      // Snow brightness & tabletop shadow adapt gently between bright snowy day and cozy winter night
      snowMat.uniforms['uBrightness']!.value = 1.0 - nightFactor * 0.12;
      tableMat.uniforms['uNightFactor']!.value = nightFactor;

      // Globe shake wobble decay
      if (shakeEnergy > 0.001) {
        shakeEnergy *= Math.exp(-dt * 2.2);
        const w = shakeEnergy * 0.055;
        globeGroup.rotation.z = Math.sin(time * 38) * w;
        globeGroup.rotation.x = Math.cos(time * 32) * w * 0.7;
      } else {
        shakeEnergy = 0;
        globeGroup.rotation.z = 0;
        globeGroup.rotation.x = 0;
      }

      // Snow physics inside the sphere
      const drag = Math.exp(-1.15 * dt);
      const swirl = 0.18 + shakeEnergy * 1.4;
      for (let i = 0; i < SNOW_COUNT; i++) {
        let x = sx[i]!;
        let y = sy[i]!;
        let z = sz[i]!;
        let vx = svx[i]!;
        let vy = svy[i]!;
        let vz = svz[i]!;

        // Gravity + fluid drag
        vy -= 0.28 * dt;
        vx *= drag;
        vy = Math.max(vy * drag, -0.16 - shakeEnergy * 0.25);
        vz *= drag;

        // Gentle swirl around vertical axis (scaled by radius so center never forms a tight vortex)
        const rFlat = Math.hypot(x, z);
        if (rFlat > 0.04) {
          const swirlScale = Math.min(1, rFlat / 0.35) * swirl;
          vx += (-z / rFlat) * swirlScale * dt;
          vz += (x / rFlat) * swirlScale * dt;
        }

        x += vx * dt;
        y += vy * dt;
        z += vz * dt;

        // Keep strictly inside the spherical glass dome
        const dy = y - DOME_CENTER_Y;
        const dist3 = Math.hypot(x, dy, z);
        if (dist3 > SNOW_BOUND_R) {
          const s = SNOW_BOUND_R / dist3;
          x *= s;
          y = DOME_CENTER_Y + dy * s;
          z *= s;
          // Bounce inward gently
          const nx = x / SNOW_BOUND_R;
          const ny = (y - DOME_CENTER_Y) / SNOW_BOUND_R;
          const nz = z / SNOW_BOUND_R;
          const dot = vx * nx + vy * ny + vz * nz;
          if (dot > 0) {
            vx -= 1.4 * dot * nx;
            vy -= 1.4 * dot * ny;
            vz -= 1.4 * dot * nz;
          }
        }

        // Respawn gently at top when reaching the snowy ground so there's always soft winter snow
        if (y <= GROUND_Y + 0.025) {
          spawnFlake(i, false);
          x = sx[i]!;
          y = sy[i]!;
          z = sz[i]!;
          vx = svx[i]!;
          vy = svy[i]!;
          vz = svz[i]!;
        }

        sx[i] = x;
        sy[i] = y;
        sz[i] = z;
        svx[i] = vx;
        svy[i] = vy;
        svz[i] = vz;

        const sw = swayAmp[i]!;
        const ph = swayPhase[i]!;
        const fq = swayFreq[i]!;
        snowPos[i * 3] = x + Math.sin(time * fq + ph) * sw;
        snowPos[i * 3 + 1] = y;
        snowPos[i * 3 + 2] = z + Math.cos(time * fq + ph) * sw * 0.7;
      }
      snowGeo.attributes['position']!.needsUpdate = true;
    },
  };
}
