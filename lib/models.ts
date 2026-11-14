import * as THREE from 'three';
import {
  BiomePalette,
  EnemyType,
  MiniCharVariant,
  ObstacleSpec,
  groundHeightAt,
} from './levels';
import {KenneyTexturePack} from './particles';

export interface MiniCharRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  walkPhase: number;
}

/**
 * Generates a soft radial contact shadow texture procedurally.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.30)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a Kenney Mini-Characters style procedural face texture (eyes, brows, mouth/mask).
 */
function createMiniCharFaceTexture(
  role: 'hero' | MiniCharVariant
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const skinColor =
    role === 'zombie'
      ? '#7ab87a'
      : role === 'bandit'
      ? '#f2bfa0'
      : role === 'knight'
      ? '#f5cba7'
      : '#f7d1b0';

  ctx.fillStyle = skinColor;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle rosy cheeks (Kenney Mini-Characters signature style)
  if (role !== 'zombie') {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
    ctx.beginPath();
    ctx.arc(64, 155, 18, 0, Math.PI * 2);
    ctx.arc(192, 155, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bandana lower mask for bandit
  if (role === 'bandit') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 148, 256, 108);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(0, 148, 256, 10);
  }

  // Eyes
  ctx.fillStyle = role === 'zombie' ? '#fef08a' : '#1e1b18';
  ctx.beginPath();
  ctx.roundRect(72, 104, 24, 32, 10);
  ctx.roundRect(160, 104, 24, 32, 10);
  ctx.fill();

  // Eye highlights
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(80, 114, 5, 0, Math.PI * 2);
  ctx.arc(168, 114, 5, 0, Math.PI * 2);
  ctx.fill();

  // Expressive Eyebrows
  ctx.strokeStyle = role === 'zombie' ? '#365314' : '#3e2723';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (role === 'hero') {
    ctx.moveTo(68, 92);
    ctx.lineTo(98, 96);
    ctx.moveTo(188, 92);
    ctx.lineTo(158, 96);
  } else {
    // Determined/angry enemy brows
    ctx.moveTo(66, 88);
    ctx.lineTo(100, 98);
    ctx.moveTo(190, 88);
    ctx.lineTo(156, 98);
  }
  ctx.stroke();

  // Mouth if not masked
  if (role !== 'bandit') {
    ctx.strokeStyle = role === 'zombie' ? '#365314' : '#6d4c41';
    ctx.lineWidth = 7;
    ctx.beginPath();
    if (role === 'zombie') {
      ctx.moveTo(98, 172);
      ctx.lineTo(158, 172);
    } else {
      ctx.arc(128, 164, 18, 0.15 * Math.PI, 0.85 * Math.PI);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Helper to create a rounded-bevel boxy mesh matching Kenney's Mini-Characters proportions.
 */
function createRoundedBoxGeometry(
  w: number,
  h: number,
  d: number,
  bevel: number = 0.05
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hw = w / 2 - bevel;
  const hh = h / 2 - bevel;
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.05, d - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}

/**
 * Builds an articulated Kenney Mini-Character Rig (chibi proportions, articulated head, torso, arms, legs, headgear).
 */
export function buildKenneyMiniCharacter(
  role: 'hero' | MiniCharVariant,
  shadowTex: THREE.CanvasTexture
): MiniCharRig {
  const group = new THREE.Group();

  // Contact shadow at bottom-center (y = 0.03)
  const shadowGeo = new THREE.PlaneGeometry(2.1, 2.1);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.52,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.03;
  group.add(shadowMesh);

  // Palette per Kenney Mini-Characters archetype
  const palettes = {
    hero: {
      skin: 0xf7d1b0,
      shirt: 0x0284c7, // Vibrant Kenney blue tunic
      trim: 0xf59e0b, // Amber belt/collar
      pants: 0x1e293b,
      shoes: 0x451a03,
      hat: 0x0f172a,
    },
    bandit: {
      skin: 0xf2bfa0,
      shirt: 0xdc2626, // Crimson bandit shirt
      trim: 0x1e293b,
      pants: 0x27272a,
      shoes: 0x18181b,
      hat: 0x991b1b,
    },
    knight: {
      skin: 0xf5cba7,
      shirt: 0x94a3b8, // Brushed steel plate
      trim: 0xf59e0b,
      pants: 0x475569,
      shoes: 0x334155,
      hat: 0xcbd5e1,
    },
    soldier: {
      skin: 0xf7d1b0,
      shirt: 0xd97706, // Trooper amber-ochre uniform
      trim: 0x451a03,
      pants: 0x3f3f46,
      shoes: 0x1c1917,
      hat: 0xb45309,
    },
    zombie: {
      skin: 0x7ab87a, // Kenney zombie green
      shirt: 0x6d28d9, // Tattered purple tunic
      trim: 0x10b981,
      pants: 0x312e81,
      shoes: 0x1e1b4b,
      hat: 0x4c1d95,
    },
  };

  const pal = palettes[role];

  const skinMat = new THREE.MeshStandardMaterial({
    color: pal.skin,
    roughness: 0.65,
    metalness: 0.05,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: pal.shirt,
    roughness: role === 'knight' ? 0.28 : 0.6,
    metalness: role === 'knight' ? 0.8 : 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: pal.trim,
    roughness: 0.35,
    metalness: 0.55,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pal.pants,
    roughness: 0.75,
    metalness: 0.1,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: pal.shoes,
    roughness: 0.8,
    metalness: 0.1,
  });
  const hatMat = new THREE.MeshStandardMaterial({
    color: pal.hat,
    roughness: role === 'knight' ? 0.25 : 0.55,
    metalness: role === 'knight' ? 0.85 : 0.2,
  });

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // 1. Articulated Stubby Legs (Left & Right) - Pivoted at hip (y = 0.52)
  const legGeo = createRoundedBoxGeometry(0.24, 0.36, 0.26, 0.04);
  const bootGeo = createRoundedBoxGeometry(0.26, 0.18, 0.32, 0.04);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.18, 0.5, 0);
  const leftLegMesh = new THREE.Mesh(legGeo, pantsMat);
  leftLegMesh.position.y = -0.18;
  leftLegMesh.castShadow = true;
  const leftBootMesh = new THREE.Mesh(bootGeo, shoeMat);
  leftBootMesh.position.set(0, -0.38, 0.03);
  leftBootMesh.castShadow = true;
  leftLegPivot.add(leftLegMesh, leftBootMesh);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.18, 0.5, 0);
  const rightLegMesh = new THREE.Mesh(legGeo, pantsMat);
  rightLegMesh.position.y = -0.18;
  rightLegMesh.castShadow = true;
  const rightBootMesh = new THREE.Mesh(bootGeo, shoeMat);
  rightBootMesh.position.set(0, -0.38, 0.03);
  rightBootMesh.castShadow = true;
  rightLegPivot.add(rightLegMesh, rightBootMesh);

  bodyPivot.add(leftLegPivot, rightLegPivot);

  // 2. Chibi Blocky Torso & Belt (y = 0.5 to 1.15)
  const torsoGeo = createRoundedBoxGeometry(0.66, 0.62, 0.44, 0.06);
  const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat);
  torsoMesh.position.set(0, 0.82, 0);
  torsoMesh.castShadow = true;
  bodyPivot.add(torsoMesh);

  const beltGeo = createRoundedBoxGeometry(0.69, 0.14, 0.47, 0.03);
  const beltMesh = new THREE.Mesh(beltGeo, trimMat);
  beltMesh.position.set(0, 0.56, 0);
  bodyPivot.add(beltMesh);

  // 3. Articulated Stubby Arms & Rounded Hands (Pivoted at shoulder y = 1.05)
  const armGeo = createRoundedBoxGeometry(0.22, 0.42, 0.22, 0.05);
  const handGeo = new THREE.SphereGeometry(0.12, 10, 10);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.45, 1.04, 0);
  const leftArmMesh = new THREE.Mesh(armGeo, shirtMat);
  leftArmMesh.position.y = -0.18;
  leftArmMesh.castShadow = true;
  const leftHandMesh = new THREE.Mesh(handGeo, skinMat);
  leftHandMesh.position.y = -0.4;
  leftArmPivot.add(leftArmMesh, leftHandMesh);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.45, 1.04, 0);
  const rightArmMesh = new THREE.Mesh(armGeo, shirtMat);
  rightArmMesh.position.y = -0.18;
  rightArmMesh.castShadow = true;
  const rightHandMesh = new THREE.Mesh(handGeo, skinMat);
  rightHandMesh.position.y = -0.4;
  rightArmPivot.add(rightArmMesh, rightHandMesh);

  bodyPivot.add(leftArmPivot, rightArmPivot);

  // 4. Oversized Chibi Head (Kenney Mini-Characters signature proportion!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.16, 0);

  const headGeo = createRoundedBoxGeometry(0.68, 0.66, 0.64, 0.1);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.position.set(0, 0.34, 0);
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Face Decal Plane on Front of Head (note: Hero faces -Z, Enemies face +Z; we put face on +Z and flip hero head or put face according to role)
  const faceTex = createMiniCharFaceTexture(role);
  const facePlaneGeo = new THREE.PlaneGeometry(0.54, 0.52);
  const faceMat = new THREE.MeshBasicMaterial({
    map: faceTex,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const faceMesh = new THREE.Mesh(facePlaneGeo, faceMat);
  if (role === 'hero') {
    faceMesh.position.set(0, 0.34, -0.325);
    faceMesh.rotation.y = Math.PI;
  } else {
    faceMesh.position.set(0, 0.34, 0.325);
  }
  headPivot.add(faceMesh);

  // 5. Role-Specific Kenney Headgear & Accessories
  if (role === 'hero') {
    // Tactical Cap + Visor Goggles on Forehead
    const capCrownGeo = createRoundedBoxGeometry(0.72, 0.24, 0.68, 0.06);
    const capCrown = new THREE.Mesh(capCrownGeo, hatMat);
    capCrown.position.set(0, 0.64, 0);
    capCrown.castShadow = true;

    const brimGeo = createRoundedBoxGeometry(0.64, 0.08, 0.32, 0.03);
    const brim = new THREE.Mesh(brimGeo, trimMat);
    brim.position.set(0, 0.56, -0.4);
    headPivot.add(capCrown, brim);
  } else if (role === 'knight') {
    // Mini-Knight Helmet with Gold Plume Crest
    const helmTopGeo = createRoundedBoxGeometry(0.74, 0.34, 0.7, 0.07);
    const helmTop = new THREE.Mesh(helmTopGeo, hatMat);
    helmTop.position.set(0, 0.6, 0);
    helmTop.castShadow = true;

    const crestGeo = createRoundedBoxGeometry(0.14, 0.28, 0.58, 0.04);
    const crest = new THREE.Mesh(crestGeo, trimMat);
    crest.position.set(0, 0.82, 0);
    headPivot.add(helmTop, crest);
  } else if (role === 'bandit') {
    // Rogue Headband + Knot
    const bandGeo = createRoundedBoxGeometry(0.72, 0.16, 0.68, 0.04);
    const band = new THREE.Mesh(bandGeo, hatMat);
    band.position.set(0, 0.58, 0);
    headPivot.add(band);
  } else if (role === 'soldier') {
    // Rounded Dome Trooper Helmet
    const domeGeo = new THREE.SphereGeometry(0.4, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const dome = new THREE.Mesh(domeGeo, hatMat);
    dome.position.set(0, 0.48, 0);
    dome.scale.set(1.04, 1.0, 1.04);
    dome.castShadow = true;
    headPivot.add(dome);
  } else if (role === 'zombie') {
    // Spiky Zombie Hair Tuft
    const hairGeo = createRoundedBoxGeometry(0.56, 0.16, 0.52, 0.04);
    const hair = new THREE.Mesh(hairGeo, hatMat);
    hair.position.set(0, 0.68, 0);
    headPivot.add(hair);
  }

  bodyPivot.add(headPivot);

  return {
    group,
    bodyPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    walkPhase: Math.random() * Math.PI * 2,
  };
}

/**
 * Animates a Kenney Mini-Character's limbs (walk cycle when moving, subtle idle breathing when still).
 */
export function animateMiniCharacter(
  rig: MiniCharRig,
  isMoving: boolean,
  moveSpeed: number,
  dt: number,
  isHeroAiming: boolean = false
) {
  if (isMoving) {
    rig.walkPhase += dt * moveSpeed * 3.2;
    const swing = Math.sin(rig.walkPhase) * 0.68;
    const bounce = Math.abs(Math.cos(rig.walkPhase)) * 0.1;

    rig.leftLegPivot.rotation.x = swing;
    rig.rightLegPivot.rotation.x = -swing;

    rig.leftArmPivot.rotation.x = -swing * 0.8;
    if (!isHeroAiming) {
      rig.rightArmPivot.rotation.x = swing * 0.8;
    }

    rig.bodyPivot.position.y = bounce;
    rig.bodyPivot.rotation.z = Math.sin(rig.walkPhase) * 0.06;
    rig.headPivot.rotation.y = Math.sin(rig.walkPhase * 0.5) * 0.08;
  } else {
    // Smoothly settle back to idle pose
    rig.walkPhase += dt * 2.5;
    const damp = Math.min(1, dt * 10);
    rig.leftLegPivot.rotation.x = THREE.MathUtils.lerp(rig.leftLegPivot.rotation.x, 0, damp);
    rig.rightLegPivot.rotation.x = THREE.MathUtils.lerp(rig.rightLegPivot.rotation.x, 0, damp);
    rig.leftArmPivot.rotation.x = THREE.MathUtils.lerp(rig.leftArmPivot.rotation.x, 0, damp);
    if (!isHeroAiming) {
      rig.rightArmPivot.rotation.x = THREE.MathUtils.lerp(rig.rightArmPivot.rotation.x, 0, damp);
    }
    rig.bodyPivot.position.y = Math.sin(rig.walkPhase) * 0.025;
    rig.bodyPivot.rotation.z = THREE.MathUtils.lerp(rig.bodyPivot.rotation.z, 0, damp);
  }
}

/**
 * Generates a high-detail procedural terrain albedo texture with crisp tactical range markings.
 */
export function createTerrainTexture(
  biome: BiomePalette,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = biome.groundPrimary;
  ctx.fillRect(0, 0, 1024, 1024);

  // Stylized Kenney-esque clean tile & pebble speckles
  for (let i = 0; i < 4500; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.cos(i * 78.233) * 23421.631) % 1;
    const px = Math.abs(x) * 1024;
    const py = Math.abs(y) * 1024;
    const radius = 1 + (i % 4);
    ctx.fillStyle = i % 2 === 0 ? biome.groundSecondary : 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Clean tactical grid lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let g = 0; g <= 1024; g += step) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, 1024);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(1024, g);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Builds the Sculpted Sandboxed Terrain Mesh + Natural Outer Backdrop & Instanced Trees/Rocks.
 */
export function buildTerrainAndEnvironment(
  levelId: number,
  biome: BiomePalette,
  maxAnisotropy: number,
  shadowTex: THREE.CanvasTexture
): THREE.Group {
  const envGroup = new THREE.Group();

  const size = 96;
  const segments = 100;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cPrimary = new THREE.Color(biome.groundPrimary);
  const cSecondary = new THREE.Color(biome.groundSecondary);
  const cCliff = new THREE.Color(biome.cliffColor);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const vy = groundHeightAt(vx, vz, levelId);
    pos.setY(i, vy);

    const maxCoord = Math.max(Math.abs(vx), Math.abs(vz));
    if (maxCoord > 15.0) {
      const t = Math.min((maxCoord - 15.0) / 10, 1);
      tmpColor.lerpColors(cSecondary, cCliff, t);
    } else {
      const checker = ((Math.floor(vx * 0.5) + Math.floor(vz * 0.5)) & 1) * 0.12;
      tmpColor.lerpColors(cPrimary, cSecondary, checker);
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const groundTex = createTerrainTexture(biome, maxAnisotropy);
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.05,
  });

  const groundMesh = new THREE.Mesh(geo, groundMat);
  groundMesh.receiveShadow = true;
  envGroup.add(groundMesh);

  // Outer Instanced Boulders & Stylized Mini-Trees outside the Arena Walls
  const boulderGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const boulderMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.1,
  });
  const boulderCount = 56;
  const boulderInst = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderCount);
  boulderInst.castShadow = true;
  boulderInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const baseCliffColor = new THREE.Color(biome.cliffColor);

  for (let i = 0; i < boulderCount; i++) {
    const angle = (i / boulderCount) * Math.PI * 2 + levelId * 0.4;
    const radius = 19.5 + (i % 5) * 3.0;
    const bx = Math.cos(angle) * radius;
    const bz = Math.sin(angle) * radius;
    const by = groundHeightAt(bx, bz, levelId);

    const scaleBase = 1.1 + (i % 4) * 0.5;
    dummy.position.set(bx, by + scaleBase * 0.35, bz);
    dummy.rotation.set(i * 0.7, i * 1.3, 0);
    dummy.scale.set(scaleBase, scaleBase * 0.85, scaleBase);
    dummy.updateMatrix();
    boulderInst.setMatrixAt(i, dummy.matrix);

    const tint = baseCliffColor.clone().offsetHSL(0, 0, ((i % 5) - 2) * 0.03);
    boulderInst.setColorAt(i, tint);
  }
  boulderInst.instanceMatrix.needsUpdate = true;
  if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
  boulderInst.computeBoundingSphere();
  envGroup.add(boulderInst);

  // Instanced Stylized Trees outside the Arena Walls (48 instances)
  const treeCount = 48;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.4, 7);
  trunkGeo.translate(0, 0.7, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4033,
    roughness: 0.9,
  });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);

  const canopyGeo = new THREE.ConeGeometry(1.15, 2.5, 8);
  canopyGeo.translate(0, 2.2, 0);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.75,
  });
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  canopyInst.castShadow = true;
  trunkInst.castShadow = true;

  const baseFoliage = new THREE.Color(biome.foliageColor);
  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2 + 0.2;
    const radius = 17.8 + (i % 4) * 3.5;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    const ty = groundHeightAt(tx, tz, levelId);

    const s = 0.88 + (i % 5) * 0.07;
    dummy.position.set(tx, ty, tz);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();

    trunkInst.setMatrixAt(i, dummy.matrix);
    canopyInst.setMatrixAt(i, dummy.matrix);

    const fTint = baseFoliage.clone().offsetHSL(0, 0, ((i % 4) - 1.5) * 0.04);
    canopyInst.setColorAt(i, fTint);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();

  envGroup.add(trunkInst, canopyInst);
  void shadowTex;

  return envGroup;
}

