import * as THREE from 'three';
import type { MaterialConfig } from '../types/studio';

const bumpCache = new Map<string, THREE.CanvasTexture>();
let contactShadowTex: THREE.CanvasTexture | null = null;
let matcapTex: THREE.CanvasTexture | null = null;

function createCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function getBumpTexture(type: MaterialConfig['bumpType']): THREE.CanvasTexture | null {
  if (type === 'none') return null;
  const cached = bumpCache.get(type);
  if (cached) return cached;

  const size = 256;
  const [canvas, ctx] = createCanvas(size);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  if (type === 'grain') {
    // Soft wood grain streaks
    for (let y = 0; y < size; y++) {
      const wave = Math.sin(y * 0.12) * 18 + Math.sin(y * 0.37) * 8;
      const shade = Math.max(40, Math.min(220, Math.round(128 + wave + (Math.sin(y * 1.3) * 10))));
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, size, 1);
    }
    ctx.strokeStyle = 'rgba(60,60,60,0.22)';
    for (let i = 0; i < 42; i++) {
      ctx.beginPath();
      const y0 = (i * 6.3) % size;
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(size * 0.33, y0 + Math.sin(i) * 8, size * 0.66, y0 - Math.cos(i) * 8, size, y0);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  } else if (type === 'brushed') {
    for (let y = 0; y < size; y++) {
      const s = 112 + Math.round(((Math.sin(y * 19.3) + 1) * 0.5) * 32);
      ctx.fillStyle = `rgb(${s},${s},${s})`;
      ctx.fillRect(0, y, size, 1);
    }
  } else if (type === 'ceramic') {
    const img = ctx.getImageData(0, 0, size, size);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const idx = i / 4;
      const x = idx % size;
      const y = Math.floor(idx / size);
      const v = 124 + Math.round(Math.sin(x * 0.09) * Math.cos(y * 0.09) * 10 + (Math.sin(x * 0.7 + y * 0.5) * 5));
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  } else if (type === 'concrete') {
    const img = ctx.getImageData(0, 0, size, size);
    const data = img.data;
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < data.length; i += 4) {
      const n = 100 + Math.round(rand() * 58);
      data[i] = data[i + 1] = data[i + 2] = n;
      data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    ctx.fillStyle = 'rgba(70,70,70,0.22)';
    for (let i = 0; i < 65; i++) {
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 1 + rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'panel') {
    ctx.fillStyle = '#929292';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#303030';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, size - 8, size - 8);
    ctx.beginPath();
    ctx.moveTo(size / 2, 4);
    ctx.lineTo(size / 2, size - 4);
    ctx.moveTo(4, size / 2);
    ctx.lineTo(size - 4, size / 2);
    ctx.stroke();
    // Corner rivets
    ctx.fillStyle = '#c8c8c8';
    const rivets = [
      [18, 18], [size - 18, 18], [18, size - 18], [size - 18, size - 18],
      [size / 2 - 14, 18], [size / 2 + 14, 18],
      [size / 2 - 14, size - 18], [size / 2 + 14, size - 18],
    ];
    for (const [rx, ry] of rivets) {
      ctx.beginPath();
      ctx.arc(rx, ry, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'fabric') {
    for (let y = 0; y < size; y += 8) {
      for (let x = 0; x < size; x += 8) {
        const alt = ((x + y) / 8) % 2 === 0;
        ctx.fillStyle = alt ? '#9c9c9c' : '#686868';
        ctx.fillRect(x, y, 7, 7);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.NoColorSpace;
  bumpCache.set(type, tex);
  return tex;
}

export function getContactShadowTexture(): THREE.CanvasTexture {
  if (contactShadowTex) return contactShadowTex;
  const size = 256;
  const [canvas, ctx] = createCanvas(size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.49);
  grad.addColorStop(0, 'rgba(30, 50, 58, 0.24)');
  grad.addColorStop(0.55, 'rgba(30, 50, 58, 0.09)');
  grad.addColorStop(1, 'rgba(30, 50, 58, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  contactShadowTex = tex;
  return tex;
}

export function getClayMatcapTexture(): THREE.CanvasTexture {
  if (matcapTex) return matcapTex;
  const size = 256;
  const [canvas, ctx] = createCanvas(size);
  const base = ctx.createRadialGradient(size * 0.38, size * 0.32, size * 0.06, size * 0.5, size * 0.5, size * 0.5);
  base.addColorStop(0, '#fdf2e8');
  base.addColorStop(0.32, '#e3baa4');
  base.addColorStop(0.7, '#b57b66');
  base.addColorStop(0.95, '#7e554d');
  base.addColorStop(1, '#684744');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  matcapTex = tex;
  return tex;
}

export function disposeProceduralTextures(): void {
  bumpCache.forEach((t) => t.dispose());
  bumpCache.clear();
  contactShadowTex?.dispose();
  contactShadowTex = null;
  matcapTex?.dispose();
  matcapTex = null;
}
