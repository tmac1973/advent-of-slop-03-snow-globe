import * as THREE from 'three';
import { mulberry32, FLOOR_R, shoreX } from './utils';

export interface FacadeTextures {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

const facadeCache = new Map<string, FacadeTextures>();

// Generates paired diffuse + emissive window textures so skyscrapers look architectural
// by day and glow warmly with varied lit offices/apartments at night.
export function getFacadeTextures(
  baseColor: string,
  windowDayColor: string,
  litRatio: number,
  cols: number,
  rows: number,
  seed: number,
  style: 'grid' | 'horizontal' | 'vertical' | 'xbrace' = 'grid',
): FacadeTextures {
  const key = `${baseColor}|${windowDayColor}|${litRatio}|${cols}|${rows}|${seed}|${style}`;
  const cached = facadeCache.get(key);
  if (cached) return cached;

  const w = 128;
  const h = 256;

  const dayCanvas = document.createElement('canvas');
  dayCanvas.width = w;
  dayCanvas.height = h;
  const dctx = dayCanvas.getContext('2d')!;

  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = w;
  nightCanvas.height = h;
  const nctx = nightCanvas.getContext('2d')!;

  dctx.fillStyle = baseColor;
  dctx.fillRect(0, 0, w, h);

  nctx.fillStyle = '#000000';
  nctx.fillRect(0, 0, w, h);

  const r = mulberry32(seed);
  const cw = w / cols;
  const ch = h / rows;

  const warmColors = ['#ffdfa0', '#ffe9b8', '#ffd07a', '#fff4dc', '#cfe5ff'];

  for (let row = 0; row < rows; row++) {
    // Occasional dark mechanical floor
    const isMechFloor = rows >= 14 && (row === Math.floor(rows * 0.45) || row === Math.floor(rows * 0.8));
    const floorLitBoost = isMechFloor ? 0 : 0.75 + r() * 0.5;
    for (let col = 0; col < cols; col++) {
      const padX = style === 'horizontal' ? 0.5 : Math.max(1.2, cw * 0.16);
      const padY = style === 'vertical' ? 0.5 : Math.max(1.2, ch * 0.18);
      const x = col * cw + padX;
      const y = row * ch + padY;
      const ww = Math.max(1, cw - padX * 2);
      const wh = Math.max(1, ch - padY * 2);

      // Subtle daytime window tint variation
      dctx.fillStyle = isMechFloor ? baseColor : windowDayColor;
      dctx.fillRect(x, y, ww, wh);

      if (!isMechFloor && r() < litRatio * floorLitBoost) {
        const colChoice = warmColors[Math.floor(r() * warmColors.length)]!;
        nctx.fillStyle = colChoice;
        nctx.fillRect(x, y, ww, wh);
      }
    }
  }

  // Subtle vertical mullions for vertical style (e.g., Aon Center)
  if (style === 'vertical') {
    dctx.fillStyle = baseColor;
    for (let col = 0; col <= cols; col++) {
      dctx.fillRect(col * cw - 1, 0, 2, h);
    }
  }

  // Signature X-bracing exoskeleton for John Hancock Center
  if (style === 'xbrace') {
    const drawBracing = (ctx: CanvasRenderingContext2D, color: string, lineW: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineW;
      const tiers = 5;
      const tierH = h / tiers;
      for (let t = 0; t < tiers; t++) {
        const y0 = t * tierH;
        const y1 = (t + 1) * tierH;
        // Horizontal spandrel
        ctx.beginPath();
        ctx.moveTo(0, y0);
        ctx.lineTo(w, y0);
        ctx.stroke();
        // Diagonal X
        ctx.beginPath();
        ctx.moveTo(0, y0);
        ctx.lineTo(w, y1);
        ctx.moveTo(w, y0);
        ctx.lineTo(0, y1);
        ctx.stroke();
      }
    };
    drawBracing(dctx, '#121722', 6);
    drawBracing(nctx, '#000000', 6);
  }

  const map = new THREE.CanvasTexture(dayCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(nightCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = 4;

  const result = { map, emissiveMap };
  facadeCache.set(key, result);
  return result;
}

// Scalloped horizontal rings texture for Marina City's iconic "corncob" towers.
export function getMarinaCityTextures(): FacadeTextures {
  const key = 'marina-city';
  const cached = facadeCache.get(key);
  if (cached) return cached;

  const w = 256;
  const h = 256;
  const dayCanvas = document.createElement('canvas');
  dayCanvas.width = w;
  dayCanvas.height = h;
  const dctx = dayCanvas.getContext('2d')!;

  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = w;
  nightCanvas.height = h;
  const nctx = nightCanvas.getContext('2d')!;

  dctx.fillStyle = '#c8cfd8';
  dctx.fillRect(0, 0, w, h);
  nctx.fillStyle = '#000000';
  nctx.fillRect(0, 0, w, h);

  const r = mulberry32(4411);
  const floors = 24;
  const fh = h / floors;
  const balconies = 16;
  const bw = w / balconies;

  for (let f = 0; f < floors; f++) {
    const y = f * fh;
    // Lower third is the iconic spiral parking garage
    const isGarage = f > floors * 0.68;
    dctx.fillStyle = isGarage ? '#9aa3b0' : '#d8dee6';
    dctx.fillRect(0, y, w, fh * 0.45);
    dctx.fillStyle = isGarage ? '#505868' : '#2a3342';
    dctx.fillRect(0, y + fh * 0.45, w, fh * 0.55);

    for (let b = 0; b < balconies; b++) {
      dctx.fillStyle = '#bcc4cf';
      dctx.fillRect(b * bw, y, 2, fh);
      if (!isGarage && r() < 0.48) {
        nctx.fillStyle = r() < 0.7 ? '#ffe2a6' : '#ffd080';
        nctx.fillRect(b * bw + 3, y + fh * 0.48, bw - 5, fh * 0.45);
      }
    }
  }

  const map = new THREE.CanvasTexture(dayCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const emissiveMap = new THREE.CanvasTexture(nightCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;

  const res = { map, emissiveMap };
  facadeCache.set(key, res);
  return res;
}

// High-resolution Chicago city floor texture: snow-dusted ground, dark asphalt streets,
// Michigan Ave, Lake Shore Drive, Wacker Drive, Grant & Millennium Park lawns, and plazas.
export function makeCityGroundTexture(): THREE.CanvasTexture {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Helper converting world (x, z) in [-FLOOR_R, FLOOR_R] to canvas pixels.
  // Note: CircleGeometry rotated -PI/2 around X maps +X -> +U (right) and +Z -> +V (down on canvas).
  const toPxX = (x: number) => ((x / FLOOR_R) * 0.5 + 0.5) * size;
  const toPxY = (z: number) => ((z / FLOOR_R) * 0.5 + 0.5) * size;
  const scalePx = (len: number) => (len / (FLOOR_R * 2)) * size;

  // Base winter snow
  const grad = ctx.createRadialGradient(size * 0.45, size * 0.45, 20, size * 0.5, size * 0.5, size * 0.52);
  grad.addColorStop(0, '#eef4fa');
  grad.addColorStop(0.7, '#dde7f2');
  grad.addColorStop(1, '#cad8e8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle snow sparkle/variation
  const r = mulberry32(120326);
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(180,198,220,0.22)';
    ctx.fillRect(r() * size, r() * size, 3 + r() * 4, 3 + r() * 4);
  }

  // City concrete/sidewalk base in the Loop & River North (west of Michigan Ave)
  ctx.fillStyle = '#c4ceda';
  ctx.fillRect(toPxX(-0.88), toPxY(-0.78), scalePx(0.88), scalePx(1.42));

  // Grant Park & Millennium Park snow-dusted winter turf (east of Michigan Ave, west of LSD)
  ctx.fillStyle = '#6f8b76';
  ctx.fillRect(toPxX(-0.01), toPxY(-0.14), scalePx(0.24), scalePx(0.82));

  // Millennium Park plaza (northern section, lighter paved granite + lawn)
  ctx.fillStyle = '#b4c0cc';
  ctx.fillRect(toPxX(-0.01), toPxY(-0.14), scalePx(0.16), scalePx(0.25));
  ctx.fillStyle = '#627e6a';
  ctx.fillRect(toPxX(0.05), toPxY(-0.12), scalePx(0.14), scalePx(0.21));

  // Snow patches over Grant Park lawns for winter charm
  for (let i = 0; i < 60; i++) {
    const px = toPxX(0.01 + r() * 0.21);
    const py = toPxY(-0.12 + r() * 0.78);
    ctx.fillStyle = 'rgba(235, 243, 252, 0.42)';
    ctx.beginPath();
    ctx.ellipse(px, py, 6 + r() * 14, 4 + r() * 10, r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Formal Grant Park promenade paths (around Buckingham Fountain)
  ctx.strokeStyle = '#d4dce6';
  ctx.lineWidth = scalePx(0.014);
  const fz = 0.34;
  const fx = 0.11;
  ctx.beginPath();
  ctx.moveTo(toPxX(-0.01), toPxY(fz));
  ctx.lineTo(toPxX(0.24), toPxY(fz));
  ctx.moveTo(toPxX(fx), toPxY(-0.14));
  ctx.lineTo(toPxX(fx), toPxY(0.68));
  ctx.stroke();

  // Circular plaza around Buckingham Fountain
  ctx.fillStyle = '#cfd8e3';
  ctx.beginPath();
  ctx.arc(toPxX(fx), toPxY(fz), scalePx(0.068), 0, Math.PI * 2);
  ctx.fill();

  // ---- Streets (dark asphalt with subtle lane markings) ----
  const drawRoad = (x1: number, z1: number, x2: number, z2: number, width: number, dashed = true) => {
    ctx.strokeStyle = '#333b48';
    ctx.lineWidth = scalePx(width);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(toPxX(x1), toPxY(z1));
    ctx.lineTo(toPxX(x2), toPxY(z2));
    ctx.stroke();

    if (dashed) {
      ctx.save();
      ctx.strokeStyle = 'rgba(230, 200, 110, 0.55)';
      ctx.lineWidth = Math.max(1, scalePx(0.003));
      ctx.setLineDash([scalePx(0.016), scalePx(0.014)]);
      ctx.beginPath();
      ctx.moveTo(toPxX(x1), toPxY(z1));
      ctx.lineTo(toPxX(x2), toPxY(z2));
      ctx.stroke();
      ctx.restore();
    }
  };

  // North-South avenues in the Loop & River North
  // Michigan Ave (grand boulevard at x = -0.02)
  drawRoad(-0.02, -0.82, -0.02, 0.78, 0.036, true);
  // State St, LaSalle St, Franklin/Wacker West
  drawRoad(-0.18, -0.78, -0.18, 0.72, 0.026, true);
  drawRoad(-0.34, -0.74, -0.34, 0.68, 0.026, true);
  drawRoad(-0.50, -0.64, -0.50, 0.58, 0.024, false);
  drawRoad(-0.66, -0.48, -0.66, 0.44, 0.022, false);

  // East-West streets
  // Grand Ave / Illinois (Streeterville, north of river, leading to Navy Pier)
  drawRoad(-0.62, -0.44, 0.24, -0.44, 0.024, false);
  drawRoad(-0.66, -0.32, 0.27, -0.32, 0.028, true); // Illinois/Grand -> Navy Pier
  // Wacker Drive (just south of the river)
  drawRoad(-0.62, -0.16, 0.23, -0.16, 0.028, true);
  // Randolph, Monroe, Jackson, Balbo, Roosevelt
  drawRoad(-0.74, 0.02, -0.02, 0.02, 0.024, false);
  drawRoad(-0.74, 0.18, -0.02, 0.18, 0.024, true);
  drawRoad(-0.70, 0.34, -0.02, 0.34, 0.024, false);
  drawRoad(-0.64, 0.50, 0.21, 0.50, 0.024, true);

  // DuSable Lake Shore Drive curving gracefully along the lakefront!
  ctx.strokeStyle = '#313946';
  ctx.lineWidth = scalePx(0.034);
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const z = -0.85 + (i / 40) * 1.7;
    const x = shoreX(z) - 0.038;
    if (i === 0) ctx.moveTo(toPxX(x), toPxY(z));
    else ctx.lineTo(toPxX(x), toPxY(z));
  }
  ctx.stroke();

  // Center yellow line on Lake Shore Drive
  ctx.save();
  ctx.strokeStyle = 'rgba(238, 206, 110, 0.65)';
  ctx.lineWidth = Math.max(1.2, scalePx(0.0032));
  ctx.setLineDash([scalePx(0.018), scalePx(0.014)]);
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const z = -0.85 + (i / 40) * 1.7;
    const x = shoreX(z) - 0.038;
    if (i === 0) ctx.moveTo(toPxX(x), toPxY(z));
    else ctx.lineTo(toPxX(x), toPxY(z));
  }
  ctx.stroke();
  ctx.restore();

  // Concrete seawall/lakefront trail right along the shoreline
  ctx.strokeStyle = '#cfd8e4';
  ctx.lineWidth = scalePx(0.022);
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const z = -0.92 + (i / 40) * 1.84;
    const x = shoreX(z) - 0.008;
    if (i === 0) ctx.moveTo(toPxX(x), toPxY(z));
    else ctx.lineTo(toPxX(x), toPxY(z));
  }
  ctx.stroke();

  // Dark lakebed east of the shoreline so water looks deep and rich
  ctx.fillStyle = '#0d263d';
  ctx.beginPath();
  ctx.moveTo(toPxX(shoreX(-0.98)), 0);
  for (let i = 0; i <= 40; i++) {
    const z = -0.98 + (i / 40) * 1.96;
    ctx.lineTo(toPxX(shoreX(z)), toPxY(z));
  }
  ctx.lineTo(size, size);
  ctx.lineTo(size, 0);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function makeSnowflakeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(245,250,255,0.85)');
  grad.addColorStop(0.75, 'rgba(220,235,255,0.25)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeBrassPlaqueTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 512, 128);
  g.addColorStop(0, '#c9a050');
  g.addColorStop(0.35, '#f0d48a');
  g.addColorStop(0.55, '#d4aa58');
  g.addColorStop(0.8, '#f5dc96');
  g.addColorStop(1, '#a98238');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 128);

  // Inner border
  ctx.strokeStyle = '#6b4d1b';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, 488, 104);

  // Corner rivets
  ctx.fillStyle = '#5c4014';
  for (const [rx, ry] of [[24, 24], [488, 24], [24, 104], [488, 104]] as Array<[number, number]>) {
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Engraved lettering
  ctx.fillStyle = '#3b2609';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('C H I C A G O', 256, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
