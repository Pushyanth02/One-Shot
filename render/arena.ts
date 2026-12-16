import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { random, type Mission } from "../game/levels";
import { worlds } from "../game/catalog";
const palettes = [
  [0x19222f, 0x87929a, 0x374254, 0xffae2d, 0xffe7bf],
  [0x171f44, 0x636e95, 0x292e51, 0x5dedff, 0xff95cd],
  [0x9b5133, 0xd8ab79, 0x89543f, 0xffde85, 0xffbf71],
  [0x567895, 0xb3dded, 0x527097, 0x64ffff, 0xe2f6ff],
  [0x203c3c, 0x98a888, 0x374f4b, 0xffec9a, 0xffdc93],
  [0x413861, 0xb9a9bf, 0x49436b, 0xb9ffff, 0xffbfbd],
];
export const palette = (world: number) => palettes[world];
export const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
export function cube(
  parent: T.Object3D,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  bright = false,
) {
  const block = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    bright
      ? new T.MeshBasicMaterial({ color })
      : new T.MeshStandardMaterial({ color }),
  );
  block.position.set(x, y, z);
  block.castShadow = !bright;
  block.receiveShadow = true;
  parent.add(block);
  return block;
}
export function disc(
  parent: T.Object3D,
  color: number,
  r: number,
  width: number,
  height: number,
  alpha = 1,
) {
  const mesh = new T.Mesh(
    new T.RingGeometry(Math.max(0, r - width), r, 48),
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: alpha,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = height;
  parent.add(mesh);
  return mesh;
}
export function line(parent: T.Object3D, color: number, opacity = 1) {
  const line = new T.Line(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color, transparent: true, opacity }),
  );
  parent.add(line);
  return line;
}
export function updateLine(l: T.Line, points: T.Vector3[]) {
  const attr = l.geometry.getAttribute("position");
  if (!attr || attr.count < points.length) {
    l.geometry.dispose();
    l.geometry = new T.BufferGeometry().setFromPoints(points);
  } else points.forEach((v, i) => attr.setXYZ(i, v.x, v.y, v.z));
  l.geometry.getAttribute("position").needsUpdate = true;
  l.geometry.setDrawRange(0, points.length);
  l.frustumCulled = false;
}
function floorPaint(m: Mission) {
  const c = document.createElement("canvas");
  c.width = 1536;
  c.height = 1024;
  const ctx = c.getContext("2d")!,
    rnd = random(m.n);
  ctx.scale(64, 64);
  const base = new T.Color(palettes[m.world][1]);
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 8; j++) {
      ctx.fillStyle = "#28303a";
      ctx.fillRect(i * 2, j * 2, 2, 2);
      ctx.fillStyle =
        "#" +
        base
          .clone()
          .multiplyScalar(0.91 + rnd() * 0.14)
          .getHexString();
      ctx.fillRect(i * 2 + 0.004, j * 2 + 0.004, 1.984, 1.984);
      ctx.fillStyle = "#11182244";
      for (const x of [0.08, 1.92])
        for (const y of [0.08, 1.92])
          ctx.fillRect(i * 2 + x, j * 2 + y, 0.033, 0.033);
    }
  ctx.fillStyle = "#09153212";
  for (let i = 0; i < 32000; i++)
    ctx.fillRect(rnd() * 24, rnd() * 16, rnd() * 0.04, 0.023);
  ctx.strokeStyle = "#fff4d477";
  ctx.lineWidth = 0.05;
  ctx.strokeRect(0.52, 0.52, 22.96, 14.96);
  ctx.setLineDash([0.24, 0.28]);
  ctx.strokeRect(0.65, 0.65, 22.7, 14.7);
  ctx.fillStyle = "#ffffff3b";
  ctx.font = "bold 1.8px sans-serif";
  ctx.fillText(String(m.n).padStart(2, "0"), 1, 2.45);
  ctx.font = "bold .35px sans-serif";
  ctx.fillText(worlds[m.world].toUpperCase(), 1.1, 2.95);
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(i % 2 ? 22 : 1, i < 2 ? 0.12 : 15.62);
    ctx.transform(1, 0, -0.5, 1, 0, 0);
    for (let j = 0; j < 10; j++) {
      ctx.fillStyle = j % 2 ? "#f5ae36" : "#212937";
      ctx.fillRect(0.2 * j, 0, 0.2, 0.28);
    }
    ctx.restore();
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
// Batch the fixed scenery by material to keep draw calls independent of detail.
function batch(group: T.Group) {
  const batches = new Map<
    string,
    { geometry: T.BufferGeometry[]; mat: T.Material }
  >();
  for (const child of [...group.children]) {
    if (!(child instanceof T.Mesh)) continue;
    const mat = child.material,
      key = mat.type + mat.color.getHexString();
    child.updateMatrix();
    if (!batches.has(key)) batches.set(key, { geometry: [], mat });
    const bucket = batches.get(key)!;
    bucket.geometry.push(child.geometry.applyMatrix4(child.matrix));
    if (mat !== bucket.mat) mat.dispose();
    group.remove(child);
  }
  for (const { geometry, mat } of batches.values()) {
    const obj = new T.Mesh(mergeGeometries(geometry), mat);
    obj.receiveShadow = true;
    obj.castShadow = mat instanceof T.MeshStandardMaterial;
    group.add(obj);
    geometry.forEach((g) => g.dispose());
  }
}
export function arena(scene: T.Scene, m: Mission) {
  const w = m.world,
    [bg, , wall, trim, sun] = palettes[w],
    rnd = random(m.n * 857);
  scene.background = new T.Color(bg);
  scene.fog = new T.FogExp2(bg, 0.009);
  const sky = new T.HemisphereLight(0xe7f2ff, 0xc6bfcf, 1.68);
  scene.add(sky);
  const light = new T.DirectionalLight(sun, 2.35);
  light.position.set(-10, 16, -9);
  light.castShadow = true;
  Object.assign(light.shadow.camera, {
    left: -19,
    right: 19,
    top: 19,
    bottom: -19,
    near: 1,
    far: 55,
  });
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.normalBias = 0.034;
  scene.add(light);
  const floor = new T.Mesh(
    new T.PlaneGeometry(24.28, 16.28),
    new T.MeshStandardMaterial({ map: floorPaint(m), roughness: 0.83 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const env = new T.Group();
  scene.add(env);
  cube(env, wall, 0, -1.5, 0, 25.4, 2.96, 17.4);
  for (const s of [-1, 1]) {
    for (let i = -11; i <= 11; i += 2) {
      const h = s < 0 ? 1 : 0.42;
      cube(env, wall, i, h / 2, 8.39 * s, 1.97, h, 0.62);
      cube(env, 0x161f2c, i, h, 8.39 * s, 1.97, 0.075, 0.58);
      cube(
        env,
        trim,
        i,
        h + 0.044,
        8.35 * s,
        i % 3 ? 0.74 : 1.82,
        0.03,
        0.11,
        true,
      );
    }
    for (let j = -7; j <= 7; j += 2) {
      cube(env, wall, 12.42 * s, 0.42, j, 0.65, 0.9, 1.94);
      cube(env, trim, 12.35 * s, 0.883, j, 0.12, 0.05, 1.7, true);
    }
    for (const x of [-12, 12]) {
      cube(env, 0x202533, x, 0.4, s * 8.45, 1.24, 1.6, 1.06);
      cube(env, trim, x, 1.22, s * 8.45, 0.68, 0.09, 0.42, true);
    }
  }
  for (let i = -5; i <= 5; i++)
    for (let j = -4; j <= 4; j++) {
      const x = i * 4.2,
        z = j * 4.3;
      if (Math.abs(x) < 14 && Math.abs(z) < 11) continue;
      const h = rnd() * 4 - 3.8;
      cube(env, wall, x, h - 6, z, 3.9, 12, 4);
      if (w === 1 || w === 5) {
        for (let r = 0; r < 8; r++)
          for (let k = 0; k < 4; k++)
            if (rnd() > 0.42)
              cube(
                env,
                k % 2 ? trim : sun,
                x - 1.4 + 0.95 * k,
                h - 1 - r * 0.9,
                z + 2,
                0.65,
                0.26,
                0.02,
                true,
              );
      }
      if (w === 4 || w === 3 || w === 2) {
        for (let j = 0; j < 4; j++) {
          const tree = new T.Mesh(
            w === 4
              ? new T.ConeGeometry(1.15, 3, 7).toNonIndexed()
              : new T.DodecahedronGeometry(1.4),
            new T.MeshStandardMaterial({
              color:
                w === 4
                  ? j % 2
                    ? 0x326249
                    : 0x4c704a
                  : w === 3
                    ? 0xdbf8ff
                    : 0xac6246,
            }),
          );
          tree.position.set(x + rnd() * 3 - 1, h + 0.5, z + rnd() * 3 - 1);
          env.add(tree);
        }
      } else {
        cube(env, 0x1c2635, x, h + 0.4, z, 2.5, 0.8, 1.6);
        for (let k = 0; k < 7; k++)
          cube(env, 0x606872, x - 0.9 + 0.3 * k, h + 0.82, z, 0.12, 0.05, 1.2);
        if (rnd() < 0.4) cube(env, trim, x, h + 1.6, z, 0.06, 3, 0.06);
      }
    }
  batch(env);
  const props = m.props.map((p) => {
    const g = new T.Group();
    scene.add(g);
    g.position.set(p.x, 0, p.y);
    g.rotation.y = -p.angle;
    if (p.type === "portal") {
      for (let i = 0; i < 3; i++)
        disc(g, 0xae39ff, 0.8 - i * 0.15, 0.1, 0.08 + i * 0.22);
      disc(g, 0x190d37, 0.68, 0.68, 0.04);
    } else {
      const accent = p.type === "box" ? trim : 0x3bfffd;
      cube(g, wall, 0, 0.53, 0, p.w, 1.1, p.h);
      cube(g, accent, 0, 1.08, 0, p.w, 0.09, p.h, true);
      cube(g, 0x263343, 0, 1.14, 0, p.w - 0.18, 0.08, p.h - 0.18);
      for (let i = 0; i < 3; i++)
        cube(
          g,
          accent,
          0,
          1.19,
          -0.2 + i * 0.2,
          Math.min(0.59, p.w * 0.6),
          0.024,
          0.062,
          true,
        );
    }
    return g;
  });
  return { props, light };
}
