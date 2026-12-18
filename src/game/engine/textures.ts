import * as THREE from 'three';

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export interface ProceduralTextures {
  asphalt: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  metalPanel: THREE.CanvasTexture;
  crate: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Cracked Asphalt
  const [aCanvas, aCtx] = makeCanvas(256);
  aCtx.fillStyle = '#25282e';
  aCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const shade = 28 + Math.floor(Math.random() * 24);
    aCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    aCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  aCtx.strokeStyle = '#15171b';
  aCtx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    aCtx.beginPath();
    let x = Math.random() * 256;
    let y = Math.random() * 256;
    aCtx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (Math.random() - 0.5) * 48;
      y += (Math.random() - 0.5) * 48;
      aCtx.lineTo(x, y);
    }
    aCtx.stroke();
  }
  const asphalt = new THREE.CanvasTexture(aCanvas);
  asphalt.wrapS = THREE.RepeatWrapping;
  asphalt.wrapT = THREE.RepeatWrapping;
  asphalt.repeat.set(6, 6);
  asphalt.colorSpace = THREE.SRGBColorSpace;
  asphalt.anisotropy = maxAnisotropy;

  // 2. Ruined Concrete
  const [cCanvas, cCtx] = makeCanvas(256);
  cCtx.fillStyle = '#4a4e54';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) {
    const v = 60 + Math.floor(Math.random() * 35);
    cCtx.fillStyle = `rgba(${v},${v},${v + 2},0.35)`;
    cCtx.fillRect(Math.random() * 256, Math.random() * 256, 4, 4);
  }
  cCtx.strokeStyle = 'rgba(20,22,26,0.45)';
  cCtx.lineWidth = 2;
  for (let y = 0; y < 256; y += 64) {
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(256, y);
    cCtx.stroke();
  }
  const concrete = new THREE.CanvasTexture(cCanvas);
  concrete.wrapS = THREE.RepeatWrapping;
  concrete.wrapT = THREE.RepeatWrapping;
  concrete.repeat.set(2, 3);
  concrete.colorSpace = THREE.SRGBColorSpace;
  concrete.anisotropy = maxAnisotropy;

  // 3. Lab / Military Metal Panel
  const [mCanvas, mCtx] = makeCanvas(256);
  mCtx.fillStyle = '#2d3742';
  mCtx.fillRect(0, 0, 256, 256);
  mCtx.strokeStyle = '#1b222a';
  mCtx.lineWidth = 4;
  mCtx.strokeRect(4, 4, 248, 248);
  mCtx.strokeRect(128, 4, 124, 248);
  mCtx.fillStyle = '#4b5563';
  [14, 242].forEach((px) => {
    [14, 242].forEach((py) => {
      mCtx.beginPath();
      mCtx.arc(px, py, 3, 0, Math.PI * 2);
      mCtx.fill();
    });
  });
  const metalPanel = new THREE.CanvasTexture(mCanvas);
  metalPanel.wrapS = THREE.RepeatWrapping;
  metalPanel.wrapT = THREE.RepeatWrapping;
  metalPanel.colorSpace = THREE.SRGBColorSpace;
  metalPanel.anisotropy = maxAnisotropy;

  // 4. Military Supply Crate
  const [kCanvas, kCtx] = makeCanvas(128);
  kCtx.fillStyle = '#3b4634';
  kCtx.fillRect(0, 0, 128, 128);
  kCtx.strokeStyle = '#232a1e';
  kCtx.lineWidth = 8;
  kCtx.strokeRect(4, 4, 120, 120);
  kCtx.fillStyle = '#d97706';
  kCtx.fillRect(18, 56, 92, 16);
  const crate = new THREE.CanvasTexture(kCanvas);
  crate.colorSpace = THREE.SRGBColorSpace;
  crate.anisotropy = maxAnisotropy;

  // 5. Soft Radial Contact Shadow
  const [sCanvas, sCtx] = makeCanvas(128);
  const grad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.65)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(sCanvas);

  return { asphalt, concrete, metalPanel, crate, contactShadow };
}
