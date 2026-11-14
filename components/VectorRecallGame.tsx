'use client';

import React, {useEffect, useRef, useState, useCallback} from 'react';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {
  Volume2,
  VolumeX,
  RotateCcw,
  Pause,
  Play,
  ChevronDown,
  ChevronUp,
  Crosshair,
  CornerUpLeft,
  Compass,
  Clock,
  ShieldAlert,
  Layers,
  PlusCircle,
} from 'lucide-react';
import {
  LEVELS,
  LevelConfig,
  EnemySpec,
  ObstacleSpec,
  groundHeightAt,
} from '@/lib/levels';
import {
  MiniCharRig,
  createContactShadowTexture,
  buildTerrainAndEnvironment,
  createShooterModel,
  createBulletModel,
  createEnemyModel,
  createObstacleModel,
  animateMiniCharacter,
} from '@/lib/models';
import {createKenneyParticlePack, KenneySpriteName} from '@/lib/particles';
import {sound} from '@/lib/audio';

export type GameScreenState = 'title' | 'playing' | 'paused' | 'victory' | 'campaign_complete';
export type BulletState = 'CHAMBERED' | 'IN_FLIGHT' | 'TIME_STOPPED' | 'RECALLING' | 'RELOADING';
export type CameraPreset = 'tactical' | 'follow_bullet' | 'overhead';
export type SandboxSpawnTool = 'none' | 'sentinel' | 'aegis' | 'barrel' | 'deflector';

interface RuntimeEnemy {
  spec: EnemySpec;
  alive: boolean;
  group: THREE.Group;
  rig: MiniCharRig;
  eyeMat: THREE.MeshStandardMaterial;
  shieldMesh?: THREE.Mesh;
  waypointIdx: number;
  waypoints: Array<{x: number; z: number}>;
  conduitDisableTimer: number;
  stepDustTimer: number;
}

interface RuntimeObstacle {
  spec: ObstacleSpec;
  active: boolean;
  group: THREE.Group;
}

interface KenneySpriteParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vel: THREE.Vector3;
  rotSpeed: number;
  startScale: number;
  endScale: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface KenneyGroundWave {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  startScale: number;
  endScale: number;
  rotSpeed: number;
  life: number;
  maxLife: number;
}

// Pre-allocated scratch math helpers outside the render loop (Zero GC)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _rayPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.05);
const _ndcMouse = new THREE.Vector2();