/**
 * Builds the Hero Marksman using the Kenney Mini-Character Rig + Vector Recall Blaster.
 */
export function createShooterModel(shadowTex: THREE.CanvasTexture): {
  group: THREE.Group;
  rig: MiniCharRig;
  chamberRingMat: THREE.MeshStandardMaterial;
  muzzlePoint: THREE.Object3D;
} {
  const rig = buildKenneyMiniCharacter('hero', shadowTex);
  const {group} = rig;

  // Raise right arm forward to aim the Vector Recall Blaster (-Z direction)
  rig.rightArmPivot.rotation.x = Math.PI / 2;

  // Chamber Status Ring on Backpack
  const chamberRingMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.3,
    roughness: 0.2,
    metalness: 0.5,
  });
  const statusRingGeo = new THREE.TorusGeometry(0.2, 0.045, 10, 24);
  const statusRing = new THREE.Mesh(statusRingGeo, chamberRingMat);
  statusRing.position.set(0, 0.86, 0.28);
  rig.bodyPivot.add(statusRing);

  // Lathe-Turned Vector Recall Rifle mounted to the Hero's group
  const barrelPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.1, 0.0),
    new THREE.Vector2(0.1, 0.45),
    new THREE.Vector2(0.07, 0.5),
    new THREE.Vector2(0.07, 1.25),
    new THREE.Vector2(0.12, 1.3),
    new THREE.Vector2(0.08, 1.45),
    new THREE.Vector2(0.0, 1.45),
  ];
  const rifleGeo = new THREE.LatheGeometry(barrelPoints, 12);
  rifleGeo.rotateX(-Math.PI / 2); // Point along -Z
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.75,
  });
  const rifle = new THREE.Mesh(rifleGeo, gunMat);
  rifle.position.set(0.45, 1.02, -0.2);
  rifle.castShadow = true;
  group.add(rifle);

  const catcherGeo = new THREE.TorusGeometry(0.13, 0.03, 8, 20);
  const catcher = new THREE.Mesh(catcherGeo, chamberRingMat);
  catcher.position.set(0.45, 1.02, -1.62);
  group.add(catcher);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0.45, 1.02, -1.7);
  group.add(muzzlePoint);

  return {group, rig, chamberRingMat, muzzlePoint};
}

