"use client";

import * as THREE from "three";

/** Procedural canvas textures for the Layout 3D preview. Everything is drawn
 * locally — no image/HDRI fetches (see the WindCatcher `ThreeErrorBoundary`
 * incident: a failed remote asset load blanks the whole Canvas). */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

/** Small deterministic PRNG so textures/scatter look the same every mount. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finish(tex: THREE.Texture, { srgb = true, repeat = false } = {}): THREE.Texture {
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Monocrystalline half-cut module face: 6 cell columns across the width,
 * cell rows along the length, silver busbars and a thin white gap between
 * cells. `u` runs along the module width, `v` along its length. */
export function makeCellTexture(widthM: number, lengthM: number): THREE.Texture {
  const W = 256;
  const H = Math.max(128, Math.round((W * lengthM) / Math.max(widthM, 0.1)));
  const [c, g] = canvas(W, H);
  const cols = 6;
  const rows = Math.max(4, Math.round(lengthM / 0.083)); // half-cut cells ~83 mm tall
  const pad = 3;
  g.fillStyle = "#c9ced6"; // backsheet showing between cells
  g.fillRect(0, 0, W, H);
  const cw = (W - pad * 2) / cols;
  const ch = (H - pad * 2) / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = pad + col * cw;
      const y = pad + r * ch;
      const grad = g.createLinearGradient(x, y, x + cw, y + ch);
      grad.addColorStop(0, "#0f1b33");
      grad.addColorStop(1, "#16264a");
      g.fillStyle = grad;
      g.fillRect(x + 0.8, y + 0.8, cw - 1.6, ch - 1.6);
    }
  }
  // Busbars run along the module length through every cell column.
  g.strokeStyle = "rgba(170,180,195,0.55)";
  g.lineWidth = 0.7;
  for (let col = 0; col < cols; col++) {
    for (let k = 1; k <= 4; k++) {
      const x = pad + col * cw + (k * cw) / 5;
      g.beginPath();
      g.moveTo(x, pad);
      g.lineTo(x, H - pad);
      g.stroke();
    }
  }
  // Half-cut split line across the middle of the module.
  g.fillStyle = "#c9ced6";
  g.fillRect(0, H / 2 - 1.5, W, 3);
  return finish(new THREE.CanvasTexture(c));
}

