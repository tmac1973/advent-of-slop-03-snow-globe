import * as THREE from 'three';
import { FLOOR_R, GROUND_Y, WATER_Y } from './utils';

export interface WaterSystem {
  group: THREE.Group;
  update: (
    time: number,
    lightDir: THREE.Vector3,
    deepColor: THREE.Color,
    shallowColor: THREE.Color,
    specColor: THREE.Color,
    nightFactor: number,
  ) => void;
}

const waterVertexShader = `
  uniform float uTime;
  uniform float uAmp;
  varying vec3 vLocal;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying vec3 vView;

  float waveHeight(vec2 p, float t) {
    float h = 0.0;
    h += sin(p.x * 11.0 + t * 1.4) * 0.42;
    h += sin(p.y * 13.5 - t * 1.1) * 0.35;
    h += sin((p.x + p.y) * 8.5 + t * 0.85) * 0.30;
    h += sin((p.x - p.y) * 18.0 - t * 2.1) * 0.14;
    return h;
  }

  void main() {
    vec3 pos = position;
    vec2 p = pos.xz;
    float e = 0.015;
    float h = waveHeight(p, uTime);
    float hx = waveHeight(p + vec2(e, 0.0), uTime);
    float hz = waveHeight(p + vec2(0.0, e), uTime);

    pos.y += h * uAmp;
    vLocal = pos;
    vec3 localN = normalize(vec3(-(hx - h) / e * uAmp * 8.0, 1.0, -(hz - h) / e * uAmp * 8.0));
    vNormal = normalize(mat3(modelMatrix) * localN);

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    vView = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const waterFragmentShader = `
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSpecColor;
  uniform vec3 uLightDir;
  uniform float uTime;
  uniform float uIsLake;
  uniform float uFloorR;
  uniform float uNightFactor;

  varying vec3 vLocal;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying vec3 vView;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float shoreAt(float z) {
    return 0.25 + 0.035 * sin(z * 3.1 + 0.4) - 0.02 * cos(z * 2.0);
  }

  void main() {
    if (uIsLake > 0.5) {
      float sx = shoreAt(vLocal.z);
      if (vLocal.x < sx) discard;
      if (length(vLocal.xz) > uFloorR - 0.005) discard;
    }

    vec3 n = normalize(vNormal);
    vec3 v = normalize(vView);
    vec3 l = normalize(uLightDir);

    float fres = pow(1.0 - max(dot(n, v), 0.0), 2.8);
    vec3 col = mix(uDeep, uShallow, fres * 0.85);

    // Subtle city glow reflection on the water near the shore at night
    if (uIsLake > 0.5) {
      float sx = shoreAt(vLocal.z);
      float shoreProx = exp(-max(0.0, vLocal.x - sx) * 4.5);
      float cityZ = exp(-pow((vLocal.z + 0.1) * 2.0, 2.0));
      vec3 cityGlow = vec3(1.0, 0.72, 0.35) * shoreProx * cityZ * uNightFactor * 0.32;
      col += cityGlow * (0.7 + 0.3 * sin(vLocal.z * 30.0 + uTime * 2.0));
    }

    // Crisp sun / moon specular highlight
    vec3 h = normalize(l + v);
    float spec = pow(max(dot(n, h), 0.0), 90.0);
    col += uSpecColor * spec * 1.15;

    // Gentle sparkle glints
    vec2 gp = floor(vLocal.xz * 58.0);
    float g = step(0.988, hash(gp + floor(uTime * 2.5)));
    float sparkle = g * pow(max(dot(n, h), 0.0), 6.0);
    col += uSpecColor * sparkle * 1.6;

    // Shoreline foam & icy edge
    if (uIsLake > 0.5) {
      float sx = shoreAt(vLocal.z);
      float foam = smoothstep(sx + 0.045, sx, vLocal.x);
      vec3 foamCol = mix(vec3(0.88, 0.94, 1.0), vec3(0.32, 0.44, 0.62), uNightFactor);
      col = mix(col, foamCol, foam * 0.55);

      float edge = smoothstep(uFloorR - 0.005, uFloorR - 0.045, length(vLocal.xz));
      col = mix(foamCol * 0.8, col, edge);
    }

    gl_FragColor = vec4(col, 0.96);
  }