/**
 * Builds the Redesigned Single Kinetic Bullet ("Vector-Star Chrono Interceptor")
 * as a 9-part composite mechanical & Kenney Particle Pack hybrid THREE.Group.
 */
export function createBulletModel(
  shadowTex: THREE.CanvasTexture,
  particlePack: KenneyTexturePack
): {
  group: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  coreCrystal: THREE.Mesh;
  finsMesh: THREE.Group;
  gyroRing1: THREE.Mesh;
  gyroRing2: THREE.Mesh;
  plumeGroup: THREE.Group;
  plumeMat: THREE.MeshBasicMaterial;
  flareSpriteMat: THREE.SpriteMaterial;
  chronoRingMesh: THREE.Mesh;
  chronoTwirlMesh: THREE.Mesh;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();

  // Materials
  const obsidianHullMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.28,
    metalness: 0.88,
  });
  const chromeGoldMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.14,
    metalness: 0.95,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.6,
    roughness: 0.15,
    metalness: 0.25,
  });

  // Part 1: Lathe-turned Stepped Ballistic Ogive Warhead Tip (pointing forward along +Z in lookAt space)
  // Note: Object3D.lookAt() aligns the object's +Z axis toward the target point!
  const tipPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.2, 0.05),
    new THREE.Vector2(0.24, 0.22),
    new THREE.Vector2(0.16, 0.26),
    new THREE.Vector2(0.19, 0.52),
    new THREE.Vector2(0.09, 0.78),
    new THREE.Vector2(0.0, 0.95),
  ];
  const tipGeo = new THREE.LatheGeometry(tipPoints, 20);
  tipGeo.rotateX(Math.PI / 2); // Align tip toward +Z (lookAt forward direction)
  tipGeo.translate(0, 0, 0.15);
  const tipMesh = new THREE.Mesh(tipGeo, chromeGoldMat);
  group.add(tipMesh);

  // Part 2: 3 Radial Armored Sabot Shrouds framing the open reactor bay
  const shroudGroup = new THREE.Group();
  const shroudGeo = createRoundedBoxGeometry(0.11, 0.14, 0.58, 0.025);
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3;
    const shroud = new THREE.Mesh(shroudGeo, obsidianHullMat);
    shroud.position.set(Math.cos(angle) * 0.24, Math.sin(angle) * 0.24, -0.05);
    shroud.rotation.z = angle;
    shroudGroup.add(shroud);
  }
  group.add(shroudGroup);

  // Part 3: Suspended Crystalline Plasma Core (Octahedron spinning inside the sabot bay)
  const crystalGeo = new THREE.OctahedronGeometry(0.22, 0);
  const coreCrystal = new THREE.Mesh(crystalGeo, coreMat);
  coreCrystal.position.set(0, 0, -0.02);
  group.add(coreCrystal);

  // Part 4: Dual Counter-Rotating Gyroscopic Flux Rings around the core
  const gyroGeo1 = new THREE.TorusGeometry(0.34, 0.032, 10, 28);
  const gyroRing1 = new THREE.Mesh(gyroGeo1, coreMat);
  gyroRing1.position.set(0, 0, -0.02);
  group.add(gyroRing1);

  const gyroGeo2 = new THREE.TorusGeometry(0.42, 0.024, 10, 28);
  const gyroRing2 = new THREE.Mesh(gyroGeo2, chromeGoldMat);
  gyroRing2.position.set(0, 0, -0.02);
  gyroRing2.rotation.x = Math.PI / 2;
  group.add(gyroRing2);

  // Part 5: 4 Swept Vector-Control Wing Blades
  const finsMesh = new THREE.Group();
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(0.46, -0.18);
  wingShape.lineTo(0.42, -0.34);
  wingShape.lineTo(0.08, -0.22);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelSize: 0.012,
    bevelThickness: 0.012,
  });
  wingGeo.center();

  for (let w = 0; w < 4; w++) {
    const wPivot = new THREE.Group();
    wPivot.rotation.z = (w * Math.PI) / 2;
    const blade = new THREE.Mesh(wingGeo, w % 2 === 0 ? coreMat : obsidianHullMat);
    blade.rotation.y = Math.PI / 2;
    blade.position.set(0.28, 0, -0.22);
    wPivot.add(blade);
    finsMesh.add(wPivot);
  }
  group.add(finsMesh);

  // Part 6: Fluted Venturi Thruster Nozzle at the rear (-Z)
  const nozzlePoints = [
    new THREE.Vector2(0.12, 0.0),
    new THREE.Vector2(0.22, 0.08),
    new THREE.Vector2(0.18, 0.25),
    new THREE.Vector2(0.26, 0.36),
  ];
  const nozzleGeo = new THREE.LatheGeometry(nozzlePoints, 16);
  nozzleGeo.rotateX(-Math.PI / 2);
  nozzleGeo.translate(0, 0, -0.26);
  const nozzleMesh = new THREE.Mesh(nozzleGeo, obsidianHullMat);
  group.add(nozzleMesh);

  // Part 7: Kenney Particle Pack 'flare_01' Additive Core Glow Billboard Sprite
  const flareSpriteMat = new THREE.SpriteMaterial({
    map: particlePack.flare_01,
    color: 0xfbbf24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.95,
  });
  const flareSprite = new THREE.Sprite(flareSpriteMat);
  flareSprite.scale.set(1.55, 1.55, 1);
  flareSprite.position.set(0, 0, 0.02);
  group.add(flareSprite);

  // Part 8: Kenney Particle Pack 'muzzle_02' Crossed Afterburner Jet Plume
  const plumeGroup = new THREE.Group();
  const plumeGeo = new THREE.PlaneGeometry(0.75, 1.45);
  plumeGeo.rotateX(Math.PI / 2);
  plumeGeo.translate(0, 0, -0.95);
  const plumeMat = new THREE.MeshBasicMaterial({
    map: particlePack.muzzle_02,
    color: 0xf59e0b,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    side: THREE.DoubleSide,
    opacity: 0.92,
  });
  const plumePlane1 = new THREE.Mesh(plumeGeo, plumeMat);
  const plumePlane2 = new THREE.Mesh(plumeGeo, plumeMat);
  plumePlane2.rotation.z = Math.PI / 2;
  plumeGroup.add(plumePlane1, plumePlane2);
  group.add(plumeGroup);

  // Part 9: Kenney Particle Pack 'magic_05' & 'twirl_02' Counter-Rotating Chrono Freeze Halos
  const chronoGeo = new THREE.PlaneGeometry(2.6, 2.6);
  chronoGeo.rotateX(-Math.PI / 2);
  const chronoMat = new THREE.MeshBasicMaterial({
    map: particlePack.magic_05,
    color: 0x38bdf8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    side: THREE.DoubleSide,
    opacity: 0.95,
  });
  const chronoRingMesh = new THREE.Mesh(chronoGeo, chronoMat);
  chronoRingMesh.visible = false;
  group.add(chronoRingMesh);

  const twirlGeo = new THREE.PlaneGeometry(2.1, 2.1);
  twirlGeo.rotateX(-Math.PI / 2);
  const twirlMat = new THREE.MeshBasicMaterial({
    map: particlePack.twirl_02,
    color: 0x7dd3fc,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    side: THREE.DoubleSide,
    opacity: 0.75,
  });
  const chronoTwirlMesh = new THREE.Mesh(twirlGeo, twirlMat);
  chronoTwirlMesh.position.y = 0.02;
  chronoTwirlMesh.visible = false;
  group.add(chronoTwirlMesh);

  // Ground Contact Shadow & Dynamic Point Light
  const shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.48,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = -0.98;
  group.add(shadowMesh);

  const light = new THREE.PointLight(0xf59e0b, 4.2, 8.5, 2);
  light.position.set(0, 0.25, 0);
  group.add(light);

  return {
    group,
    coreMat,
    coreCrystal,
    finsMesh,
    gyroRing1,
    gyroRing2,
    plumeGroup,
    plumeMat,
    flareSpriteMat,
    chronoRingMesh,
    chronoTwirlMesh,
    light,
  };
}