export default function VectorRecallGame() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  // React HUD states
  const [screenState, setScreenState] = useState<GameScreenState>('title');
  const [levelIdx, setLevelIdx] = useState<number>(0);
  const [bulletState, setBulletState] = useState<BulletState>('CHAMBERED');
  const [timeStopped, setTimeStopped] = useState<boolean>(false);
  const [reloadProgress, setReloadProgress] = useState<number>(100);
  const [enemiesRemaining, setEnemiesRemaining] = useState<number>(4);
  const [totalEnemies, setTotalEnemies] = useState<number>(4);
  const [shotsFired, setShotsFired] = useState<number>(0);
  const [redirectsUsed, setRedirectsUsed] = useState<number>(0);
  const [ricochetsUsed, setRicochetsUsed] = useState<number>(0);
  const [comboCount, setComboCount] = useState<number>(0);
  const [bestCombo, setBestCombo] = useState<number>(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('tactical');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [sandboxTool, setSandboxTool] = useState<SandboxSpawnTool>('none');
  const [statusBanner, setStatusBanner] = useState<string>(
    'CLICK TO FIRE SINGLE BULLET · PRESS SPACE OR RIGHT-CLICK MID-FLIGHT TO STOP TIME & REDIRECT'
  );

  // Mutable simulation state stored in ref so React HUD updates never tear down WebGL
  const simRef = useRef<{
    screen: GameScreenState;
    levelIndex: number;
    bulletState: BulletState;
    timeStopped: boolean;
    bulletPos: THREE.Vector3;
    bulletVel: THREE.Vector3;
    bulletSpeed: number;
    reloadTimer: number;
    reloadDuration: number;
    playerPos: THREE.Vector3;
    playerAngle: number;
    aimWorldPos: THREE.Vector3;
    shotsFired: number;
    redirectsUsed: number;
    ricochetsUsed: number;
    currentFlightCombo: number;
    bestCombo: number;
    cameraPreset: CameraPreset;
    cameraShake: number;
    hitstopTimer: number;
    bulletTrailEmitTimer: number;
    heroDustTimer: number;
    sandboxTool: SandboxSpawnTool;
    keysHeld: Record<string, boolean>;
    trailPositions: THREE.Vector3[];
    loadLevelFn?: (idx: number) => void;
    triggerActionFn?: (action: 'fire_or_redirect' | 'toggle_timestop' | 'reverse') => void;
  }>({
    screen: 'title',
    levelIndex: 0,
    bulletState: 'CHAMBERED',
    timeStopped: false,
    bulletPos: new THREE.Vector3(0, 1.05, 10),
    bulletVel: new THREE.Vector3(0, 0, -1),
    bulletSpeed: 22.5,
    reloadTimer: 0,
    reloadDuration: 0.32,
    playerPos: new THREE.Vector3(0, 0, 10.5),
    playerAngle: 0,
    aimWorldPos: new THREE.Vector3(0, 1.05, 0),
    shotsFired: 0,
    redirectsUsed: 0,
    ricochetsUsed: 0,
    currentFlightCombo: 0,
    bestCombo: 0,
    cameraPreset: 'tactical',
    cameraShake: 0,
    hitstopTimer: 0,
    bulletTrailEmitTimer: 0,
    heroDustTimer: 0,
    sandboxTool: 'none',
    keysHeld: {},
    trailPositions: [],
  });

  useEffect(() => {
    simRef.current.screen = screenState;
  }, [screenState]);

  useEffect(() => {
    simRef.current.cameraPreset = cameraPreset;
  }, [cameraPreset]);

  useEffect(() => {
    simRef.current.sandboxTool = sandboxTool;
  }, [sandboxTool]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      sound.muted = next;
      return next;
    });
  }, []);

  const handleSelectLevel = useCallback((idx: number) => {
    setLevelIdx(idx);
    setScreenState('playing');
    simRef.current.screen = 'playing';
    simRef.current.loadLevelFn?.(idx);
  }, []);

  const handleResetLevel = useCallback(() => {
    setScreenState('playing');
    simRef.current.screen = 'playing';
    simRef.current.loadLevelFn?.(simRef.current.levelIndex);
  }, []);

  const handleNextLevel = useCallback(() => {
    const nextIdx = simRef.current.levelIndex + 1;
    if (nextIdx < LEVELS.length) {
      handleSelectLevel(nextIdx);
    } else {
      setScreenState('campaign_complete');
      simRef.current.screen = 'campaign_complete';
    }
  }, [handleSelectLevel]);

  // Main Three.js WebGL initialization & 60fps loop
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    // 1. Software WebGL detection from GPU renderer string
    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#19141b');
    scene.fog = new THREE.FogExp2('#19141b', 0.016);

    // 2. Studio Environment Map via RoomEnvironment + PMREMGenerator
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      50,
      window.innerWidth / window.innerHeight,
      0.1,
      160
    );
    camera.position.set(0, 23, 21);
    camera.lookAt(0, 0, 0);

    // 3. Balanced 3-Point Studio & Outdoor Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x8bb4db, 0x593825, 0.9);
    hemiLight.position.set(0, 40, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffcf96, 2.2);
    keyLight.position.set(18, 28, 16);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    const d = 22;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 75;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rimLight.position.set(-16, 14, -20);
    scene.add(rimLight);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const shadowTex = createContactShadowTexture();
    const particlePack = createKenneyParticlePack();

    // Persistent Scene Actors (Kenney Mini-Character Hero + Redesigned Vector-Star Bullet)
    const shooter = createShooterModel(shadowTex);
    scene.add(shooter.group);

    const bullet = createBulletModel(shadowTex, particlePack);
    bullet.group.visible = false;
    scene.add(bullet.group);

    // Aim Reticle on Terrain using Kenney 'magic_05' & 'circle_03' textures!
    const reticleGroup = new THREE.Group();
    const outerRetGeo = new THREE.PlaneGeometry(1.9, 1.9);
    outerRetGeo.rotateX(-Math.PI / 2);
    const outerRetMat = new THREE.MeshBasicMaterial({
      map: particlePack.magic_05,
      color: 0xf59e0b,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const innerRetGeo = new THREE.PlaneGeometry(0.95, 0.95);
    innerRetGeo.rotateX(-Math.PI / 2);
    const innerRetMat = new THREE.MeshBasicMaterial({
      map: particlePack.star_07,
      color: 0x38bdf8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    reticleGroup.add(
      new THREE.Mesh(outerRetGeo, outerRetMat),
      new THREE.Mesh(innerRetGeo, innerRetMat)
    );
    scene.add(reticleGroup);

    // Multi-Bounce Predictive Laser Sight Line (4 points)
    const sightPoints = [
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
    ];
    const sightGeo = new THREE.BufferGeometry().setFromPoints(sightPoints);
    const sightMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.78,
    });
    const sightLine = new THREE.Line(sightGeo, sightMat);
    sightLine.frustumCulled = false;
    scene.add(sightLine);

    // Bullet Flight Ribbon Trail
    const maxTrailPts = 44;
    const trailPositionsArray = new Float32Array(maxTrailPts * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositionsArray, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.9,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    scene.add(trailLine);

    // Level-specific containers & Kenney Particle VFX arrays
    let terrainGroup: THREE.Group | null = null;
    let runtimeEnemies: RuntimeEnemy[] = [];
    let runtimeObstacles: RuntimeObstacle[] = [];
    let scorchDecals: THREE.Mesh[] = [];
    const spriteParticles: KenneySpriteParticle[] = [];
    const groundWaves: KenneyGroundWave[] = [];

    const wavePlaneGeo = new THREE.PlaneGeometry(1, 1);
    wavePlaneGeo.rotateX(-Math.PI / 2);

    /**
     * Spawns a billboard Kenney Particle Pack sprite ('flare_01', 'star_07', 'spark_05', 'smoke_04', 'slash_02', 'trace_01').
     */
    const emitKenneySprite = (opts: {
      spriteName: KenneySpriteName;
      pos: THREE.Vector3;
      vel: THREE.Vector3;
      colorHex: number;
      startScale: number;
      endScale: number;
      maxLife: number;
      additive?: boolean;
      rotSpeed?: number;
      gravity?: number;
    }) => {
      const mat = new THREE.SpriteMaterial({
        map: particlePack[opts.spriteName],
        color: opts.colorHex,
        blending: opts.additive !== false ? THREE.AdditiveBlending : THREE.NormalBlending,
        depthWrite: false,
        transparent: true,
        opacity: opts.additive !== false ? 0.95 : 0.65,
        rotation: Math.random() * Math.PI * 2,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(opts.pos);
      sprite.scale.setScalar(opts.startScale);
      scene.add(sprite);

      spriteParticles.push({
        sprite,
        mat,
        vel: opts.vel.clone(),
        rotSpeed: opts.rotSpeed ?? (Math.random() - 0.5) * 6,
        startScale: opts.startScale,
        endScale: opts.endScale,
        life: 0,
        maxLife: opts.maxLife,
        gravity: opts.gravity ?? 0,
      });
    };

    /**
     * Spawns an expanding ground-aligned Kenney Particle Pack wave ('circle_03', 'magic_05', 'twirl_02', 'slash_02').
     */
    const emitKenneyGroundWave = (
      pos: THREE.Vector3,
      spriteName: KenneySpriteName,
      colorHex: number,
      startScale: number = 0.8,
      endScale: number = 4.2,
      maxLife: number = 0.42,
      rotSpeed: number = 2.0
    ) => {
      const mat = new THREE.MeshBasicMaterial({
        map: particlePack[spriteName],
        color: colorHex,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(wavePlaneGeo, mat);
      mesh.position.set(
        pos.x,
        groundHeightAt(pos.x, pos.z, simRef.current.levelIndex) + 0.16,
        pos.z
      );
      mesh.scale.setScalar(startScale);
      scene.add(mesh);
      groundWaves.push({mesh, mat, startScale, endScale, rotSpeed, life: 0, maxLife});
    };

    /**
     * Spawns a rich Kenney Particle Pack burst for impacts, redirects, ricochets, and eliminations.
     */
    const spawnKenneyBurst = (
      pos: THREE.Vector3,
      colorHex: number,
      preset: 'muzzle' | 'redirect' | 'ricochet' | 'enemy_hit' | 'explosion'
    ) => {
      // 1. Central 'flare_01' flash
      emitKenneySprite({
        spriteName: 'flare_01',
        pos,
        vel: _v1.set(0, 0.2, 0),
        colorHex: 0xffffff,
        startScale: preset === 'explosion' ? 4.2 : 2.1,
        endScale: 0.2,
        maxLife: 0.18,
        additive: true,
      });

      // 2. 'star_07' & 'spark_05' flying particles
      const count = preset === 'explosion' ? 24 : preset === 'enemy_hit' ? 16 : 10;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const speed = (preset === 'explosion' ? 5.5 : 3.2) + Math.random() * 6.5;
        const spriteName: KenneySpriteName =
          i % 3 === 0 ? 'spark_05' : i % 2 === 0 ? 'star_07' : 'trace_01';

        emitKenneySprite({
          spriteName,
          pos,
          vel: _v1.set(
            Math.cos(angle) * speed,
            1.5 + Math.random() * 4.5,
            Math.sin(angle) * speed
          ),
          colorHex: i % 4 === 0 ? 0xffffff : colorHex,
          startScale: 0.65 + Math.random() * 0.45,
          endScale: 0.05,
          maxLife: 0.28 + Math.random() * 0.22,
          additive: true,
          gravity: 9.5,
        });
      }

      // 3. 'slash_02' kinetic arc for redirects and enemy hits
      if (preset === 'redirect' || preset === 'enemy_hit') {
        emitKenneyGroundWave(pos, 'slash_02', colorHex, 1.2, 3.6, 0.26, 8.0);
      }

      // 4. 'smoke_04' volumetric puffs for explosions, muzzle, and enemy hits
      if (preset === 'explosion' || preset === 'enemy_hit' || preset === 'muzzle') {
        const smokeCount = preset === 'explosion' ? 12 : 5;
        for (let s = 0; s < smokeCount; s++) {
          const angle = Math.random() * Math.PI * 2;
          const spd = 1.0 + Math.random() * 3.2;
          emitKenneySprite({
            spriteName: 'smoke_04',
            pos,
            vel: _v1.set(Math.cos(angle) * spd, 1.2 + Math.random() * 2.2, Math.sin(angle) * spd),
            colorHex: preset === 'explosion' ? 0xf97316 : 0xcbd5e1,
            startScale: 0.8,
            endScale: preset === 'explosion' ? 2.8 : 1.7,
            maxLife: 0.45 + Math.random() * 0.25,
            additive: false,
            rotSpeed: (Math.random() - 0.5) * 2.5,
          });
        }
      }
    };

    /**
     * Checks if a point (px, pz) collides with any active obstacle or perimeter wall.
     */
    const checkObstacleCollision = (
      px: number,
      pz: number,
      padding: number = 0.28
    ): {hit: boolean; normalX: number; normalZ: number; obs?: RuntimeObstacle} => {
      for (const obs of runtimeObstacles) {
        if (!obs.active) continue;
        const dx = px - obs.spec.x;
        const dz = pz - obs.spec.z;

        if (obs.spec.type === 'barrel') {
          if (dx * dx + dz * dz < (0.75 + padding) * (0.75 + padding)) {
            const len = Math.sqrt(dx * dx + dz * dz) || 1;
            return {hit: true, normalX: dx / len, normalZ: dz / len, obs};
          }
          continue;
        }

        const rot = obs.spec.rotationY || 0;
        const cosR = Math.cos(-rot);
        const sinR = Math.sin(-rot);
        const localX = dx * cosR - dz * sinR;
        const localZ = dx * sinR + dz * cosR;

        const halfW = obs.spec.width * 0.5 + padding;
        const halfD = obs.spec.depth * 0.5 + padding;

        if (Math.abs(localX) < halfW && Math.abs(localZ) < halfD) {
          const overlapX = halfW - Math.abs(localX);
          const overlapZ = halfD - Math.abs(localZ);
          let localNX = 0;
          let localNZ = 0;
          if (overlapX < overlapZ) {
            localNX = Math.sign(localX) || 1;
          } else {
            localNZ = Math.sign(localZ) || 1;
          }
          const cosW = Math.cos(rot);
          const sinW = Math.sin(rot);
          const worldNX = localNX * cosW - localNZ * sinW;
          const worldNZ = localNX * sinW + localNZ * cosW;
          return {hit: true, normalX: worldNX, normalZ: worldNZ, obs};
        }
      }
      return {hit: false, normalX: 0, normalZ: 0};
    };

    /**
     * Traces a multi-bounce predictive ray through the arena obstacles & walls for the Laser Sight.
     */
    const computePredictiveRicochetPath = (
      startPos: THREE.Vector3,
      dirX: number,
      dirZ: number
    ) => {
      const posAttr = sightGeo.attributes.position as THREE.BufferAttribute;
      posAttr.setXYZ(0, startPos.x, 1.05, startPos.z);

      let cx = startPos.x;
      let cz = startPos.z;
      let vx = dirX;
      let vz = dirZ;
      const stepSize = 0.35;

      for (let seg = 1; seg <= 3; seg++) {
        const maxSteps = seg === 1 ? 65 : 38;
        for (let s = 0; s < maxSteps; s++) {
          cx += vx * stepSize;
          cz += vz * stepSize;
          const col = checkObstacleCollision(cx, cz, 0.2);
          if (col.hit && col.obs?.spec.type !== 'barrel') {
            cx -= vx * stepSize;
            cz -= vz * stepSize;
            const dot = vx * col.normalX + vz * col.normalZ;
            vx = vx - 2 * dot * col.normalX;
            vz = vz - 2 * dot * col.normalZ;
            const len = Math.sqrt(vx * vx + vz * vz) || 1;
            vx /= len;
            vz /= len;
            break;
          }
        }
        posAttr.setXYZ(seg, cx, 1.05, cz);
      }
      posAttr.needsUpdate = true;
    };

    // Load a specific level into the scene
    const loadLevel = (idx: number) => {
      const cfg: LevelConfig = LEVELS[idx] || LEVELS[0];
      simRef.current.levelIndex = idx;

      if (terrainGroup) {
        scene.remove(terrainGroup);
      }
      runtimeEnemies.forEach((e) => scene.remove(e.group));
      runtimeObstacles.forEach((o) => scene.remove(o.group));
      scorchDecals.forEach((d) => scene.remove(d));
      runtimeEnemies = [];
      runtimeObstacles = [];
      scorchDecals = [];

      scene.background = new THREE.Color(cfg.biome.skyColor);
      scene.fog = new THREE.FogExp2(cfg.biome.fogColor, 0.015);
      keyLight.color.set(cfg.biome.sunColor);
      hemiLight.color.set(cfg.biome.hemiSky);
      hemiLight.groundColor.set(cfg.biome.hemiGround);

      terrainGroup = buildTerrainAndEnvironment(cfg.id, cfg.biome, maxAnisotropy, shadowTex);
      scene.add(terrainGroup);

      // Position shooter
      const py = groundHeightAt(cfg.playerStart.x, cfg.playerStart.z, cfg.id);
      simRef.current.playerPos.set(cfg.playerStart.x, py, cfg.playerStart.z);
      simRef.current.playerAngle = cfg.playerStart.angle;
      shooter.group.position.copy(simRef.current.playerPos);
      shooter.group.rotation.y = cfg.playerStart.angle;

      // Reset single bullet state to CHAMBERED
      simRef.current.bulletState = 'CHAMBERED';
      simRef.current.timeStopped = false;
      simRef.current.reloadTimer = 0;
      simRef.current.shotsFired = 0;
      simRef.current.redirectsUsed = 0;
      simRef.current.ricochetsUsed = 0;
      simRef.current.currentFlightCombo = 0;
      simRef.current.trailPositions = [];
      bullet.group.visible = false;
      bullet.chronoRingMesh.visible = false;
      bullet.chronoTwirlMesh.visible = false;
      trailLine.visible = false;
      shooter.chamberRingMat.color.setHex(0xf59e0b);
      shooter.chamberRingMat.emissive.setHex(0xf59e0b);
      shooter.chamberRingMat.emissiveIntensity = 1.3;

      // Build mobile Kenney Mini-Character enemies
      cfg.enemies.forEach((espec) => {
        const model = createEnemyModel(espec.type, espec.variant, shadowTex);
        const ey = groundHeightAt(espec.x, espec.z, cfg.id);
        model.group.position.set(espec.x, ey, espec.z);
        model.group.rotation.y = espec.facingAngle;
        scene.add(model.group);

        const defaultWaypoints =
          espec.waypoints && espec.waypoints.length > 0
            ? [{x: espec.x, z: espec.z}, ...espec.waypoints]
            : [
                {x: espec.x, z: espec.z},
                {x: Math.max(-10, Math.min(10, espec.x + 4.5)), z: espec.z},
                {x: Math.max(-10, Math.min(10, espec.x - 4.5)), z: espec.z},
              ];

        runtimeEnemies.push({
          spec: {...espec},
          alive: true,
          group: model.group,
          rig: model.rig,
          eyeMat: model.eyeMat,
          shieldMesh: model.shieldMesh,
          waypointIdx: 1 % defaultWaypoints.length,
          waypoints: defaultWaypoints,
          conduitDisableTimer: 0,
          stepDustTimer: Math.random() * 0.3,
        });
      });

      // Build perimeter ricochet walls & interior obstacles
      cfg.obstacles.forEach((ospec) => {
        const group = createObstacleModel(ospec, cfg.biome, shadowTex);
        const oy = groundHeightAt(ospec.x, ospec.z, cfg.id);
        group.position.set(ospec.x, oy, ospec.z);
        if (ospec.rotationY) {
          group.rotation.y = ospec.rotationY;
        }
        scene.add(group);
        runtimeObstacles.push({
          spec: {...ospec},
          active: true,
          group,
        });
      });

      // Sync React HUD state
      setLevelIdx(idx);
      setBulletState('CHAMBERED');
      setTimeStopped(false);
      setReloadProgress(100);
      setEnemiesRemaining(cfg.enemies.length);
      setTotalEnemies(cfg.enemies.length);
      setShotsFired(0);
      setRedirectsUsed(0);
      setRicochetsUsed(0);
      setComboCount(0);
      setStatusBanner(cfg.tacticalBrief);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
    };

    simRef.current.loadLevelFn = loadLevel;
    loadLevel(0);

    // Helper to update bullet visual polarity colors across all 9 parts
    const setBulletVisualColor = (hex: number) => {
      bullet.coreMat.color.setHex(hex);
      bullet.coreMat.emissive.setHex(hex);
      bullet.plumeMat.color.setHex(hex);
      bullet.flareSpriteMat.color.setHex(hex);
      bullet.light.color.setHex(hex);
      trailMat.color.setHex(hex);
    };

    // Core Bullet & Chrono Time-Stop Actions
    const triggerBulletAction = (
      action: 'fire_or_redirect' | 'toggle_timestop' | 'reverse'
    ) => {
      const s = simRef.current;
      if (s.screen !== 'playing') return;

      if (action === 'toggle_timestop') {
        if (s.bulletState === 'IN_FLIGHT') {
          // FREEZE TIME MID-FLIGHT!
          s.bulletState = 'TIME_STOPPED';
          s.timeStopped = true;
          bullet.chronoRingMesh.visible = true;
          bullet.chronoTwirlMesh.visible = true;
          setBulletVisualColor(0x38bdf8);

          emitKenneyGroundWave(s.bulletPos, 'magic_05', 0x38bdf8, 1.0, 5.2, 0.45, -3.5);
          emitKenneyGroundWave(s.bulletPos, 'twirl_02', 0x7dd3fc, 0.8, 4.0, 0.4, 5.0);
          sound.playTimeStop();

          setBulletState('TIME_STOPPED');
          setTimeStopped(true);
          setStatusBanner(
            'TIME STOPPED! AIM WITH CURSOR (SEE WALL RICOCHETS) & LEFT-CLICK OR PRESS SPACE TO REDIRECT BULLET!'
          );
        } else if (s.bulletState === 'TIME_STOPPED') {
          triggerBulletAction('fire_or_redirect');
        }
        return;
      }

      if (action === 'fire_or_redirect') {
        if (s.bulletState === 'CHAMBERED') {
          // FIRE THE SINGLE BULLET
          shooter.muzzlePoint.getWorldPosition(_v1);
          s.bulletPos.copy(_v1);
          const gy = groundHeightAt(s.bulletPos.x, s.bulletPos.z, s.levelIndex);
          s.bulletPos.y = gy + 1.05;

          _v2.subVectors(s.aimWorldPos, s.bulletPos);
          _v2.y = 0;
          if (_v2.lengthSq() < 0.01) {
            _v2.set(0, 0, -1);
          } else {
            _v2.normalize();
          }

          s.bulletVel.copy(_v2);
          s.bulletSpeed = 22.5;
          s.bulletState = 'IN_FLIGHT';
          s.timeStopped = false;
          s.shotsFired += 1;
          s.currentFlightCombo = 0;
          s.trailPositions = [s.bulletPos.clone()];

          setBulletVisualColor(0xf59e0b);
          shooter.chamberRingMat.color.setHex(0x475569);
          shooter.chamberRingMat.emissiveIntensity = 0.1;

          bullet.group.position.copy(s.bulletPos);
          bullet.group.lookAt(
            s.bulletPos.x + s.bulletVel.x,
            s.bulletPos.y,
            s.bulletPos.z + s.bulletVel.z
          );
          bullet.group.visible = true;
          bullet.chronoRingMesh.visible = false;
          bullet.chronoTwirlMesh.visible = false;
          trailLine.visible = true;

          emitKenneyGroundWave(s.bulletPos, 'circle_03', 0xf59e0b, 0.6, 3.8, 0.35, 0);
          spawnKenneyBurst(s.bulletPos, 0xf59e0b, 'muzzle');
          s.cameraShake = 0.22;
          sound.playShoot();

          setBulletState('IN_FLIGHT');
          setTimeStopped(false);
          setShotsFired(s.shotsFired);
          setComboCount(0);
          setStatusBanner(
            'SINGLE BULLET IN FLIGHT! PRESS SPACE / RIGHT-CLICK TO STOP TIME, OR LEFT-CLICK TO REDIRECT!'
          );
        } else if (
          s.bulletState === 'IN_FLIGHT' ||
          s.bulletState === 'TIME_STOPPED' ||
          s.bulletState === 'RECALLING'
        ) {
          // REDIRECT BULLET MID-FLIGHT (AND RESUME TIME IF FROZEN!)
          _v2.subVectors(s.aimWorldPos, s.bulletPos);
          _v2.y = 0;
          if (_v2.lengthSq() > 0.02) {
            _v2.normalize();
            s.bulletVel.copy(_v2);
            s.bulletSpeed = Math.min(Math.max(s.bulletSpeed, 22.5) + 1.2, 28.5);
            s.redirectsUsed += 1;
            const wasStopped = s.timeStopped;
            s.bulletState = 'IN_FLIGHT';
            s.timeStopped = false;
            bullet.chronoRingMesh.visible = false;
            bullet.chronoTwirlMesh.visible = false;

            setBulletVisualColor(0xf59e0b);

            s.hitstopTimer = 0.03;
            s.cameraShake = 0.18;

            emitKenneyGroundWave(s.bulletPos, 'circle_03', 0x38bdf8, 0.8, 4.2, 0.38, 0);
            spawnKenneyBurst(s.bulletPos, 0xf59e0b, 'redirect');
            if (wasStopped) {
              sound.playTimeResume();
            } else {
              sound.playRedirect();
            }

            setBulletState('IN_FLIGHT');
            setTimeStopped(false);
            setRedirectsUsed(s.redirectsUsed);
            setStatusBanner(
              `VECTOR REDIRECTED (${s.redirectsUsed}x)! STOP TIME (SPACE) OR CLICK AGAIN TO REDIRECT UNTIL ALL ENEMIES FALL`
            );
          }
        }
      } else if (action === 'reverse') {
        if (
          s.bulletState === 'IN_FLIGHT' ||
          s.bulletState === 'TIME_STOPPED'
        ) {
          // REVERSE BULLET POLARITY BACK TOWARD SHOOTER
          s.bulletState = 'RECALLING';
          s.timeStopped = false;
          bullet.chronoRingMesh.visible = false;
          bullet.chronoTwirlMesh.visible = false;
          s.bulletSpeed = 27.5;
          s.hitstopTimer = 0.035;
          s.cameraShake = 0.2;

          setBulletVisualColor(0x06b6d4);
          shooter.chamberRingMat.color.setHex(0x06b6d4);
          shooter.chamberRingMat.emissive.setHex(0x06b6d4);
          shooter.chamberRingMat.emissiveIntensity = 1.4;

          emitKenneyGroundWave(s.bulletPos, 'magic_05', 0x06b6d4, 0.8, 4.4, 0.4, 4.0);
          spawnKenneyBurst(s.bulletPos, 0x06b6d4, 'redirect');
          sound.playReverse();

          setBulletState('RECALLING');
          setTimeStopped(false);
          setStatusBanner(
            'REVERSING TO CHAMBER! YOU CAN CATCH & RELOAD OR CLICK MID-AIR TO REDIRECT AGAIN!'
          );
        }
      }
    };

    simRef.current.triggerActionFn = triggerBulletAction;

    // Explosive barrel detonation helper with Kenney 'scorch_01' ground decal & 'smoke_04'/'flare_01' blast
    const detonateBarrel = (obs: RuntimeObstacle) => {
      if (!obs.active) return;
      obs.active = false;
      obs.group.visible = false;
      const blastPos = obs.group.position.clone();
      blastPos.y += 0.9;

      // Persistent Kenney 'scorch_01' ground blast decal
      const scorchGeo = new THREE.PlaneGeometry(5.5, 5.5);
      scorchGeo.rotateX(-Math.PI / 2);
      const scorchMat = new THREE.MeshBasicMaterial({
        map: particlePack.scorch_01,
        transparent: true,
        depthWrite: false,
        opacity: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const scorchMesh = new THREE.Mesh(scorchGeo, scorchMat);
      scorchMesh.position.set(
        obs.group.position.x,
        groundHeightAt(obs.group.position.x, obs.group.position.z, simRef.current.levelIndex) + 0.06,
        obs.group.position.z
      );
      scene.add(scorchMesh);
      scorchDecals.push(scorchMesh);

      spawnKenneyBurst(blastPos, 0xf97316, 'explosion');
      emitKenneyGroundWave(blastPos, 'circle_03', 0xef4444, 1.2, 8.5, 0.48, 0);
      emitKenneyGroundWave(blastPos, 'magic_05', 0xfbbf24, 1.0, 6.5, 0.42, 3.0);
      simRef.current.cameraShake = 0.45;
      simRef.current.hitstopTimer = 0.065;
      sound.playExplosion();

      runtimeEnemies.forEach((enemy) => {
        if (!enemy.alive) return;
        const dx = enemy.group.position.x - blastPos.x;
        const dz = enemy.group.position.z - blastPos.z;
        if (dx * dx + dz * dz <= 5.4 * 5.4) {
          eliminateEnemy(enemy);
        }
      });
    };

    // Enemy elimination helper with Kenney Particle Pack burst
    const eliminateEnemy = (enemy: RuntimeEnemy) => {
      const s = simRef.current;
      if (enemy.spec.type === 'conduit') {
        enemy.conduitDisableTimer = 8.5;
        enemy.eyeMat.color.setHex(0x10b981);
        enemy.eyeMat.emissive.setHex(0x10b981);
        const cPos = enemy.group.position.clone();
        cPos.y += 1.1;
        spawnKenneyBurst(cPos, 0x10b981, 'enemy_hit');
        emitKenneyGroundWave(enemy.group.position, 'twirl_02', 0x10b981, 0.8, 3.8, 0.4, 4.0);
        sound.playHitTarget(s.currentFlightCombo + 1);

        const allConduits = runtimeEnemies.filter((e) => e.alive && e.spec.type === 'conduit');
        const allCharged = allConduits.every((c) => c.conduitDisableTimer > 0);
        if (allCharged) {
          allConduits.forEach((c) => {
            c.alive = false;
            c.group.visible = false;
            emitKenneyGroundWave(c.group.position, 'circle_03', 0x10b981, 0.8, 4.5, 0.42, 0);
          });
        }
      } else {
        enemy.alive = false;
        enemy.group.visible = false;
      }

      s.currentFlightCombo += 1;
      if (s.currentFlightCombo > s.bestCombo) {
        s.bestCombo = s.currentFlightCombo;
        setBestCombo(s.bestCombo);
      }
      setComboCount(s.currentFlightCombo);

      const hitPos = enemy.group.position.clone();
      hitPos.y += 1.1;
      spawnKenneyBurst(hitPos, 0xef4444, 'enemy_hit');
      emitKenneyGroundWave(enemy.group.position, 'circle_03', 0xf59e0b, 0.8, 4.2, 0.38, 0);
      s.hitstopTimer = 0.05;
      s.cameraShake = 0.3;
      sound.playHitTarget(s.currentFlightCombo);

      const remaining = runtimeEnemies.filter((e) => e.alive).length;
      setEnemiesRemaining(remaining);

      if (remaining === 0) {
        sound.playVictory();
        setStatusBanner('ALL MOBILE ENEMIES DEFEATED WITH A SINGLE BULLET!');
        setTimeout(() => {
          setScreenState('victory');
          simRef.current.screen = 'victory';
        }, 650);
      }
    };

    // Pointer & Keyboard Input Listeners
    const raycaster = new THREE.Raycaster();

    const updateMouseAim = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _ndcMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndcMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_ndcMouse, camera);
      if (raycaster.ray.intersectPlane(_rayPlane, _v1)) {
        const maxR = 14.5;
        const clampedX = Math.max(-maxR, Math.min(maxR, _v1.x));
        const clampedZ = Math.max(-maxR, Math.min(maxR, _v1.z));
        const gy = groundHeightAt(clampedX, clampedZ, simRef.current.levelIndex);
        simRef.current.aimWorldPos.set(clampedX, gy + 1.05, clampedZ);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      updateMouseAim(e.clientX, e.clientY);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (simRef.current.screen !== 'playing') return;
      updateMouseAim(e.clientX, e.clientY);

      if (e.button === 2) {
        e.preventDefault();
        triggerBulletAction('toggle_timestop');
        return;
      }

      const tool = simRef.current.sandboxTool;
      if (tool !== 'none' && e.button === 0) {
        const pos = simRef.current.aimWorldPos;
        const cfg = LEVELS[simRef.current.levelIndex] || LEVELS[0];
        const gy = groundHeightAt(pos.x, pos.z, cfg.id);

        if (tool === 'sentinel' || tool === 'aegis') {
          const espec: EnemySpec = {
            id: `custom_e_${Date.now()}`,
            type: tool,
            variant: tool === 'aegis' ? 'knight' : 'bandit',
            x: pos.x,
            z: pos.z,
            facingAngle: 0,
            moveSpeed: tool === 'aegis' ? 2.8 : 3.6,
            waypoints: [
              {x: Math.max(-10, Math.min(10, pos.x - 4)), z: pos.z},
              {x: Math.max(-10, Math.min(10, pos.x + 4)), z: pos.z},
            ],
          };
          const model = createEnemyModel(espec.type, espec.variant, shadowTex);
          model.group.position.set(pos.x, gy, pos.z);
          scene.add(model.group);
          runtimeEnemies.push({
            spec: espec,
            alive: true,
            group: model.group,
            rig: model.rig,
            eyeMat: model.eyeMat,
            shieldMesh: model.shieldMesh,
            waypointIdx: 0,
            waypoints: espec.waypoints!,
            conduitDisableTimer: 0,
            stepDustTimer: 0,
          });
          const rem = runtimeEnemies.filter((en) => en.alive).length;
          setEnemiesRemaining(rem);
          setTotalEnemies((prev) => Math.max(prev, rem));
          emitKenneyGroundWave(pos, 'circle_03', 0xef4444, 0.6, 3.2, 0.35, 0);
        } else if (tool === 'barrel' || tool === 'deflector') {
          const ospec: ObstacleSpec = {
            id: `custom_o_${Date.now()}`,
            type: tool,
            x: pos.x,
            z: pos.z,
            width: tool === 'barrel' ? 1.3 : 2.4,
            depth: tool === 'barrel' ? 1.3 : 2.4,
            height: tool === 'barrel' ? 1.8 : 2.4,
            rotationY: tool === 'deflector' ? 0.65 : 0,
          };
          const grp = createObstacleModel(ospec, cfg.biome, shadowTex);
          grp.position.set(pos.x, gy, pos.z);
          if (ospec.rotationY) grp.rotation.y = ospec.rotationY;
          scene.add(grp);
          runtimeObstacles.push({spec: ospec, active: true, group: grp});
          emitKenneyGroundWave(pos, 'circle_03', 0x38bdf8, 0.6, 3.2, 0.35, 0);
        }
        return;
      }

      if (e.button === 0) {
        triggerBulletAction('fire_or_redirect');
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      simRef.current.keysHeld[code] = true;

      if (code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      } else if (code === 'Escape') {
        if (simRef.current.screen === 'playing') {
          setScreenState('paused');
          simRef.current.screen = 'paused';
        } else if (simRef.current.screen === 'paused') {
          setScreenState('playing');
          simRef.current.screen = 'playing';
        }
      } else if (code === 'Enter') {
        if (simRef.current.screen === 'title') {
          e.preventDefault();
          setScreenState('playing');
          simRef.current.screen = 'playing';
          loadLevel(0);
        }
      } else if (
        code === 'Space' ||
        code === 'KeyF' ||
        code === 'ShiftLeft' ||
        code === 'ShiftRight'
      ) {
        if (simRef.current.screen === 'title' && code === 'Space') {
          e.preventDefault();
          setScreenState('playing');
          simRef.current.screen = 'playing';
          loadLevel(0);
          return;
        }
        if (simRef.current.screen === 'playing') {
          e.preventDefault();
          if (simRef.current.bulletState === 'CHAMBERED' && code === 'Space') {
            triggerBulletAction('fire_or_redirect');
          } else {
            triggerBulletAction('toggle_timestop');
          }
        }
      } else if (code === 'KeyR') {
        if (simRef.current.screen === 'playing') {
          triggerBulletAction('reverse');
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      simRef.current.keysHeld[e.code] = false;
    };

    const onWindowBlur = () => {
      simRef.current.keysHeld = {};
    };

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    const domElem = renderer.domElement;
    domElem.addEventListener('pointermove', onPointerMove);
    domElem.addEventListener('pointerdown', onPointerDown);
    domElem.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('resize', onResize);

    // 4. Simulation & Render Loop with Software-WebGL fence pacing
    let frameId = 0;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      const rawDt = clock.getDelta();
      const elapsed = clock.getElapsedTime();
      let dt = Math.min(rawDt, 0.05);

      const s = simRef.current;

      if (s.hitstopTimer > 0) {
        s.hitstopTimer -= dt;
        dt *= 0.12;
      }

      if (s.screen === 'title') {
        const orbitAngle = elapsed * 0.22;
        camera.position.set(
          Math.sin(orbitAngle) * 24,
          17 + Math.sin(elapsed * 0.5) * 1.2,
          Math.cos(orbitAngle) * 24
        );
        camera.lookAt(0, 1.0, 0);

        for (const enemy of runtimeEnemies) {
          if (!enemy.alive) continue;
          animateMiniCharacter(enemy.rig, true, enemy.spec.moveSpeed, rawDt, false);
        }
      } else if (s.screen === 'playing') {
        const cfg = LEVELS[s.levelIndex] || LEVELS[0];
        const isFrozen = s.bulletState === 'TIME_STOPPED';

        // 1. Update Hero Marksman Movement (WASD / Arrow keys)
        let moveX = 0;
        let moveZ = 0;
        if (s.keysHeld['KeyW'] || s.keysHeld['ArrowUp']) moveZ -= 1;
        if (s.keysHeld['KeyS'] || s.keysHeld['ArrowDown']) moveZ += 1;
        if (s.keysHeld['KeyA']) moveX -= 1;
        if (s.keysHeld['KeyD']) moveX += 1;

        if (s.bulletState === 'IN_FLIGHT') {
          let turnDir = 0;
          if (s.keysHeld['KeyQ'] || s.keysHeld['ArrowLeft']) turnDir += 1;
          if (s.keysHeld['KeyE'] || s.keysHeld['ArrowRight']) turnDir -= 1;
          if (turnDir !== 0) {
            const turnRate = 3.6 * dt * turnDir;
            const cosT = Math.cos(turnRate);
            const sinT = Math.sin(turnRate);
            const vx = s.bulletVel.x * cosT - s.bulletVel.z * sinT;
            const vz = s.bulletVel.x * sinT + s.bulletVel.z * cosT;
            s.bulletVel.set(vx, 0, vz).normalize();
          }
        }

        let heroMoving = false;
        if (!isFrozen && (moveX !== 0 || moveZ !== 0)) {
          const len = Math.sqrt(moveX * moveX + moveZ * moveZ);
          moveX /= len;
          moveZ /= len;
          const playerSpeed = 7.5;
          const nextX = s.playerPos.x + moveX * playerSpeed * dt;
          const nextZ = s.playerPos.z + moveZ * playerSpeed * dt;

          const col = checkObstacleCollision(nextX, nextZ, 0.55);
          if (!col.hit) {
            s.playerPos.x = nextX;
            s.playerPos.z = nextZ;
            s.playerPos.y = groundHeightAt(nextX, nextZ, cfg.id);
            heroMoving = true;

            // Emit subtle Kenney 'smoke_04' footstep dust puffs
            s.heroDustTimer += dt;
            if (s.heroDustTimer > 0.16) {
              s.heroDustTimer = 0;
              emitKenneySprite({
                spriteName: 'smoke_04',
                pos: _v1.set(s.playerPos.x, s.playerPos.y + 0.18, s.playerPos.z),
                vel: _v2.set((Math.random() - 0.5) * 0.6, 0.5, (Math.random() - 0.5) * 0.6),
                colorHex: 0xd6d3d1,
                startScale: 0.35,
                endScale: 0.75,
                maxLife: 0.32,
                additive: false,
              });
            }
          }
        }

        animateMiniCharacter(shooter.rig, heroMoving, 6.0, isFrozen ? 0 : dt, true);

        const lookTarget = s.bulletState === 'RECALLING' ? s.bulletPos : s.aimWorldPos;
        const dxAim = lookTarget.x - s.playerPos.x;
        const dzAim = lookTarget.z - s.playerPos.z;
        s.playerAngle = Math.atan2(-dxAim, -dzAim);

        shooter.group.position.copy(s.playerPos);
        shooter.group.rotation.y = s.playerAngle;

        // Update Aim Reticle & Predictive Multi-Bounce Laser Sight
        const retY = groundHeightAt(s.aimWorldPos.x, s.aimWorldPos.z, cfg.id);
        reticleGroup.position.set(s.aimWorldPos.x, retY + 0.08, s.aimWorldPos.z);
        reticleGroup.rotation.y = elapsed * 2.2;

        if (s.bulletState === 'CHAMBERED') {
          shooter.muzzlePoint.getWorldPosition(_v1);
          _v2.subVectors(s.aimWorldPos, _v1);
          _v2.y = 0;
          if (_v2.lengthSq() > 0.01) {
            _v2.normalize();
            sightLine.visible = true;
            sightMat.color.setHex(0xf59e0b);
            computePredictiveRicochetPath(_v1, _v2.x, _v2.z);
          }
        } else if (s.bulletState === 'IN_FLIGHT' || s.bulletState === 'TIME_STOPPED') {
          _v2.subVectors(s.aimWorldPos, s.bulletPos);
          _v2.y = 0;
          if (_v2.lengthSq() > 0.01) {
            _v2.normalize();
            sightLine.visible = true;
            sightMat.color.setHex(s.bulletState === 'TIME_STOPPED' ? 0x38bdf8 : 0xfbbf24);
            computePredictiveRicochetPath(s.bulletPos, _v2.x, _v2.z);
          }
        } else {
          sightLine.visible = false;
        }

        // 2. Update Mobile Kenney Mini-Character Enemies (Frozen when TIME_STOPPED!)
        if (!isFrozen) {
          for (const enemy of runtimeEnemies) {
            if (!enemy.alive) continue;

            if (enemy.waypoints.length > 1 && enemy.conduitDisableTimer <= 0) {
              const targetWP = enemy.waypoints[enemy.waypointIdx];
              const dx = targetWP.x - enemy.group.position.x;
              const dz = targetWP.z - enemy.group.position.z;
              const dist = Math.sqrt(dx * dx + dz * dz);

              if (dist < 0.35) {
                enemy.waypointIdx = (enemy.waypointIdx + 1) % enemy.waypoints.length;
              } else {
                const dirX = dx / dist;
                const dirZ = dz / dist;
                const step = enemy.spec.moveSpeed * dt;
                const nx = enemy.group.position.x + dirX * step;
                const nz = enemy.group.position.z + dirZ * step;

                const col = checkObstacleCollision(nx, nz, 0.55);
                if (col.hit) {
                  enemy.waypointIdx = (enemy.waypointIdx + 1) % enemy.waypoints.length;
                } else {
                  const ny = groundHeightAt(nx, nz, cfg.id);
                  enemy.group.position.set(nx, ny, nz);

                  const targetHeading = Math.atan2(dirX, dirZ);
                  let diff = targetHeading - enemy.spec.facingAngle;
                  while (diff > Math.PI) diff -= Math.PI * 2;
                  while (diff < -Math.PI) diff += Math.PI * 2;
                  enemy.spec.facingAngle += diff * Math.min(1, dt * 8);
                  enemy.group.rotation.y = enemy.spec.facingAngle;

                  // Enemy footstep dust puffs
                  enemy.stepDustTimer += dt;
                  if (enemy.stepDustTimer > 0.28) {
                    enemy.stepDustTimer = 0;
                    emitKenneySprite({
                      spriteName: 'smoke_04',
                      pos: _v1.set(nx, ny + 0.16, nz),
                      vel: _v2.set(0, 0.35, 0),
                      colorHex: 0xa8a29e,
                      startScale: 0.28,
                      endScale: 0.62,
                      maxLife: 0.28,
                      additive: false,
                    });
                  }
                }
              }

              animateMiniCharacter(enemy.rig, true, enemy.spec.moveSpeed, dt, false);
            } else {
              animateMiniCharacter(enemy.rig, false, 0, dt, false);
            }

            if (enemy.spec.type === 'conduit' && enemy.conduitDisableTimer > 0) {
              enemy.conduitDisableTimer -= dt;
              if (enemy.conduitDisableTimer <= 0) {
                enemy.conduitDisableTimer = 0;
                enemy.eyeMat.color.setHex(0xa855f7);
                enemy.eyeMat.emissive.setHex(0x9333ea);
              }
            }
          }
        } else {
          // Animate Redesigned Bullet's Chrono Vortex Halos & Gyro Rings even while Time is Stopped!
          bullet.chronoRingMesh.rotation.z = elapsed * 2.8;
          bullet.chronoTwirlMesh.rotation.z = -elapsed * 4.5;
          bullet.coreCrystal.rotation.y = elapsed * 5.0;
          bullet.gyroRing1.rotation.x = elapsed * 6.0;
          bullet.gyroRing2.rotation.y = -elapsed * 6.0;
          const pulseScale = 1 + Math.sin(elapsed * 6) * 0.08;
          bullet.chronoRingMesh.scale.setScalar(pulseScale);
        }

        // 3. Update Redesigned Single Bullet Kinematics, Continuous Particle Trail & Collisions
        if (s.bulletState === 'IN_FLIGHT' || s.bulletState === 'RECALLING') {
          if (s.bulletState === 'RECALLING') {
            shooter.muzzlePoint.getWorldPosition(_v1);
            _v2.subVectors(_v1, s.bulletPos);
            _v2.y = 0;
            const distToShooter = _v2.length();

            if (distToShooter < 1.35) {
              s.bulletState = 'RELOADING';
              s.reloadTimer = 0;
              bullet.group.visible = false;
              trailLine.visible = false;
              sound.playReload();
              setBulletState('RELOADING');
              setReloadProgress(0);
              setStatusBanner('RELOADING SINGLE BULLET INTO CHAMBER...');
            } else {
              _v2.normalize();
              s.bulletVel.lerp(_v2, Math.min(1, dt * 18)).normalize();
            }
          }

          const subSteps = 4;
          const stepDt = dt / subSteps;

          for (let step = 0; step < subSteps; step++) {
            if (s.bulletState !== 'IN_FLIGHT' && s.bulletState !== 'RECALLING') break;

            s.bulletPos.x += s.bulletVel.x * s.bulletSpeed * stepDt;
            s.bulletPos.z += s.bulletVel.z * s.bulletSpeed * stepDt;
            const groundY = groundHeightAt(s.bulletPos.x, s.bulletPos.z, cfg.id);
            s.bulletPos.y = groundY + 1.05;

            // Check collisions with Perimeter Ricochet Arena Walls & Interior Obstacles
            const col = checkObstacleCollision(s.bulletPos.x, s.bulletPos.z, 0.25);
            if (col.hit && col.obs) {
              if (col.obs.spec.type === 'barrel') {
                detonateBarrel(col.obs);
              } else if (s.bulletState === 'IN_FLIGHT') {
                const dot = s.bulletVel.x * col.normalX + s.bulletVel.z * col.normalZ;
                s.bulletVel.x = s.bulletVel.x - 2 * dot * col.normalX;
                s.bulletVel.z = s.bulletVel.z - 2 * dot * col.normalZ;
                s.bulletVel.normalize();

                s.bulletPos.x += col.normalX * 0.35;
                s.bulletPos.z += col.normalZ * 0.35;

                s.ricochetsUsed += 1;
                setRicochetsUsed(s.ricochetsUsed);

                if (col.obs.spec.type === 'deflector') {
                  s.bulletSpeed = Math.min(s.bulletSpeed + 2.5, 30);
                }
                emitKenneyGroundWave(s.bulletPos, 'circle_03', 0xf59e0b, 0.6, 3.4, 0.32, 0);
                spawnKenneyBurst(s.bulletPos, 0x38bdf8, 'ricochet');
                sound.playRicochet();
              }
            }

            const limit = cfg.arenaHalfSize - 0.5;
            if (Math.abs(s.bulletPos.x) > limit) {
              s.bulletPos.x = Math.sign(s.bulletPos.x) * limit;
              s.bulletVel.x *= -1;
            }
            if (Math.abs(s.bulletPos.z) > limit) {
              s.bulletPos.z = Math.sign(s.bulletPos.z) * limit;
              s.bulletVel.z *= -1;
            }

            // Check Mobile Enemy Hits
            for (const enemy of runtimeEnemies) {
              if (!enemy.alive) continue;
              const ex = enemy.group.position.x;
              const ez = enemy.group.position.z;
              const dx = s.bulletPos.x - ex;
              const dz = s.bulletPos.z - ez;
              const distSq = dx * dx + dz * dz;

              if (distSq < 1.05 * 1.05) {
                if (enemy.spec.type === 'aegis') {
                  const shieldNX = Math.sin(enemy.spec.facingAngle);
                  const shieldNZ = Math.cos(enemy.spec.facingAngle);
                  const impactLen = Math.sqrt(distSq) || 1;
                  const impactDirX = dx / impactLen;
                  const impactDirZ = dz / impactLen;
                  const frontAlignment = impactDirX * shieldNX + impactDirZ * shieldNZ;
                  const velDot = s.bulletVel.x * shieldNX + s.bulletVel.z * shieldNZ;

                  if (frontAlignment > 0.22 && velDot < 0) {
                    s.bulletVel.x = s.bulletVel.x - 2 * velDot * shieldNX;
                    s.bulletVel.z = s.bulletVel.z - 2 * velDot * shieldNZ;
                    s.bulletVel.normalize();
                    s.bulletPos.x += shieldNX * 0.45;
                    s.bulletPos.z += shieldNZ * 0.45;
                    s.ricochetsUsed += 1;
                    setRicochetsUsed(s.ricochetsUsed);
                    spawnKenneyBurst(s.bulletPos, 0x38bdf8, 'ricochet');
                    emitKenneyGroundWave(s.bulletPos, 'circle_03', 0x38bdf8, 0.7, 3.6, 0.35, 0);
                    sound.playRicochet();
                    setStatusBanner(
                      'KNIGHT SHIELD DEFLECTED SHOT! PRESS SPACE TO STOP TIME & REDIRECT BEHIND THEIR SHIELD!'
                    );
                    continue;
                  }
                }

                eliminateEnemy(enemy);
              }
            }
          }

          // Animate Redesigned Bullet Sub-Assemblies (Crystal Core, Dual Gimbal Rings, Vector Wings, Jet Plume)
          bullet.group.position.copy(s.bulletPos);
          bullet.group.lookAt(
            s.bulletPos.x + s.bulletVel.x,
            s.bulletPos.y,
            s.bulletPos.z + s.bulletVel.z
          );
          bullet.finsMesh.rotation.z += dt * 26;
          bullet.coreCrystal.rotation.x += dt * 14;
          bullet.coreCrystal.rotation.y += dt * 18;
          bullet.gyroRing1.rotation.x += dt * 20;
          bullet.gyroRing2.rotation.y -= dt * 24;
          const plumeFlicker = 0.85 + Math.sin(elapsed * 55) * 0.22;
          bullet.plumeGroup.scale.set(1, 1, plumeFlicker);

          // Continuous Kenney Particle Stream behind the flying bullet ('star_07', 'trace_01', 'smoke_04')
          s.bulletTrailEmitTimer += dt;
          if (s.bulletTrailEmitTimer >= 0.022) {
            s.bulletTrailEmitTimer = 0;
            const isRecall = s.bulletState === 'RECALLING';
            const streamColor = isRecall ? 0x06b6d4 : 0xfbbf24;

            emitKenneySprite({
              spriteName: Math.random() > 0.45 ? 'star_07' : 'trace_01',
              pos: _v1.set(
                s.bulletPos.x - s.bulletVel.x * 0.55 + (Math.random() - 0.5) * 0.22,
                s.bulletPos.y + (Math.random() - 0.5) * 0.16,
                s.bulletPos.z - s.bulletVel.z * 0.55 + (Math.random() - 0.5) * 0.22
              ),
              vel: _v2.set(
                -s.bulletVel.x * 2.5 + (Math.random() - 0.5) * 1.5,
                (Math.random() - 0.5) * 1.2,
                -s.bulletVel.z * 2.5 + (Math.random() - 0.5) * 1.5
              ),
              colorHex: streamColor,
              startScale: 0.52,
              endScale: 0.04,
              maxLife: 0.24,
              additive: true,
            });
          }

          s.trailPositions.unshift(s.bulletPos.clone());
          if (s.trailPositions.length > maxTrailPts) {
            s.trailPositions.pop();
          }
          const tAttr = trailGeo.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < maxTrailPts; i++) {
            const pt = s.trailPositions[Math.min(i, s.trailPositions.length - 1)] || s.bulletPos;
            tAttr.setXYZ(i, pt.x, pt.y, pt.z);
          }
          tAttr.needsUpdate = true;
        } else if (s.bulletState === 'RELOADING') {
          s.reloadTimer += dt;
          const pct = Math.min(100, Math.round((s.reloadTimer / s.reloadDuration) * 100));
          setReloadProgress(pct);
          if (s.reloadTimer >= s.reloadDuration) {
            s.bulletState = 'CHAMBERED';
            shooter.chamberRingMat.color.setHex(0xf59e0b);
            shooter.chamberRingMat.emissive.setHex(0xf59e0b);
            shooter.chamberRingMat.emissiveIntensity = 1.3;
            setBulletState('CHAMBERED');
            setReloadProgress(100);
            setStatusBanner('CHAMBERED & READY! AIM AND CLICK TO FIRE YOUR SINGLE BULLET');
          }
        }

        // 4. Smooth Exponential Camera Damping
        const bulletActive =
          s.bulletState === 'IN_FLIGHT' ||
          s.bulletState === 'TIME_STOPPED' ||
          s.bulletState === 'RECALLING';

        if (s.cameraPreset === 'follow_bullet' && bulletActive) {
          _camTargetPos.set(s.bulletPos.x * 0.65, 16.5, s.bulletPos.z * 0.65 + 14.0);
          _camLookAt.set(s.bulletPos.x * 0.5, 1.0, s.bulletPos.z * 0.5);
        } else if (s.cameraPreset === 'overhead') {
          _camTargetPos.set(0, 31, 4.0);
          _camLookAt.set(0, 0, -0.5);
        } else {
          const focusX = bulletActive
            ? (s.playerPos.x + s.bulletPos.x) * 0.32
            : s.playerPos.x * 0.32;
          const focusZ = bulletActive
            ? (s.playerPos.z + s.bulletPos.z) * 0.25
            : 1.2;
          _camTargetPos.set(focusX, 22.0, 21.0 + focusZ * 0.35);
          _camLookAt.set(focusX * 0.5, 0.8, focusZ * 0.3 - 1.0);
        }

        if (s.cameraShake > 0) {
          _camTargetPos.x += (Math.random() - 0.5) * s.cameraShake;
          _camTargetPos.y += (Math.random() - 0.5) * s.cameraShake;
          s.cameraShake = Math.max(0, s.cameraShake - rawDt * 1.8);
        }

        const dampFactor = 1 - Math.exp(-7.5 * rawDt);
        camera.position.lerp(_camTargetPos, dampFactor);
        camera.lookAt(_camLookAt);
      }

      // 5. Update Kenney Particle Pack Billboard Sprites & Expanding Ground Waves
      for (let i = spriteParticles.length - 1; i >= 0; i--) {
        const p = spriteParticles[i];
        p.life += rawDt;
        if (p.life >= p.maxLife) {
          scene.remove(p.sprite);
          p.mat.dispose();
          spriteParticles.splice(i, 1);
        } else {
          const t = p.life / p.maxLife;
          p.vel.y -= p.gravity * rawDt;
          p.sprite.position.addScaledVector(p.vel, rawDt);
          p.mat.rotation += p.rotSpeed * rawDt;
          const curScale = THREE.MathUtils.lerp(p.startScale, p.endScale, t);
          p.sprite.scale.setScalar(Math.max(0.01, curScale));
          p.mat.opacity = (1 - t) * (p.mat.blending === THREE.AdditiveBlending ? 0.95 : 0.6);
        }
      }

      for (let i = groundWaves.length - 1; i >= 0; i--) {
        const w = groundWaves[i];
        w.life += rawDt;
        if (w.life >= w.maxLife) {
          scene.remove(w.mesh);
          w.mat.dispose();
          groundWaves.splice(i, 1);
        } else {
          const t = w.life / w.maxLife;
          const curScale = THREE.MathUtils.lerp(w.startScale, w.endScale, t);
          w.mesh.scale.setScalar(curScale);
          w.mesh.rotation.z += w.rotSpeed * rawDt;
          w.mat.opacity = (1 - t) * 0.92;
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    frameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      domElem.removeEventListener('pointermove', onPointerMove);
      domElem.removeEventListener('pointerdown', onPointerDown);
      domElem.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    };
  }, []);

  const currentLevel: LevelConfig = LEVELS[levelIdx] || LEVELS[0];

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b0f17] select-none">
      {/* Isolated WebGL Canvas Mount Container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Chrono Time-Stop Subtle Screen Border Vignette when Time is Frozen */}
      {timeStopped && screenState === 'playing' && (
        <div className="absolute inset-0 pointer-events-none border-4 border-cyan-400/50 z-10" />
      )}

      {/* =====================================================================
          1. TITLE SCREEN OVERLAY (Bespoke SVG Title Lockup + Start CTA)
         ===================================================================== */}
      {screenState === 'title' && (
        <div className="absolute inset-0 z-20 flex flex-col justify-between p-8 md:p-14 bg-gradient-to-t from-[#0b0f17]/95 via-[#0b0f17]/50 to-transparent pointer-events-auto">
          <div className="flex items-center justify-between text-xs tracking-wider text-slate-400">
            <span>KENNEY MINI-CHARACTERS &amp; PARTICLE PACK 3D EDITION</span>
            <span>WALLED RICOCHET ARENAS · STOP TIME &amp; REDIRECT</span>
          </div>

          <div className="max-w-2xl my-auto">
            <div className="mb-5">
              <svg
                viewBox="0 0 520 110"
                className="w-full max-w-[480px] h-auto"
                aria-label="One Shot: Vector Recall"
              >
                <defs>
                  <linearGradient id="amberGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#f59e0b" />
                    <stop offset="55%" stopColor="#fbbf24" />
                    <stop offset="100%" stopColor="#38bdf8" />
                  </linearGradient>
                </defs>
                <path
                  d="M12 88 L110 22 L235 62 L64 96"
                  fill="none"
                  stroke="url(#amberGrad)"
                  strokeWidth="3"
                  strokeDasharray="6 4"
                  opacity="0.7"
                />
                <polygon points="110,16 122,24 106,29" fill="#f59e0b" />
                <polygon points="56,97 70,90 68,102" fill="#38bdf8" />
                <circle cx="235" cy="62" r="5" fill="#fbbf24" />

                <text
                  x="14"
                  y="56"
                  fill="#f8fafc"
                  fontSize="46"
                  fontWeight="700"
                  letterSpacing="3"
                  style={{fontFamily: 'var(--font-display), sans-serif'}}
                >
                  ONE SHOT
                </text>
                <text
                  x="16"
                  y="92"
                  fill="url(#amberGrad)"
                  fontSize="24"
                  fontWeight="700"
                  letterSpacing="6"
                  style={{fontFamily: 'var(--font-display), sans-serif'}}
                >
                  VECTOR RECALL
                </text>
              </svg>
            </div>

            <p className="text-base md:text-lg text-slate-300 leading-relaxed mb-8 max-w-xl">
              Launch the redesigned <strong>Vector-Star Chrono Interceptor</strong> bullet
              across walled ricochet arenas. Press <strong>Space</strong> or{' '}
              <strong>Right-Click</strong> mid-flight to <strong>Stop Time</strong>, aim
              multi-wall bank shots around mobile Knight shields, and redirect your single
              bullet until every enemy falls!
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <button
                onClick={() => handleSelectLevel(0)}
                className="px-7 py-3.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm tracking-wide rounded-lg transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                style={{fontFamily: 'var(--font-display), sans-serif'}}
              >
                START CAMPAIGN (ENTER)
              </button>

              <div className="flex items-center gap-1.5 bg-[#111827]/90 border border-slate-800 rounded-lg p-1.5">
                {LEVELS.map((lvl, idx) => (
                  <button
                    key={lvl.id}
                    onClick={() => handleSelectLevel(idx)}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    title={lvl.title}
                  >
                    S0{lvl.id}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-400 tracking-wide">
            WASD Move Shooter · Left-Click Fire &amp; Redirect Bullet · Space / Right-Click Stop Time &amp; Aim Mid-Flight · R Reverse Home · Esc Pause
          </div>
        </div>
      )}

      {/* =====================================================================
          2. PLAYING HUD (World-Matched, Low-Occlusion Perimeter + Bottom Dock)
         ===================================================================== */}
      {screenState !== 'title' && (
        <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-6">
          {/* Top Perimeter Bar */}
          <div className="flex items-start justify-between gap-4">
            {/* Top-Left: Level Title & Unboxed Telemetry */}
            <div className="pointer-events-auto bg-[#0b0f17]/90 border border-slate-800/90 rounded-lg px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs text-amber-400 font-medium">
                <span>{currentLevel.title}</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-400">{currentLevel.biome.name}</span>
              </div>
              <div
                className="flex items-center gap-3 mt-1 text-xs text-slate-300 tabular-nums"
                style={{fontFamily: 'var(--font-mono), monospace'}}
              >
                <span>
                  ENEMIES: <strong className="text-white">{enemiesRemaining}</strong>/{totalEnemies}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  BULLETS USED: <strong className="text-white">{shotsFired}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  REDIRECTS: <strong className="text-amber-400">{redirectsUsed}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  WALL BOUNCES: <strong className="text-cyan-400">{ricochetsUsed}</strong>
                </span>
                {comboCount > 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-400 font-semibold">
                      CHAIN {comboCount}x
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Top-Center: Live Single-Bullet & Chrono Time-Stop Banner */}
            <div className="pointer-events-auto hidden lg:flex flex-col items-center bg-[#0b0f17]/90 border border-slate-800/90 rounded-lg px-5 py-2.5 max-w-xl">
              <div className="flex items-center gap-3 text-xs font-semibold tracking-wider">
                <span
                  className={
                    bulletState === 'TIME_STOPPED'
                      ? 'text-cyan-300'
                      : bulletState === 'CHAMBERED'
                      ? 'text-amber-400'
                      : bulletState === 'IN_FLIGHT'
                      ? 'text-amber-300'
                      : bulletState === 'RECALLING'
                      ? 'text-cyan-400'
                      : 'text-emerald-400'
                  }
                  style={{fontFamily: 'var(--font-display), sans-serif'}}
                >
                  {bulletState === 'TIME_STOPPED'
                    ? 'CHRONO FREEZE: TIME STOPPED (AIM & CLICK TO REDIRECT)'
                    : `BULLET STATUS: ${bulletState.replace('_', ' ')}`}
                </span>
                {bulletState === 'RELOADING' && (
                  <span
                    className="text-slate-400 tabular-nums"
                    style={{fontFamily: 'var(--font-mono), monospace'}}
                  >
                    ({reloadProgress}%)
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 text-center line-clamp-1">
                {statusBanner}
              </p>
            </div>

            {/* Top-Right: Quick System Controls */}
            <div className="pointer-events-auto flex items-center gap-2 bg-[#0b0f17]/90 border border-slate-800/90 rounded-lg p-1.5">
              <button
                onClick={handleResetLevel}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Reset Sector"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                onClick={toggleMute}
                className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer"
                title={muted ? 'Unmute Audio' : 'Mute Audio'}
                aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                onClick={() =>
                  setScreenState((prev) => (prev === 'paused' ? 'playing' : 'paused'))
                }
                className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded transition-colors cursor-pointer"
                title="Pause Game (Esc)"
                aria-label="Pause Game"
              >
                {screenState === 'paused' ? (
                  <Play className="w-4 h-4" />
                ) : (
                  <Pause className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* =================================================================
              UNIFIED COLLAPSIBLE BOTTOM CONTROL DOCK (Pinned Bottom-Center)
             ================================================================= */}
          <div className="pointer-events-auto mx-auto w-full max-w-[940px] flex flex-col items-center">
            <button
              onClick={() => setDockCollapsed((prev) => !prev)}
              className="flex items-center gap-1.5 px-3.5 py-1 bg-[#0b0f17]/95 border border-b-0 border-slate-800 rounded-t-lg text-[11px] font-medium text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Show Controls (H)</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Hide Controls (H)</span>
                </>
              )}
            </button>

            {!dockCollapsed && (
              <div className="w-full bg-[#0b0f17]/95 border border-slate-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-2xl">
                {/* Group 1: Single-Bullet Fire, Stop Time, Redirect & Recall Controls */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => simRef.current.triggerActionFn?.('fire_or_redirect')}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      bulletState === 'CHAMBERED'
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30'
                    }`}
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>
                      {bulletState === 'CHAMBERED'
                        ? 'Fire Single Bullet (Click)'
                        : bulletState === 'TIME_STOPPED'
                        ? 'Redirect & Resume (Click)'
                        : 'Redirect Mid-Flight (Click)'}
                    </span>
                  </button>

                  <button
                    onClick={() => simRef.current.triggerActionFn?.('toggle_timestop')}
                    disabled={bulletState !== 'IN_FLIGHT' && bulletState !== 'TIME_STOPPED'}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      bulletState === 'TIME_STOPPED'
                        ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                        : bulletState === 'IN_FLIGHT'
                        ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                        : 'bg-slate-900 text-slate-500 border border-slate-800 cursor-not-allowed'
                    }`}
                    title="Freeze time mid-flight to aim your next redirect (Space or Right-Click)"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {bulletState === 'TIME_STOPPED'
                        ? 'Time Stopped! Click to Launch'
                        : 'Stop Time & Aim (Space / R-Click)'}
                    </span>
                  </button>

                  <button
                    onClick={() => simRef.current.triggerActionFn?.('reverse')}
                    disabled={bulletState !== 'IN_FLIGHT' && bulletState !== 'TIME_STOPPED'}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      bulletState === 'IN_FLIGHT' || bulletState === 'TIME_STOPPED'
                        ? 'bg-slate-800 text-cyan-300 border border-cyan-500/40 hover:bg-slate-700'
                        : 'bg-slate-900 text-slate-500 border border-slate-800 cursor-not-allowed'
                    }`}
                    title="Reverse bullet polarity back to shooter (R)"
                  >
                    <CornerUpLeft className="w-3.5 h-3.5" />
                    <span>Recall (R)</span>
                  </button>
                </div>

                {/* Group 2: Sector Selector */}
                <div className="flex items-center gap-1 bg-slate-900/90 border border-slate-800 rounded-lg p-1">
                  <Layers className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-1 shrink-0" />
                  {LEVELS.map((lvl, idx) => (
                    <button
                      key={lvl.id}
                      onClick={() => handleSelectLevel(idx)}
                      className={`px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        levelIdx === idx
                          ? 'bg-amber-500 text-slate-950 font-bold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      S{lvl.id}
                    </button>
                  ))}
                </div>

                {/* Group 3: Camera View & Sandbox Spawner */}
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 bg-slate-900/90 border border-slate-800 rounded-lg p-1">
                    <Compass className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-1 shrink-0" />
                    {(
                      [
                        {id: 'tactical', label: 'Tactical'},
                        {id: 'follow_bullet', label: 'Follow'},
                        {id: 'overhead', label: 'Top-Down'},
                      ] as const
                    ).map((cam) => (
                      <button
                        key={cam.id}
                        onClick={() => setCameraPreset(cam.id)}
                        className={`px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          cameraPreset === cam.id
                            ? 'bg-slate-700 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>

                  {/* Sandbox Prop Spawner Selector */}
                  <div className="hidden xl:flex items-center gap-1 bg-slate-900/90 border border-slate-800 rounded-lg p-1">
                    <PlusCircle className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-1 shrink-0" />
                    {(
                      [
                        {id: 'none', label: 'Play'},
                        {id: 'sentinel', label: '+Bandit'},
                        {id: 'aegis', label: '+Knight'},
                        {id: 'barrel', label: '+Barrel'},
                        {id: 'deflector', label: '+Prism'},
                      ] as const
                    ).map((tool) => (
                      <button
                        key={tool.id}
                        onClick={() => setSandboxTool(tool.id)}
                        className={`px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          sandboxTool === tool.id
                            ? 'bg-cyan-500 text-slate-950 font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        title="Click on terrain to place custom mobile enemies or props"
                      >
                        {tool.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          3. PAUSE / TACTICAL BRIEF MODAL
         ===================================================================== */}
      {screenState === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0b0f17]/85 p-6 pointer-events-auto">
          <div className="w-full max-w-md bg-[#111827] border border-slate-800 rounded-xl p-6 shadow-2xl">
            <h2
              className="text-2xl font-bold text-white tracking-wide"
              style={{fontFamily: 'var(--font-display), sans-serif'}}
            >
              MISSION PAUSED
            </h2>
            <p className="text-xs text-amber-400 mt-1">{currentLevel.title}</p>
            <p className="text-sm text-slate-300 mt-3 leading-relaxed">
              {currentLevel.tacticalBrief}
            </p>

            <div className="mt-5 pt-4 border-t border-slate-800 space-y-2 text-xs text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">Move Shooter</span>
                <span className="font-mono text-white">WASD / Arrow Keys</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Fire / Redirect Mid-Flight</span>
                <span className="font-mono text-white">Left-Click on Arena</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Stop Time &amp; Aim Redirect</span>
                <span className="font-mono text-white">Space / Right-Click / F</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Curve Bullet Continuously</span>
                <span className="font-mono text-white">Q / E or Left / Right</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Reverse Bullet to Chamber</span>
                <span className="font-mono text-white">R Key</span>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                onClick={() => setScreenState('playing')}
                className="flex-1 py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-colors cursor-pointer"
              >
                Resume Mission
              </button>
              <button
                onClick={handleResetLevel}
                className="py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs rounded-lg transition-colors cursor-pointer"
              >
                Restart Sector
              </button>
              <button
                onClick={() => setScreenState('title')}
                className="py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-slate-400 font-medium text-xs rounded-lg border border-slate-800 transition-colors cursor-pointer"
              >
                Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          4. SECTOR VICTORY MODAL
         ===================================================================== */}
      {screenState === 'victory' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0b0f17]/85 p-6 pointer-events-auto">
          <div className="w-full max-w-md bg-[#111827] border border-slate-800 rounded-xl p-6 shadow-2xl">
            <div className="text-xs font-semibold text-emerald-400 tracking-wider">
              SECTOR CLEARED
            </div>
            <h2
              className="text-2xl font-bold text-white mt-1"
              style={{fontFamily: 'var(--font-display), sans-serif'}}
            >
              {currentLevel.title}
            </h2>

            <div
              className="mt-5 py-4 border-y border-slate-800 grid grid-cols-3 gap-4 text-center tabular-nums"
              style={{fontFamily: 'var(--font-mono), monospace'}}
            >
              <div>
                <div className="text-xs text-slate-400">Bullets Fired</div>
                <div className="text-xl font-bold text-white mt-0.5">{shotsFired}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Redirects</div>
                <div className="text-xl font-bold text-amber-400 mt-0.5">
                  {redirectsUsed}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Wall Ricochets</div>
                <div className="text-xl font-bold text-cyan-400 mt-0.5">
                  {ricochetsUsed}
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                onClick={handleNextLevel}
                className="flex-1 py-3 px-5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs tracking-wide rounded-lg transition-colors cursor-pointer"
                style={{fontFamily: 'var(--font-display), sans-serif'}}
              >
                {levelIdx + 1 < LEVELS.length ? 'NEXT SECTOR' : 'FINISH CAMPAIGN'}
              </button>
              <button
                onClick={handleResetLevel}
                className="py-3 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs rounded-lg transition-colors cursor-pointer"
              >
                Replay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          5. CAMPAIGN COMPLETE MODAL
         ===================================================================== */}
      {screenState === 'campaign_complete' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0b0f17]/90 p-6 pointer-events-auto">
          <div className="w-full max-w-lg bg-[#111827] border border-slate-800 rounded-xl p-8 shadow-2xl text-center">
            <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto mb-3" />
            <h2
              className="text-3xl font-bold text-white tracking-wide"
              style={{fontFamily: 'var(--font-display), sans-serif'}}
            >
              ALL SECTORS CONQUERED
            </h2>
            <p className="text-sm text-slate-300 mt-2 leading-relaxed">
              You have mastered Chrono Time-Stop, multi-wall ricochets, and single-bullet
              redirection across all 6 Mini-Character arenas. Best single-flight chain:{' '}
              <strong className="text-amber-400 tabular-nums">{bestCombo}x</strong>.
            </p>

            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                onClick={() => handleSelectLevel(0)}
                className="py-3 px-6 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs tracking-wide rounded-lg transition-colors cursor-pointer"
                style={{fontFamily: 'var(--font-display), sans-serif'}}
              >
                PLAY AGAIN FROM SECTOR 01
              </button>
              <button
                onClick={() => setScreenState('title')}
                className="py-3 px-5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs rounded-lg transition-colors cursor-pointer"
              >
                Return to Title
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