`;

function makeWaterMat(isLake: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uAmp: { value: isLake ? 0.0045 : 0.002 },
      uIsLake: { value: isLake ? 1 : 0 },
      uFloorR: { value: FLOOR_R },
      uDeep: { value: new THREE.Color(0x13385c) },
      uShallow: { value: new THREE.Color(0x3a7ca8) },
      uSpecColor: { value: new THREE.Color(0xffecc8) },
      uLightDir: { value: new THREE.Vector3(0.5, 0.7, 0.5).normalize() },
      uNightFactor: { value: 0.5 },
    },
    vertexShader: waterVertexShader,
    fragmentShader: waterFragmentShader,
  });
}

function makeRiverRibbon(curve: THREE.CatmullRomCurve3, width: number, segments = 48): THREE.BufferGeometry {
  const path = curve.getPoints(segments);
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
    if (dir.lengthSq() === 0) dir.set(1, 0, 0);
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

export function createWaterSystem(): WaterSystem {
  const group = new THREE.Group();

  // Lake Michigan
  const lakeGeo = new THREE.PlaneGeometry(FLOOR_R * 2, FLOOR_R * 2, 110, 110);
  lakeGeo.rotateX(-Math.PI / 2);
  const lakeMat = makeWaterMat(true);
  const lake = new THREE.Mesh(lakeGeo, lakeMat);
  lake.position.y = WATER_Y;
  lake.renderOrder = 1;
  group.add(lake);

  // Chicago River: Main Branch flowing east from Wolf Point (-0.42, -0.22) to Lake Michigan (0.28, -0.22),
  // plus North Branch and South Branch forming the iconic Chicago "Y"!
  const riverMat = makeWaterMat(false);

  const mainBranch = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.43, 0, -0.22),
    new THREE.Vector3(-0.26, 0, -0.21),
    new THREE.Vector3(-0.08, 0, -0.22),
    new THREE.Vector3(0.08, 0, -0.21),
    new THREE.Vector3(0.28, 0, -0.21),
  ]);
  const mainMesh = new THREE.Mesh(makeRiverRibbon(mainBranch, 0.048, 36), riverMat);
  mainMesh.position.y = WATER_Y + 0.0015;
  mainMesh.renderOrder = 1;
  group.add(mainMesh);

  // South Branch heading south along the west edge of the Loop (past Willis Tower)
  const southBranch = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.43, 0, -0.22),
    new THREE.Vector3(-0.44, 0, 0.0),
    new THREE.Vector3(-0.45, 0, 0.25),
    new THREE.Vector3(-0.47, 0, 0.56),
    new THREE.Vector3(-0.52, 0, 0.78),
  ]);
  const southMesh = new THREE.Mesh(makeRiverRibbon(southBranch, 0.038, 30), riverMat);
  southMesh.position.y = WATER_Y + 0.0015;
  southMesh.renderOrder = 1;
  group.add(southMesh);

  // North Branch heading northwest from Wolf Point
  const northBranch = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.43, 0, -0.22),
    new THREE.Vector3(-0.52, 0, -0.36),
    new THREE.Vector3(-0.62, 0, -0.54),
    new THREE.Vector3(-0.72, 0, -0.68),
  ]);
  const northMesh = new THREE.Mesh(makeRiverRibbon(northBranch, 0.034, 24), riverMat);
  northMesh.position.y = WATER_Y + 0.0015;
  northMesh.renderOrder = 1;
  group.add(northMesh);

  // Riverbank seawalls (subtle stone embankments framing the main branch)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x8a929e, roughness: 0.9 });
  for (const zOff of [-0.246, -0.19]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.012, 0.007), wallMat);
    wall.position.set(-0.08, GROUND_Y + 0.006, zOff);
    group.add(wall);
  }

  return {
    group,
    update(time, lightDir, deepColor, shallowColor, specColor, nightFactor) {
      for (const mat of [lakeMat, riverMat]) {
        mat.uniforms['uTime']!.value = time;
        (mat.uniforms['uLightDir']!.value as THREE.Vector3).copy(lightDir);
        (mat.uniforms['uDeep']!.value as THREE.Color).copy(deepColor);
        (mat.uniforms['uShallow']!.value as THREE.Color).copy(shallowColor);
        (mat.uniforms['uSpecColor']!.value as THREE.Color).copy(specColor);
        mat.uniforms['uNightFactor']!.value = nightFactor;
      }
    },
  };
}