/**
 * Builds a Mobile Kenney Mini-Character Enemy Unit (Bandit, Shielded Knight, Trooper Soldier, or Zombie Conduit).
 */
export function createEnemyModel(
  type: EnemyType,
  variant: MiniCharVariant,
  shadowTex: THREE.CanvasTexture
): {
  group: THREE.Group;
  rig: MiniCharRig;
  eyeMat: THREE.MeshStandardMaterial;
  shieldMesh?: THREE.Mesh;
} {
  const rig = buildKenneyMiniCharacter(variant, shadowTex);
  const {group} = rig;

  const eyeMat = new THREE.MeshStandardMaterial({
    color: type === 'conduit' ? 0xa855f7 : 0xef4444,
    emissive: type === 'conduit' ? 0x9333ea : 0xef4444,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // Overhead role indicator / conduit halo
  const haloGeo = new THREE.RingGeometry(0.65, 0.78, 24);
  haloGeo.rotateX(-Math.PI / 2);
  const haloMesh = new THREE.Mesh(haloGeo, eyeMat);
  haloMesh.position.y = 0.05;
  group.add(haloMesh);

  let shieldMesh: THREE.Mesh | undefined;

  if (type === 'aegis') {
    // Heavy Curved Front Knight Shield facing +Z local
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(-0.88, -0.78);
    shieldShape.lineTo(0.88, -0.78);
    shieldShape.lineTo(0.96, 0.58);
    shieldShape.lineTo(0, 0.85);
    shieldShape.lineTo(-0.96, 0.58);
    shieldShape.closePath();

    const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    shieldGeo.center();

    const shieldMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.18,
      metalness: 0.88,
    });
    shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
    shieldMesh.position.set(0, 0.98, 0.82); // Positioned in front (+Z)
    shieldMesh.castShadow = true;
    group.add(shieldMesh);
  } else if (type === 'conduit') {
    // Orbiting necro-conduit energy ring for Zombie Conduit
    const ringGeo = new THREE.TorusGeometry(0.68, 0.05, 8, 24);
    const ringMesh = new THREE.Mesh(ringGeo, eyeMat);
    ringMesh.position.set(0, 1.15, 0);
    ringMesh.rotation.x = Math.PI / 3;
    group.add(ringMesh);
  } else {
    // Handheld Mini-Blaster / Weapon prop on right hand for Bandit & Soldier
    const wepGeo = createRoundedBoxGeometry(0.14, 0.18, 0.52, 0.03);
    const wepMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.7,
    });
    const wep = new THREE.Mesh(wepGeo, wepMat);
    wep.position.set(0, -0.38, 0.25);
    rig.rightArmPivot.add(wep);
    rig.rightArmPivot.rotation.x = -0.45;
  }

  return {group, rig, eyeMat, shieldMesh};
}