export function makeGrassTexture(seed = 7): THREE.Texture {
  const S = 256;
  const [c, g] = canvas(S, S);
  g.fillStyle = "#6f8b4a";
  g.fillRect(0, 0, S, S);
  const rnd = mulberry32(seed);
  const tones = ["#5f7d3c", "#7d9a55", "#869f5c", "#58733a", "#8f9a5e", "#6a8446"];
  for (let i = 0; i < 5000; i++) {
    g.fillStyle = tones[Math.floor(rnd() * tones.length)];
    const x = rnd() * S;
    const y = rnd() * S;
    g.fillRect(x, y, 1 + rnd() * 2, 1 + rnd() * 3);
  }
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(120,105,70,${0.08 + rnd() * 0.1})`;
    g.beginPath();
    g.arc(rnd() * S, rnd() * S, 4 + rnd() * 14, 0, Math.PI * 2);
    g.fill();
  }
  return finish(new THREE.CanvasTexture(c), { repeat: true });
}

export function makeGravelTexture(seed = 11): THREE.Texture {
  const S = 256;
  const [c, g] = canvas(S, S);
  g.fillStyle = "#8a8275";
  g.fillRect(0, 0, S, S);
  const rnd = mulberry32(seed);
  for (let i = 0; i < 7000; i++) {
    const v = 95 + Math.floor(rnd() * 80);
    g.fillStyle = `rgb(${v},${v - 6},${v - 16})`;
    g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  return finish(new THREE.CanvasTexture(c), { repeat: true });
}

/** Clay roof tiles: staggered courses with a shadowed lower lip. One texture
 * repeat = 1 tile wide x 1 course tall (see `ROOF_TILE_*_M`). */
export function makeRoofTileTexture(seed = 3): THREE.Texture {
  const W = 256;
  const H = 256;
  const [c, g] = canvas(W, H);
  const rnd = mulberry32(seed);
  const courses = 4;
  const tilesPerCourse = 4;
  const ch = H / courses;
  const tw = W / tilesPerCourse;
  for (let r = 0; r < courses; r++) {
    const offset = r % 2 === 0 ? 0 : tw / 2;
    for (let t = -1; t <= tilesPerCourse; t++) {
      const x = t * tw + offset;
      const y = r * ch;
      const base = 118 + Math.floor(rnd() * 30);
      const grad = g.createLinearGradient(0, y, 0, y + ch);
      grad.addColorStop(0, `rgb(${base + 20},${Math.floor(base * 0.45)},${Math.floor(base * 0.32)})`);
      grad.addColorStop(0.82, `rgb(${base},${Math.floor(base * 0.4)},${Math.floor(base * 0.28)})`);
      grad.addColorStop(1, `rgb(${Math.floor(base * 0.45)},${Math.floor(base * 0.2)},${Math.floor(base * 0.15)})`);
      g.fillStyle = grad;
      g.fillRect(x + 1, y, tw - 2, ch);
      g.fillStyle = "rgba(0,0,0,0.25)";
      g.fillRect(x, y, 1.5, ch);
    }
  }
  return finish(new THREE.CanvasTexture(c), { repeat: true });
}

/** Light-grey single-ply roofing membrane with welded seams. */
export function makeMembraneTexture(seed = 5): THREE.Texture {
  const S = 256;
  const [c, g] = canvas(S, S);
  g.fillStyle = "#c7c9c6";
  g.fillRect(0, 0, S, S);
  const rnd = mulberry32(seed);
  for (let i = 0; i < 3000; i++) {
    const v = 185 + Math.floor(rnd() * 30);
    g.fillStyle = `rgba(${v},${v},${v - 4},0.5)`;
    g.fillRect(rnd() * S, rnd() * S, 2, 2);
  }
  g.fillStyle = "rgba(120,120,115,0.45)";
  g.fillRect(0, 0, S, 2);
  g.fillRect(0, S / 2, S, 1);
  return finish(new THREE.CanvasTexture(c), { repeat: true });
}

/** Rendered plaster: very subtle mottling so walls don't look like flat CG. */
export function makePlasterTexture(base: string, seed = 9): THREE.Texture {
  const S = 128;
  const [c, g] = canvas(S, S);
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  const rnd = mulberry32(seed);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.045)";
    g.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 3, 2 + rnd() * 3);
  }
  return finish(new THREE.CanvasTexture(c), { repeat: true });
}

/** Chain-link diamond mesh on a transparent background (use with alphaTest). */
export function makeChainLinkTexture(): THREE.Texture {
  const S = 64;
  const [c, g] = canvas(S, S);
  g.clearRect(0, 0, S, S);
  g.strokeStyle = "#9aa1a8";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, S / 2);
  g.lineTo(S / 2, 0);
  g.lineTo(S, S / 2);
  g.lineTo(S / 2, S);
  g.closePath();
  g.stroke();
  return finish(new THREE.CanvasTexture(c), { repeat: true });
}

/** Tileable wave normal map built from integer-frequency sines (so it wraps
 * seamlessly), for the floating-PV water surface. Linear color space. */
export function makeWaterNormalTexture(seed = 21): THREE.Texture {
  const S = 256;
  const [c, g] = canvas(S, S);
  const rnd = mulberry32(seed);
  const waves = Array.from({ length: 9 }, () => ({
    fx: Math.round(1 + rnd() * 6) * (rnd() > 0.5 ? 1 : -1),
    fy: Math.round(1 + rnd() * 6),
    phase: rnd() * Math.PI * 2,
    amp: 0.4 + rnd(),
  }));
  const height = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let h = 0;
      for (const w of waves) h += w.amp * Math.sin(((w.fx * x + w.fy * y) / S) * Math.PI * 2 + w.phase);
      height[y * S + x] = h;
    }
  }
  const img = g.createImageData(S, S);
  const k = 0.9;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const hx = height[y * S + ((x + 1) % S)] - height[y * S + ((x - 1 + S) % S)];
      const hy = height[((y + 1) % S) * S + x] - height[((y - 1 + S) % S) * S + x];
      const nx = -hx * k;
      const ny = -hy * k;
      const len = Math.hypot(nx, ny, 1);
      const i = (y * S + x) * 4;
      img.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return finish(new THREE.CanvasTexture(c), { srgb: false, repeat: true });
}
