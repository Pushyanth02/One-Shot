import * as THREE from 'three';

export type KenneySpriteName =
  | 'flare_01'
  | 'star_07'
  | 'spark_05'
  | 'circle_03'
  | 'magic_05'
  | 'twirl_02'
  | 'smoke_04'
  | 'muzzle_02'
  | 'slash_02'
  | 'trace_01'
  | 'scorch_01';

export type KenneyTexturePack = Record<KenneySpriteName, THREE.CanvasTexture>;

/**
 * Generates high-resolution procedural CanvasTextures matching the iconic sprites
 * from Kenney's Particle Pack (https://kenney.nl/assets/particle-pack).
 * All sprites are authored in white with smooth alpha channels so they can be
 * tinted to any color via Material.color and used with AdditiveBlending or NormalBlending.
 */
export function createKenneyParticlePack(): KenneyTexturePack {
  const makeTex = (drawFn: (ctx: CanvasRenderingContext2D, s: number) => void) => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);
    drawFn(ctx, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  // 1. flare_01: Intense radial core + 4-point tapered lens flare spikes
  const flare_01 = makeTex((ctx, s) => {
    const cx = s / 2;
    const cy = s / 2;
    const rad = ctx.createRadialGradient(cx, cy, 2, cx, cy, s * 0.48);
    rad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    rad.addColorStop(0.22, 'rgba(255, 255, 255, 0.85)');
    rad.addColorStop(0.55, 'rgba(255, 255, 255, 0.22)');
    rad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, s, s);

    // Cross flare spikes
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 4);
      const len = i % 2 === 0 ? s * 0.48 : s * 0.3;
      const wid = i % 2 === 0 ? 14 : 8;
      const grad = ctx.createLinearGradient(0, -len, 0, len);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.95)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, wid, len, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

  // 2. star_07: Crisp 4-point curved diamond star with glowing center
  const star_07 = makeTex((ctx, s) => {
    const cx = s / 2;
    const cy = s / 2;
    const r = s * 0.45;

    const bg = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    bg.addColorStop(0, 'rgba(255,255,255,1)');
    bg.addColorStop(0.4, 'rgba(255,255,255,0.35)');
    bg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, s, s);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.quadraticCurveTo(cx + 14, cy - 14, cx + r, cy);
    ctx.quadraticCurveTo(cx + 14, cy + 14, cx, cy + r);
    ctx.quadraticCurveTo(cx - 14, cy + 14, cx - r, cy);
    ctx.quadraticCurveTo(cx - 14, cy - 14, cx, cy - r);
    ctx.closePath();
    ctx.fill();
  });

  // 3. spark_05: Branched electric/kinetic spark cluster
  const spark_05 = makeTex((ctx, s) => {
    const cx = s / 2;
    const cy = s / 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const branches = [
      [
        [cx - 85, cy + 20],
        [cx - 35, cy - 15],
        [cx + 10, cy + 12],
        [cx + 55, cy - 28],
        [cx + 95, cy - 5],
      ],
      [
        [cx - 35, cy - 15],
        [cx - 10, cy - 65],
        [cx + 25, cy - 82],
      ],
      [
        [cx + 10, cy + 12],
        [cx + 32, cy + 68],
      ],
    ];

    // Outer glow pass
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    branches.forEach((pts) => {
      ctx.beginPath();
      pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
    });

    // Core hot pass
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
    branches.forEach((pts) => {
      ctx.beginPath();
      pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();
    });
  });

  // 4. circle_03: Crisp shockwave ring with soft inner gradient
  const circle_03 = makeTex((ctx, s) => {
    const cx = s / 2;
    const cy = s / 2;
    const grad = ctx.createRadialGradient(cx, cy, s * 0.15, cx, cy, s * 0.47);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.0)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.12)');
    grad.addColorStop(0.84, 'rgba(255, 255, 255, 0.95)');
    grad.addColorStop(0.92, 'rgba(255, 255, 255, 0.7)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.48, 0, Math.PI * 2);
    ctx.fill();
  });

  // 5. magic_05: Geometric Chrono-Rune Ring with notched segments & outer halo
  const magic_05 = makeTex((ctx, s) => {
    const cx = s / 2;
    const cy = s / 2;
    ctx.save();
    ctx.translate(cx, cy);

    // Outer double rings
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.44, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.36, 0, Math.PI * 2);
    ctx.stroke();

    // 12 radial chrono ticks & 4 diamond nodes
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 6);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,1)' : 'rgba(255,255,255,0.75)';
      if (i % 3 === 0) {
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.48);
        ctx.lineTo(10, -s * 0.4);
        ctx.lineTo(0, -s * 0.32);
        ctx.lineTo(-10, -s * 0.4);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-2.5, -s * 0.44, 5, 18);
      }
      ctx.restore();
    }
    ctx.restore();
  });

  // 6. twirl_02: Swirling vortex spiral arms
  const twirl_02 = makeTex((ctx, s) => {
    const cx = s / 2;
    const cy = s / 2;
    ctx.save();
    ctx.translate(cx, cy);

    for (let arm = 0; arm < 3; arm++) {
      ctx.save();
      ctx.rotate((arm * Math.PI * 2) / 3);
      ctx.beginPath();
      for (let t = 0; t <= 60; t++) {
        const frac = t / 60;
        const angle = frac * Math.PI * 1.65;
        const rad = frac * s * 0.45;
        const x = Math.cos(angle) * rad;
        const y = Math.sin(angle) * rad;
        if (t === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  });

  // 7. smoke_04: Soft multi-lobe volumetric cloud puff
  const smoke_04 = makeTex((ctx, s) => {
    const cx = s / 2;
    const cy = s / 2;
    const lobes = [
      {x: cx, y: cy, r: s * 0.36, a: 0.65},
      {x: cx - 28, y: cy - 18, r: s * 0.28, a: 0.5},
      {x: cx + 30, y: cy - 14, r: s * 0.26, a: 0.5},
      {x: cx - 20, y: cy + 26, r: s * 0.27, a: 0.45},
      {x: cx + 24, y: cy + 22, r: s * 0.28, a: 0.48},
    ];
    lobes.forEach((l) => {
      const g = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, l.r);
      g.addColorStop(0, `rgba(255, 255, 255, ${l.a})`);
      g.addColorStop(0.6, `rgba(255, 255, 255, ${l.a * 0.45})`);
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  // 8. muzzle_02: Directional high-energy thruster/muzzle flame cone
  const muzzle_02 = makeTex((ctx, s) => {
    const cx = s / 2;
    const grad = ctx.createLinearGradient(cx, 16, cx, s - 16);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.8, 'rgba(255, 255, 255, 0.25)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, 12);
    ctx.quadraticCurveTo(cx + 68, s * 0.35, cx + 22, s - 14);
    ctx.lineTo(cx, s - 4);
    ctx.lineTo(cx - 22, s - 14);
    ctx.quadraticCurveTo(cx - 68, s * 0.35, cx, 12);
    ctx.closePath();
    ctx.fill();
  });

  // 9. slash_02: Dynamic crescent blade / vector redirect arc
  const slash_02 = makeTex((ctx, s) => {
    const cx = s / 2;
    const cy = s / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.44, -Math.PI * 0.65, Math.PI * 0.65, false);
    ctx.arc(-18, 0, s * 0.38, Math.PI * 0.58, -Math.PI * 0.58, true);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  // 10. trace_01: Tapered high-velocity kinetic laser/spark streak
  const trace_01 = makeTex((ctx, s) => {
    const cx = s / 2;
    const cy = s / 2;
    const grad = ctx.createLinearGradient(12, cy, s - 12, cy);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.0)');
    grad.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, s * 0.45, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // 11. scorch_01: Multi-ray blast scorch decal for barrel explosions
  const scorch_01 = makeTex((ctx, s) => {
    const cx = s / 2;
    const cy = s / 2;
    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, s * 0.46);
    grad.addColorStop(0, 'rgba(20, 20, 25, 0.92)');
    grad.addColorStop(0.5, 'rgba(30, 30, 38, 0.65)');
    grad.addColorStop(0.85, 'rgba(40, 40, 48, 0.2)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.46, 0, Math.PI * 2);
    ctx.fill();
  });

  return {
    flare_01,
    star_07,
    spark_05,
    circle_03,
    magic_05,
    twirl_02,
    smoke_04,
    muzzle_02,
    slash_02,
    trace_01,
    scorch_01,
  };
}
