import * as THREE from 'three';

// Globe geometry constants:
// A real snow globe is ~68% of a sphere resting in a base collar, giving generous
// vertical headroom even near the outer edges of the city.
export const DOME_R = 1.05;
export const DOME_CENTER_Y = 0.28;
export const GROUND_Y = 0.03;
// Radius of the snow globe floor where the sphere meets y = GROUND_Y.
export const FLOOR_R = Math.sqrt(DOME_R * DOME_R - (DOME_CENTER_Y - GROUND_Y) ** 2) - 0.035; // ~0.985
export const WATER_Y = 0.036;

// Deterministic PRNG so the city layout is reproducible every load.
export function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Maximum safe Y coordinate inside the glass dome at horizontal point (x, z),
// with a safety margin so no tower or spire ever pokes through the glass.
export function domeCeilingAt(x: number, z: number, margin = 0.045): number {
  const r2 = x * x + z * z;
  const maxR = DOME_R - margin;
  if (r2 >= maxR * maxR) return GROUND_Y;
  return DOME_CENTER_Y + Math.sqrt(maxR * maxR - r2);
}

// Clamp a building height so its top (plus optional extra spire height) stays strictly inside the dome.
export function clampHeightToDome(x: number, z: number, desiredHeight: number, radius = 0.04, margin = 0.055): number {
  const dist = Math.hypot(x, z) + radius;
  const maxY = domeCeilingAt(dist, 0, margin);
  return Math.max(0.03, Math.min(desiredHeight, maxY - GROUND_Y));
}

// Lake Michigan shoreline X coordinate as a function of Z (North = -Z, South = +Z).
// East of shoreX(z) is Lake Michigan; west is Chicago.
export function shoreX(z: number): number {
  // Subtle natural Chicago lakefront curve:
  // Streeterville bulges slightly east around z = -0.35, Monroe Harbor indents slightly around z = 0.15
  return 0.25 + 0.035 * Math.sin(z * 3.1 + 0.4) - 0.02 * Math.cos(z * 2.0);
}

// Registry of materials whose emissive intensity scales with nightFactor (0 = day, 1 = night).
export interface NightLitEntry {
  material: THREE.MeshStandardMaterial;
  nightIntensity: number;
  dayIntensity?: number;
}

export const nightLitMaterials: NightLitEntry[] = [];

export function registerNightLit(
  material: THREE.MeshStandardMaterial,
  nightIntensity: number,
  dayIntensity = 0.0,
): THREE.MeshStandardMaterial {
  nightLitMaterials.push({ material, nightIntensity, dayIntensity });
  return material;
}

// Simple smoothstep helper
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
