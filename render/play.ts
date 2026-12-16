import * as T from "three";
import { arena, cube, disc, line, updateLine, v } from "./arena";
import { model, projectile, dispose } from "./cast";
import {
  type Game,
  gateOpen,
  phased,
  protectedByGuard,
  step,
  clamp,
  distance,
} from "../game/sim";
import { colors, enemies } from "../game/catalog";
import { enemy, prop, type Point, type Prop } from "../game/levels";
import type { Settings } from "../game/profile";
import { sound } from "../lib/audio";

export type Controls = {
  paused: boolean;
  stick: Point;
  tool: string;
  settings: Settings;
  kit: number[];
  message: (s: string) => void;
  change: () => void;
  finish: () => void;
  rebuild: () => void;
};
export function play(
  el: HTMLDivElement,
  source: T.Group,
  g: Game,
  c: Controls,
) {
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-14, 14, 10, -10, 0.05, 140);
  const renderer = new T.WebGLRenderer({
    antialias: c.settings.quality > 0,
    powerPreference: "high-performance",
  });
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-label", "Mission arena");
  el.append(canvas);
  const gl = renderer.getContext(),
    info = gl.getExtension("WEBGL_debug_renderer_info");
  const software =
    info &&
    /swiftshader|llvmpipe|software/i.test(
      gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
    );
  const low =
    c.settings.quality === 0 || (software && c.settings.quality === 1);
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = T.PCFShadowMap;
  const { props, light } = arena(scene, g.level);
  const kit = c.kit,
    hero = model(source, "Ace", kit),
    bullet = projectile(kit);
  const ground = disc(scene, 0x0b0d17, 0.77, 0.77, 0.023, 0.55);
  const base = disc(scene, 0xffcb40, 1, 0.095, 0.055);
  scene.add(hero, bullet);
  const arm = hero.getObjectByName("AceHand")!,
    scarf = hero.getObjectByName("Ribbon")!;
  const aim = disc(scene, 0xffed92, 0.4, 0.06, 0.08);
  const targetDot = disc(aim, 0xffffff, 0.07, 0.07, 0);
  targetDot.rotation.x = 0;
  const beam = Array.from({ length: 7 }, () => line(scene, 0xfff1b0, 0.95));
  const dots = new T.InstancedMesh(
    new T.SphereGeometry(0.053, 6, 4),
    new T.MeshBasicMaterial({ color: 0xffd05a }),
    250,
  );
  dots.frustumCulled = false;
  scene.add(dots);
  const trace = Array.from({ length: 3 }, () =>
    line(scene, colors[4][kit[4]], 0.86),
  );
  const path: T.Vector3[] = [];
  const units = g.level.targets.map((e) => {
    const obj = model(source, e.kind, kit);
    scene.add(obj);
    const size = e.kind === "King" ? 1.28 : 0.9;
    obj.scale.setScalar(size);
    const target = disc(
      scene,
      c.settings.contrast ? 0x063bff : 0xbf1d1d,
      0.84,
      0.095,
      0.042,
    );
    const dark = disc(scene, 0x130e1a, 0.76, 0.76, 0.024, 0.42);
    const shield = cube(scene, 0xffcb41, 0, 0, 0, 1.73, 1.2, 0.18, true);
    shield.material.transparent = true;
    shield.material.opacity = 0.7;
    const dots = Array.from({ length: e.hp }, (_, i) =>
      cube(
        scene,
        0xffe671,
        e.x + (i - (e.hp - 1) / 2) * 0.27,
        2.1 * size + 0.43,
        e.y,
        0.21,
        0.13,
        0.14,
        true,
      ),
    );
    const route = line(scene, 0x8a1018);
    if (e.kind === "Dash")
      updateLine(route, [v(e.x - 1.2, 0.08, e.y), v(e.x + 1.2, 0.08, e.y)]);
    const link = line(scene, 0xc231aa);
    const mats: T.MeshStandardMaterial[] = [];
    obj.traverse((o) => {
      if (o instanceof T.Mesh) mats.push(o.material);
    });
    return { e, obj, target, dark, shield, dots, route, link, mats };
  });
  // Transient expanding rings mark impacts. A catch reverses the wave.
  const waves = Array.from({ length: 6 }, () => ({
    ring: disc(scene, 0xffffff, 1, 0.047, 0.1),
    age: 1,
    inward: false,
  }));
  let waveIndex = 0;
  const bitGeo = new T.OctahedronGeometry(0.075);
  const bits = Array.from({ length: 64 }, () => {
    const o = new T.Mesh(bitGeo, new T.MeshBasicMaterial());
    o.visible = false;
    scene.add(o);
    return { o, u: v(0, 0, 0), life: 0 };
  });
  const w = g.level.world;
  const dust = Array.from({ length: 140 }, () =>
    v(Math.random() * 36 - 18, Math.random() * 12, Math.random() * 27 - 14),
  );
  const weather = new T.Points(
    new T.BufferGeometry().setFromPoints(dust),
    new T.PointsMaterial({
      size: w === 3 ? 0.095 : 0.055,
      color: [0xffc455, 0xaddaef, 0xffd766, 0xffffff, 0xa1eb83, 0xded1ff][w],
      opacity: 0.64,
      transparent: true,
    }),
  );
  scene.add(weather);
  let index = 0,
    kick = 0,
    shake = 0,
    last = performance.now(),
    acc = 0,
    beat = 0,
    nextBeat = 0,
    stamp = 0,
    drag = -1,
    walk = 0,
    finish = 0;
  const held = new Set<string>();
  let ratio = 1,
    frames = 0,
    epoch = last;
  function resize() {
    const width = el.clientWidth,
      height = el.clientHeight;
    ratio = width / Math.max(1, height);
    renderer.setPixelRatio(
      low
        ? Math.min(1, 850 / width)
        : Math.min(devicePixelRatio, [1, 1.55, 2][c.settings.quality]),
    );
    renderer.setSize(width, height);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(el);
  resize();
  function camera() {
    const mode = c.settings.camera;
    const follow = mode === 2 && g.mode === "flight";
    const victory =
      finish > 0 && !c.settings.reduced ? Math.max(0, 1 - finish / 0.52) : 0;
    const center = follow
      ? g.ball
      : { x: g.ace.x * victory * 0.3, y: g.ace.y * victory * 0.3 };
    const z = mode === 1 ? 0.001 : 16,
      x = mode === 1 ? 0 : 4;
    const zoom = follow ? 0.6 : 1 - victory * 0.23;
    const width = Math.max(14.65, (ratio < 1.1 ? 11.65 : 11.1) * ratio) * zoom;
    cam.left = -width;
    cam.right = width;
    cam.top = width / ratio;
    cam.bottom = -cam.top;
    const offset = ratio < 1 ? -0.7 : 0;
    cam.position.set(
      center.x + x + shake * (Math.random() - 0.5),
      mode === 1 ? 28 : 23,
      center.y + z + offset,
    );
    cam.lookAt(center.x, 0.5, center.y + offset);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
  camera();
  const ray = new T.Raycaster(),
    floor = new T.Plane(v(0, 1, 0), -1);
  function pointer(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect(),
      a = new T.Vector3();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      ),
      cam,
    );
    ray.ray.intersectPlane(floor, a);
    const scale = c.settings.sensitivity / 100;
    g.aim = {
      x: clamp(g.ball.x + (a.x - g.ball.x) * scale, 14),
      y: clamp(g.ball.y + (a.z - g.ball.y) * scale, 10),
    };
  }
  function edit() {
    const { x, y } = g.aim;
    if (Math.abs(x) > 11 || Math.abs(y) > 7) return;
    const m = g.level;
    if (
      c.tool !== "Remove" &&
      (distance(g.ace, g.aim) < 1.4 ||
        [...m.props, ...m.targets].some((o) => distance(o, g.aim) < 1.5))
    ) {
      c.message("Choose a clear spot");
      return;
    }
    if (c.tool === "Remove") {
      const closest = [...m.targets, ...m.props].sort(
        (a, b) => distance(a, g.aim) - distance(b, g.aim),
      )[0];
      if (closest && distance(closest, g.aim) < 2) {
        m.targets = m.targets.filter((e) => e !== closest);
        m.props = m.props.filter((p) => p !== closest);
      }
    } else if (enemies.some((k) => k === c.tool)) {
      m.targets.push(enemy(c.tool as (typeof enemies)[number], x, y));
    } else
      m.props.push(
        prop(
          x,
          y,
          1.2,
          2,
          c.tool as Prop["type"],
          c.tool === "mirror" ? 0.45 : 0,
        ),
      );
    g.remaining = m.targets.filter((e) => e.alive).length;
    c.rebuild();
  }
  const down = (e: PointerEvent) => {
    if (c.paused || drag !== -1) return;
    if (e.button === 2) {
      g.freeze();
      return;
    }
    pointer(e);
    if (c.tool) {
      edit();
      return;
    }
    if (e.pointerType === "mouse") {
      g.shoot();
      return;
    }
    drag = e.pointerId;
    canvas.setPointerCapture(drag);
  };
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointerdown = down;
  canvas.onpointermove = (e) => {
    if (!c.paused && (e.pointerType === "mouse" || e.pointerId === drag))
      pointer(e);
  };
  canvas.onpointerup = (e) => {
    if (e.pointerId === drag) {
      drag = -1;
      if (!c.paused) {
        pointer(e);
        g.shoot();
      }
    }
  };
  canvas.onpointercancel = () => {
    drag = -1;
  };
  const key = (e: KeyboardEvent) => {
    if (e.type === "keydown" && !c.paused) held.add(e.code);
    else held.delete(e.code);
  };
  window.addEventListener("keydown", key);
  window.addEventListener("keyup", key);
  g.emit = (s, p) => {
    if (s === "fire") {
      sound.playShoot(g.gun);
      kick = 0.23;
      path.length = 0;
    }
    if (s === "freeze") sound.playTimeStop();
    if (s === "resume") sound.playTimeResume();
    if (s === "turn") sound.playRedirect();
    if (s === "bounce") sound.playRicochet(w);
    if (s === "shield") c.message("Hit Guard first");
    if (s === "hit") {
      sound.playHitTarget(g.chain);
      if (g.chain >= 2)
        c.message(
          g.chain === 2
            ? "Double!"
            : g.chain === 3
              ? "Triple!"
              : g.chain + " hits!",
        );
    }
    if (s === "snap") {
      kick = 0.4;
      sound.playReload();
      c.message("Snap!");
    }
    if (s === "recall") sound.playReverse();
    if (s === "turn") path.unshift(v(p.x, 1, p.y));
    if (s === "warp") path.length = 0;
    if (s === "clear") {
      finish = 0.43;
      sound.playVictory();
    }
    if (s === "ready" && g.lesson) c.message("Try the lesson again");
    if (["fire", "hit", "bounce", "turn", "snap", "warp"].includes(s)) {
      if (!c.settings.reduced) {
        const effect = waves[waveIndex++ % waves.length];
        effect.age = 0;
        effect.inward = s === "snap";
        effect.ring.position.set(p.x, s === "turn" ? 0.94 : 0.1, p.y);
        effect.ring.material.color.setHex(
          s === "turn" ? 0x45ffff : s === "hit" ? 0xff572e : colors[3][kit[3]],
        );
      }
      shake = c.settings.reduced ? 0 : c.settings.shake * 0.006;
      for (
        let i = 0;
        i < (c.settings.reduced ? 2 : s === "hit" ? 20 : 9);
        i++
      ) {
        const b = bits[index++ % bits.length];
        b.o.visible = true;
        b.o.position.set(p.x, 1, p.y);
        b.o.material.color.setHex(
          s === "turn" ? 0x46ffff : s === "hit" ? 0xff3b21 : colors[3][kit[3]],
        );
        b.u.set(
          (Math.random() - 0.5) * 8,
          Math.random() * 6,
          (Math.random() - 0.5) * 8,
        );
        b.life = 0.22 + Math.random() * 0.25;
      }
    }
    c.change();
  };
  let lastSight = "";
  function draw(dt: number) {
    const frozen = g.mode === "frozen",
      active = g.mode === "flight" || g.mode === "return" || frozen;
    const t = g.time;
    for (const wave of waves) {
      const r = wave.ring;
      r.visible = wave.age < 1;
      if (!r.visible) continue;
      const k = wave.inward ? 1 - wave.age : wave.age;
      r.scale.setScalar(0.15 + k * 1.6);
      r.material.opacity = 1 - wave.age;
      if (!frozen) wave.age += dt * 3.2;
    }
    canvas.style.filter = frozen ? "saturate(.42) contrast(1.1)" : "";
    hero.position.set(g.ace.x, 0.025, g.ace.y);
    base.position.set(g.ace.x, 0.055, g.ace.y);
    ground.position.set(g.ace.x, 0.02, g.ace.y);
    const facing = active ? g.ball : g.aim;
    hero.rotation.y = Math.atan2(facing.x - g.ace.x, facing.y - g.ace.y);
    hero.position.y +=
      Math.abs(Math.sin(walk)) * 0.06 + Math.sin(t * 2) * 0.014;
    for (const side of ["Left", "Right"])
      hero.getObjectByName("Ace" + side)!.rotation.x =
        (side === "Left" ? 1 : -1) * Math.sin(walk) * 0.52;
    scarf.rotation.y = Math.sin(t * 4) * 0.29;
    scarf.rotation.x = 0.25 * Math.sin(t * 3.4);
    arm.rotation.x = -1.57 - kick * 1.4;
    hero.getObjectByName("AceOff")!.rotation.x = finish ? -2.4 : -0.3 - kick;
    shake *= 0.72;
    kick = Math.max(0, kick - dt * 1.9);
    props.forEach((obj, i) => {
      const p = g.level.props[i];
      obj.position.z = p.y;
      obj.position.y = gateOpen(p, t) ? -1.14 : 0;
      if (p.type === "portal") obj.rotation.y = t;
    });
    for (const {
      e,
      obj,
      target,
      dark,
      shield,
      dots,
      route,
      link,
      mats,
    } of units) {
      obj.visible = target.visible = dark.visible = e.alive;
      route.visible = e.alive && e.kind === "Dash";
      shield.visible = link.visible = false;
      dots.forEach(
        (d, i) => (d.visible = e.alive && i < e.hp && dots.length > 1),
      );
      if (!e.alive) continue;
      obj.position.set(e.x, 0.02 + Math.sin(t * 2.8 + e.y) * 0.025, e.y);
      obj.rotation.y =
        e.kind === "Dash"
          ? Math.sign(Math.cos(e.speed * t)) * 1.35
          : e.dir === 1
            ? 0
            : Math.PI;
      const phase = phased(e, t) || e.linked > t;
      for (const m of mats) {
        m.transparent = phase;
        m.opacity = phase ? 0.27 : 1;
      }
      if (e.kind === "Dash") {
        obj.getObjectByName("DashLeft")!.rotation.x = 0.55 * Math.sin(t * 9);
        obj.getObjectByName("DashRight")!.rotation.x = -0.55 * Math.sin(t * 9);
      }
      dark.position.set(e.x, 0.025, e.y);
      target.position.set(e.x, 0.04, e.y);
      if (e.kind === "Brick" || (e.kind === "King" && e.hp === 2)) {
        shield.visible = true;
        shield.position.set(
          e.x + (e.kind === "King" ? 0.87 : 0),
          0.95,
          e.y + (e.kind === "Brick" ? e.dir * 0.79 : 0),
        );
        shield.rotation.y = e.kind === "King" ? Math.PI / 2 : 0;
      }
      const other =
        e.kind === "Twins"
          ? g.level.targets.find((o) => o.kind === "Twins" && o !== e)
          : protectedByGuard(e, g.level.targets)
            ? g.level.targets.find((o) => o.kind === "Guard" && o.alive)
            : null;
      if (other) {
        link.visible = true;
        updateLine(link, [v(e.x, 1, e.y), v(other.x, 1, other.y)]);
      }
    }
    bullet.visible = active;
    bullet.position.set(g.ball.x, 1, g.ball.y);
    bullet.rotation.set(t * 7, t * 5, t);
    if (active && !frozen) {
      path.unshift(bullet.position.clone());
      if (path.length > 26) path.pop();
    }
    trace.forEach((l, i) => {
      l.visible = active && path.length > 1;
      if (!l.visible) return;
      const type = kit[4];
      l.material.color.setHex(
        type === 7 ? 0x5514bb : i === 0 ? colors[3][kit[3]] : colors[4][type],
      );
      if (type === 6) l.material.color.setHSL((t + i / 3) % 1, 0.94, 0.62);
      updateLine(
        l,
        path.map((p, j) =>
          v(
            p.x,
            p.y +
              i * 0.052 +
              (type === 2
                ? Math.sin(j * 81 + i) * 0.12
                : type === 5
                  ? Math.sin(t * 15 + j) * 0.12
                  : 0),
            p.z,
          ),
        ),
      );
    });
    aim.visible = g.mode === "ready" || frozen || !!c.tool;
    aim.position.set(g.aim.x, 1, g.aim.y);
    const signature = [
      g.mode,
      g.aim.x,
      g.aim.y,
      g.ace.x,
      g.ace.y,
      Math.floor(t * 12),
    ].join("/");
    if (signature !== lastSight) {
      lastSight = signature;
      const points = g.sight();
      let idx = 0;
      dots.material.color.setHex(frozen ? 0x32ffff : 0xffd954);
      beam.forEach((l, i) => {
        const end = points[i + 1];
        l.visible = !!end && !end.break;
        if (!l.visible) return;
        l.material.color.setHex(frozen ? 0x2bffff : 0xffd853);
        l.material.opacity = i === 0 ? 1 : 0.6;
        const a = points[i],
          d = distance(a, end);
        for (let j = 0.35; j < d && idx < 250; j += 0.46)
          dots.setMatrixAt(
            idx++,
            new T.Matrix4().makeTranslation(
              a.x + ((end.x - a.x) * j) / d,
              1,
              a.y + ((end.y - a.y) * j) / d,
            ),
          );
        updateLine(l, [v(a.x, 1, a.y), v(end.x, 1, end.y)]);
      });
      dots.count = idx;
      dots.instanceMatrix.needsUpdate = true;
    }
    if (!frozen)
      for (const b of bits)
        if (b.o.visible) {
          b.life -= dt;
          b.o.position.addScaledVector(b.u, dt);
          b.u.y -= 14 * dt;
          b.o.scale.setScalar(Math.max(0.01, b.life * 4));
          if (b.life <= 0) b.o.visible = false;
        }
    if (!c.settings.reduced && !frozen) {
      dust.forEach((p) => {
        p.y -= dt * (w === 1 ? 12 : w === 3 ? 1 : 0.35);
        if (p.y < 0) p.y = 12;
      });
      weather.geometry.setFromPoints(dust);
    }
    camera();
    renderer.render(scene, cam);
  }
  renderer.setAnimationLoop((now) => {
    if (low && now - last < 31) return;
    const dt = Math.min(0.17, (now - last) / 1000);
    last = now;
    if (c.paused) {
      held.clear();
      return;
    }
    const axis = (k: string) => Number(held.has("Key" + k));
    const dx = axis("D") - axis("A") + c.stick.x,
      dy = axis("S") - axis("W") + c.stick.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    acc += Math.max(0, dt);
    while (acc >= step) {
      if (dx || dy) {
        g.move((dx * step * 6) / len, (dy * step * 6) / len);
        if (g.mode !== "frozen") walk += step * 11;
      } else walk = 0;
      g.tick();
      acc -= step;
    }
    if (now > nextBeat) {
      sound.beat(beat++, w, g.level.n % 10 === 0, g.mode === "frozen");
      nextBeat = now + (g.level.n % 10 === 0 ? 240 : 390);
    }
    draw(dt);
    if (finish > 0 && (finish -= dt) <= 0) c.finish();
    if (now > stamp) {
      c.change();
      stamp = now + 180;
    }
    if (++frames >= 80) {
      if (
        c.settings.quality === 1 &&
        now - epoch > 2500 &&
        renderer.getPixelRatio() > 1
      )
        renderer.setPixelRatio(1);
      epoch = now;
      frames = 0;
    }
  });
  return () => {
    g.emit = () => {};
    renderer.setAnimationLoop(null);
    observer.disconnect();
    window.removeEventListener("keydown", key);
    window.removeEventListener("keyup", key);
    dispose(scene);
    light.shadow.dispose();
    renderer.dispose();
    canvas.remove();
  };
}
