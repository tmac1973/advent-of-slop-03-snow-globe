import * as THREE from 'three';
import { nightLitMaterials, smoothstep } from './utils';

export interface DayNightState {
  hour: number; // 0..24
  nightFactor: number; // 0 = bright day, 1 = deep night
  lightDir: THREE.Vector3;
  waterDeep: THREE.Color;
  waterShallow: THREE.Color;
  waterSpec: THREE.Color;
}

export interface DayNightSystem {
  state: DayNightState;
  update: (hour: number, time: number) => DayNightState;
}

export function createDayNightSystem(scene: THREE.Scene, renderer: THREE.WebGLRenderer): DayNightSystem {
  // ---------- Procedural Environment Map for Chrome (The Bean) & Glass Skyscrapers ----------
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envGeo = new THREE.SphereGeometry(10, 24, 16);
  const envMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 sky = mix(vec3(0.55, 0.72, 0.92), vec3(0.18, 0.36, 0.62), smoothstep(0.0, 0.85, y));
        vec3 ground = vec3(0.18, 0.22, 0.30);
        vec3 col = y >= 0.0 ? sky : mix(vec3(0.75, 0.68, 0.58), ground, smoothstep(0.0, -0.45, y));
        // Soft studio key highlight so chrome surfaces have crisp specular bands
        float hi = pow(max(dot(vDir, normalize(vec3(0.5, 0.65, 0.55))), 0.0), 18.0);
        col += vec3(1.0, 0.95, 0.88) * hi * 1.4;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(envGeo, envMat));
  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.85;
  pmrem.dispose();
  envGeo.dispose();
  envMat.dispose();

  // ---------- Dynamic Sky Dome Shader ----------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x060b18) },
      uMid: { value: new THREE.Color(0x10203c) },
      uHorizon: { value: new THREE.Color(0x213959) },
      uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() },
      uSunColor: { value: new THREE.Color(0xffdfa8) },
      uSunGlow: { value: 0.4 },
      uStarAlpha: { value: 1.0 },
      uTime: { value: 0 },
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
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunGlow;
      uniform float uStarAlpha;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.35, 0.64, h));
        col = mix(col, uTop, smoothstep(0.60, 0.96, h));

        // Sun / moon glow & disc
        float sDot = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sDot, 8.0) * 0.28 * uSunGlow;
        col += uSunColor * smoothstep(0.9965, 0.9992, sDot) * 1.15 * uSunGlow;

        // Crisp twinkling stars at night
        if (uStarAlpha > 0.01) {
          vec2 sp = vec2(atan(d.z, d.x) * 10.0, asin(clamp(d.y, -1.0, 1.0)) * 15.0);
          vec2 cell = floor(sp);
          vec2 f = fract(sp);
          float pick = hash(cell);
          vec2 starPos = vec2(hash(cell + 1.37), hash(cell + 2.71));
          float dist = distance(f, starPos);
          float star = smoothstep(0.085, 0.0, dist) * step(0.968, pick);
          float twinkle = 0.6 + 0.4 * sin(uTime * (1.5 + hash(cell + 4.1) * 2.5) + hash(cell) * 12.0);
          col += vec3(0.86, 0.92, 1.0) * star * twinkle * uStarAlpha * smoothstep(0.42, 0.78, h);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(65, 36, 24), skyMat);
  scene.add(sky);

  // ---------- Scene Lights ----------
  const hemiLight = new THREE.HemisphereLight(0xaac8f0, 0x3b4860, 0.75);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.6);
  keyLight.position.set(2.8, 4.2, 2.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -1.35;
  keyLight.shadow.camera.right = 1.35;
  keyLight.shadow.camera.top = 1.35;
  keyLight.shadow.camera.bottom = -1.35;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 12;
  keyLight.shadow.bias = -0.0012;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x7ca6dc, 0.45);
  rimLight.position.set(-3.0, 2.2, -2.5);
  scene.add(rimLight);

  // Warm city-glow light sitting over the Loop that comes alive at night
  const cityGlow = new THREE.PointLight(0xffcf88, 0.0, 2.2, 1.8);
  cityGlow.position.set(-0.14, 0.36, -0.08);
  scene.add(cityGlow);

  // Pre-allocated color palettes for smooth interpolation
  const dayTop = new THREE.Color(0x2d66a8);
  const dayMid = new THREE.Color(0x6da4d8);
  const dayHor = new THREE.Color(0xc5def2);

  const sunsetTop = new THREE.Color(0x23335e);
  const sunsetMid = new THREE.Color(0xa6535c);
  const sunsetHor = new THREE.Color(0xf29f66);

  const nightTop = new THREE.Color(0x040914);
  const nightMid = new THREE.Color(0x0b162c);
  const nightHor = new THREE.Color(0x162a48);

  const waterDeepDay = new THREE.Color(0x124e78);
  const waterShallowDay = new THREE.Color(0x4698c4);
  const waterDeepSunset = new THREE.Color(0x1e3554);
  const waterShallowSunset = new THREE.Color(0x9a645a);
  const waterDeepNight = new THREE.Color(0x091c33);
  const waterShallowNight = new THREE.Color(0x1b4266);

  const sunDayCol = new THREE.Color(0xfff5e4);
  const sunSunsetCol = new THREE.Color(0xff9c5c);
  const moonCol = new THREE.Color(0x9ec0eb);

  const state: DayNightState = {
    hour: 19.2,
    nightFactor: 0.7,
    lightDir: new THREE.Vector3(0.5, 0.7, 0.5).normalize(),
    waterDeep: new THREE.Color(),
    waterShallow: new THREE.Color(),
    waterSpec: new THREE.Color(),
  };

  const cTop = new THREE.Color();
  const cMid = new THREE.Color();
  const cHor = new THREE.Color();
  const cSun = new THREE.Color();

  return {
    state,
    update(hour: number, time: number): DayNightState {
      const h = ((hour % 24) + 24) % 24;
      state.hour = h;

      // Sun elevation: noon (12) = peak, 6 & 18 = horizon, midnight (0/24) = nadir
      const sunAngle = ((h - 6) / 24) * Math.PI * 2;
      const sunElev = Math.sin(sunAngle); // -1..1

      // Smooth blend factors
      const dayFactor = smoothstep(-0.08, 0.35, sunElev);
      const nightFactor = 1.0 - smoothstep(-0.22, 0.14, sunElev);
      // Golden hour peaks around sunrise (6) and sunset (18)
      const sunsetFactor = Math.max(0, 1.0 - Math.abs(sunElev - 0.04) * 3.8);

      state.nightFactor = nightFactor;

      // Sky gradient colors
      cTop.copy(nightTop).lerp(dayTop, dayFactor).lerp(sunsetTop, sunsetFactor * 0.65);
      cMid.copy(nightMid).lerp(dayMid, dayFactor).lerp(sunsetMid, sunsetFactor * 0.85);
      cHor.copy(nightHor).lerp(dayHor, dayFactor).lerp(sunsetHor, sunsetFactor * 0.9);

      (skyMat.uniforms['uTop']!.value as THREE.Color).copy(cTop);
      (skyMat.uniforms['uMid']!.value as THREE.Color).copy(cMid);
      (skyMat.uniforms['uHorizon']!.value as THREE.Color).copy(cHor);
      skyMat.uniforms['uStarAlpha']!.value = smoothstep(0.25, 0.9, nightFactor);
      skyMat.uniforms['uTime']!.value = time;

      // Light direction arcs across the sky (east -> south -> west)
      const isNight = sunElev < -0.05;
      const arcAngle = isNight ? sunAngle + Math.PI : sunAngle;
      const lx = Math.cos(arcAngle) * 3.2;
      const ly = Math.max(1.1, Math.sin(arcAngle) * 4.2 + 0.8);
      const lz = 2.4;
      keyLight.position.set(lx, ly, lz);
      state.lightDir.set(lx, ly, lz).normalize();

      // Sun/moon disc in sky
      (skyMat.uniforms['uSunDir']!.value as THREE.Vector3).set(
        Math.cos(arcAngle),
        Math.max(0.06, Math.sin(arcAngle) * 0.72),
        -0.55,
      ).normalize();

      cSun.copy(moonCol).lerp(sunDayCol, dayFactor).lerp(sunSunsetCol, sunsetFactor * 0.85);
      (skyMat.uniforms['uSunColor']!.value as THREE.Color).copy(cSun);
      skyMat.uniforms['uSunGlow']!.value = isNight ? 0.55 : 0.95;

      // Light intensities & tints
      keyLight.color.copy(cSun);
      keyLight.intensity = 0.55 + dayFactor * 1.35 + sunsetFactor * 0.25;

      hemiLight.color.copy(cMid).lerp(new THREE.Color(0xc8dcf5), 0.35);
      hemiLight.groundColor.setHex(0x283548).lerp(new THREE.Color(0x6d7d94), dayFactor);
      hemiLight.intensity = 0.42 + dayFactor * 0.55;

      rimLight.intensity = 0.35 + nightFactor * 0.35;
      cityGlow.intensity = nightFactor * 1.15;
      scene.environmentIntensity = 0.42 + dayFactor * 0.7 + sunsetFactor * 0.2;

      // Water colors
      state.waterDeep
        .copy(waterDeepNight)
        .lerp(waterDeepDay, dayFactor)
        .lerp(waterDeepSunset, sunsetFactor * 0.55);
      state.waterShallow
        .copy(waterShallowNight)
        .lerp(waterShallowDay, dayFactor)
        .lerp(waterShallowSunset, sunsetFactor * 0.75);
      state.waterSpec.copy(cSun);

      // Update all night-lit skyscraper windows, headlights, lamps, Ferris wheel, boats!
      const lightsOn = smoothstep(0.18, 0.78, nightFactor);
      for (const entry of nightLitMaterials) {
        const dayI = entry.dayIntensity ?? 0.0;
        entry.material.emissiveIntensity = dayI + (entry.nightIntensity - dayI) * lightsOn;
      }

      return state;
    },
  };
}