/**
 * Builds an Arena Perimeter Ricochet Wall, Interior Monolith, Deflector Prism, or Explosive Barrel.
 */
export function createObstacleModel(
  spec: ObstacleSpec,
  biome: BiomePalette,
  shadowTex: THREE.CanvasTexture
): THREE.Group {
  const group = new THREE.Group();

  // Contact shadow
  const shadowGeo = new THREE.PlaneGeometry(spec.width * 1.25, spec.depth * 1.25);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.45,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.03;
  group.add(shadowMesh);

  if (spec.type === 'arena_wall') {
    // Fortified Ricochet Perimeter Wall with glowing kinetic bumper rail at bullet height (y = 1.05)
    const wallMat = new THREE.MeshStandardMaterial({
      color: biome.wallColor,
      roughness: 0.55,
      metalness: 0.35,
    });
    const plinthMat = new THREE.MeshStandardMaterial({
      color: biome.cliffColor,
      roughness: 0.75,
      metalness: 0.2,
    });
    const bumperMat = new THREE.MeshStandardMaterial({
      color: biome.wallTrimColor,
      emissive: biome.wallTrimColor,
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.8,
    });

    const baseGeo = new THREE.BoxGeometry(spec.width * 1.02, 0.4, spec.depth * 1.08);
    baseGeo.translate(0, 0.2, 0);
    const base = new THREE.Mesh(baseGeo, plinthMat);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const coreGeo = new THREE.BoxGeometry(spec.width, spec.height - 0.4, spec.depth);
    coreGeo.translate(0, (spec.height - 0.4) / 2 + 0.4, 0);
    const core = new THREE.Mesh(coreGeo, wallMat);
    core.castShadow = true;
    core.receiveShadow = true;
    group.add(core);

    // Kinetic Ricochet Bumper Strip at bullet altitude
    const bumperGeo = new THREE.BoxGeometry(spec.width * 1.01, 0.22, spec.depth * 1.06);
    const bumper = new THREE.Mesh(bumperGeo, bumperMat);
    bumper.position.y = 1.05;
    group.add(bumper);
  } else if (spec.type === 'barrel') {
    const points = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.58, 0),
      new THREE.Vector2(0.62, 0.3),
      new THREE.Vector2(0.56, 0.35),
      new THREE.Vector2(0.62, 0.9),
      new THREE.Vector2(0.62, 1.45),
      new THREE.Vector2(0.45, 1.68),
      new THREE.Vector2(0, 1.68),
    ];
    const bodyGeo = new THREE.LatheGeometry(points, 16);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.35,
      metalness: 0.65,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const glowRingGeo = new THREE.TorusGeometry(0.61, 0.055, 8, 24);
    glowRingGeo.rotateX(Math.PI / 2);
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const ring1 = new THREE.Mesh(glowRingGeo, glowMat);
    ring1.position.y = 0.62;
    const ring2 = new THREE.Mesh(glowRingGeo, glowMat);
    ring2.position.y = 1.18;
    group.add(ring1, ring2);
  } else if (spec.type === 'deflector') {
    const baseGeo = new THREE.CylinderGeometry(spec.width * 0.55, spec.width * 0.65, 0.35, 6);
    baseGeo.translate(0, 0.175, 0);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.7,
      metalness: 0.4,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.castShadow = true;
    group.add(base);

    const prismGeo = new THREE.BoxGeometry(spec.width * 0.85, spec.height - 0.35, spec.depth * 0.28);
    prismGeo.translate(0, (spec.height - 0.35) / 2 + 0.35, 0);
    const prismMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      roughness: 0.12,
      metalness: 0.92,
    });
    const prism = new THREE.Mesh(prismGeo, prismMat);
    prism.castShadow = true;
    group.add(prism);

    const capGeo = new THREE.BoxGeometry(spec.width * 0.92, 0.18, spec.depth * 0.36);
    const cap = new THREE.Mesh(capGeo, baseMat);
    cap.position.y = spec.height;
    group.add(cap);
  } else {
    // Interior Ricochet Monolith Wall
    const wallMat = new THREE.MeshStandardMaterial({
      color: biome.cliffColor,
      roughness: 0.7,
      metalness: 0.22,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: biome.wallTrimColor,
      emissive: biome.wallTrimColor,
      emissiveIntensity: 0.4,
      roughness: 0.3,
      metalness: 0.75,
    });

    const baseGeo = new THREE.BoxGeometry(spec.width * 1.06, 0.4, spec.depth * 1.08);
    baseGeo.translate(0, 0.2, 0);
    const base = new THREE.Mesh(baseGeo, wallMat);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const coreGeo = new THREE.BoxGeometry(spec.width, spec.height - 0.4, spec.depth);
    coreGeo.translate(0, (spec.height - 0.4) / 2 + 0.4, 0);
    const core = new THREE.Mesh(coreGeo, wallMat);
    core.castShadow = true;
    core.receiveShadow = true;
    group.add(core);

    const bandGeo = new THREE.BoxGeometry(spec.width * 1.04, 0.2, spec.depth * 1.04);
    const band = new THREE.Mesh(bandGeo, trimMat);
    band.position.y = 1.05;
    group.add(band);
  }

  return group;
}
