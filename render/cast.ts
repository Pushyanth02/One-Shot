import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { asset, colors, guns, enemies } from "../game/catalog";
import { disc, v } from "./arena";
let cache: Promise<T.Group> | undefined;
export function loadCast() {
  cache ??= new GLTFLoader()
    .loadAsync(asset("cast.glb"))
    .then((g) => g.scene)
    .catch((e) => {
      cache = undefined;
      throw e;
    });
  return cache;
}
export function model(src: T.Group, name: string, kit: number[]) {
  const node = src.getObjectByName(name)!.clone(true);
  const enemyIndex = enemies.findIndex((e) => e === name);
  node.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    o.geometry = o.geometry.clone();
    const mat = (o.material = o.material.clone() as T.MeshStandardMaterial);
    o.castShadow = true;
    o.receiveShadow = true;
    if (mat.name === "Coat") mat.color.setHex(colors[2][kit[2]]);
    if (mat.name === "Finish") {
      mat.color.setHex(colors[1][kit[1]]);
      mat.metalness = kit[1] === 1 ? 0.87 : 0.33;
    }
    if (mat.name === "Plate")
      mat.color.setHex(
        [
          0xec3126, 0xff6132, 0x942732, 0xad3da2, 0xa13333, 0x6644e5, 0xb11c48,
          0xc22a18,
        ][enemyIndex],
      );
    if (mat.name === "Glow") {
      mat.emissive.setHex(enemyIndex >= 0 ? 0xff4721 : 0xffae19);
      mat.emissiveIntensity = 1.1;
    }
  });
  if (name === "Ace") {
    const hand = node.getObjectByName("AceHand")!;
    const gun = model(src, guns[kit[0]][0], kit);
    gun.position.set(0, -0.61, 0.07);
    gun.rotation.x = Math.PI / 2;
    hand.add(gun);
    hand.rotation.x = -Math.PI / 2;
    node.getObjectByName("AceOff")!.rotation.x = -0.3;
  }
  return node;
}
export function projectile(kit: number[]) {
  const g = new T.Group(),
    color = colors[3][kit[3]],
    type = kit[3];
  const core = new T.Mesh(
    [2, 4, 9].includes(type)
      ? new T.OctahedronGeometry(0.27)
      : new T.SphereGeometry(0.2, 12, 10),
    new T.MeshBasicMaterial({ color: type === 7 ? 0x17102c : 0xfffaeb }),
  );
  g.add(core);
  for (let i = 0; i < 2 + (type % 3); i++) {
    const ring = new T.Mesh(
      new T.TorusGeometry(0.26 + i * 0.052, 0.03, 6, 24),
      new T.MeshBasicMaterial({ color }),
    );
    ring.rotation.y = (i * Math.PI) / 3;
    ring.rotation.x = i * 0.81;
    g.add(ring);
  }
  return g;
}
export function dispose(root: T.Object3D) {
  root.traverse((obj) => {
    if (
      obj instanceof T.Mesh ||
      obj instanceof T.Line ||
      obj instanceof T.Points
    ) {
      obj.geometry.dispose();
      obj.material.map?.dispose();
      obj.material.dispose();
    }
    if (obj instanceof T.DirectionalLight) obj.shadow.dispose();
  });
}
export function lockerScene(
  el: HTMLDivElement,
  src: T.Group,
  kit: number[],
  tab: number,
  reduced: boolean,
) {
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(32, 1, 0.01, 50),
    r = new T.WebGLRenderer({ alpha: true, antialias: true });
  r.setPixelRatio(Math.min(2, devicePixelRatio));
  el.append(r.domElement);
  const root = new T.Group();
  scene.add(root);
  const hero = tab === 2,
    bullet = tab >= 3;
  const obj = bullet
    ? projectile(kit)
    : model(src, hero ? "Ace" : guns[kit[0]][0], kit);
  if (hero) {
    obj.position.y = -1;
    obj.getObjectByName("AceHand")!.rotation.x = -0.54;
  } else if (!bullet) {
    obj.scale.setScalar(1.8);
    obj.position.z = -0.66;
    obj.rotation.x = -0.19;
  } else obj.scale.setScalar(1.65);
  root.add(obj);
  root.rotation.y = hero ? -0.56 : 1.25;
  const light = new T.DirectionalLight(0xffeed5, 3);
  light.position.set(-2, 5, 4);
  scene.add(light, new T.HemisphereLight(0xffffff, 0xecd3d3, 2));
  cam.position.set(0, 0.6, 5);
  cam.lookAt(0, 0, 0);
  const base = disc(scene, 0xffb62b, 1, 0.02, -1.05);
  const streaks = Array.from({ length: 30 }, (_, i) => {
    const dot = new T.Mesh(
      new T.IcosahedronGeometry(0.065, 0),
      new T.MeshBasicMaterial({ color: colors[4][kit[4]] }),
    );
    root.add(dot);
    dot.visible = tab === 4;
    dot.position.copy(v(Math.sin(i) * 0.1, 0.25 * Math.sin(i / 4), -i * 0.07));
    return dot;
  });
  let drag = false,
    x = 0;
  el.onpointerdown = (e) => {
    el.setPointerCapture(e.pointerId);
    drag = true;
    x = e.clientX;
  };
  el.onpointermove = (e) => {
    if (drag) {
      root.rotation.y += (e.clientX - x) * 0.02;
      x = e.clientX;
    }
  };
  el.onlostpointercapture = () => (drag = false);
  const size = () => {
    cam.aspect = el.clientWidth / Math.max(el.clientHeight, 1);
    cam.updateProjectionMatrix();
    r.setSize(el.clientWidth, el.clientHeight);
  };
  const observer = new ResizeObserver(size);
  observer.observe(el);
  size();
  r.setAnimationLoop((t) => {
    if (!drag && !reduced) root.rotation.y += 0.004;
    if (!reduced) {
      base.material.opacity = 0.5 + 0.3 * Math.sin(t * 0.002);
      streaks.forEach((o, i) =>
        o.scale.setScalar(1 + 0.45 * Math.sin(i + t * 0.01)),
      );
    }
    r.render(scene, cam);
  });
  return () => {
    observer.disconnect();
    el.onpointerdown = el.onpointermove = el.onlostpointercapture = null;
    r.setAnimationLoop(null);
    dispose(scene);
    r.dispose();
    r.domElement.remove();
  };
}
