import { guns } from "./catalog.ts";
import {
  layout,
  type Point,
  type Enemy,
  type Mission,
  type Prop,
} from "./levels.ts";
export const step = 1 / 120;
export const distance = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y);
export const unit = (a: Point, b: Point) => {
  const r = distance(a, b) || 1;
  return { x: (b.x - a.x) / r, y: (b.y - a.y) / r };
};
export const clamp = (v: number, n: number) => Math.max(-n, Math.min(n, v));
export type Signal =
  | "fire"
  | "turn"
  | "freeze"
  | "resume"
  | "hit"
  | "bounce"
  | "snap"
  | "recall"
  | "ready"
  | "clear"
  | "warp"
  | "shield";
export const phased = (e: Enemy, time: number) =>
  (e.kind === "Blink" || (e.kind === "King" && e.hp === 1)) && time % 3.4 > 2.1;
export const protectedByGuard = (e: Enemy, targets: Enemy[]) =>
  e.kind !== "Guard" &&
  targets.some((o) => o.kind === "Guard" && o.alive && distance(e, o) < 6);
export const gateOpen = (p: Prop, time: number) =>
  p.type === "gate" && time % 4 > 2;
export function local(p: Prop, a: Point) {
  const c = Math.cos(p.angle),
    s = Math.sin(p.angle),
    dx = a.x - p.x,
    dy = a.y - p.y;
  return { x: c * dx + s * dy, y: -s * dx + c * dy };
}
export function overlaps(p: Prop, a: Point, r: number) {
  const l = local(p, a);
  return Math.abs(l.x) < p.w / 2 + r && Math.abs(l.y) < p.h / 2 + r;
}
// Swept ray against the expanded oriented box. Distances are in arena units.
function slab(p: Prop, a: Point, v: Point, r: number) {
  const c = Math.cos(p.angle),
    s = Math.sin(p.angle),
    b = local(p, a);
  const dx = c * v.x + s * v.y,
    dy = -s * v.x + c * v.y;
  const w = p.w / 2 + r,
    h = p.h / 2 + r;
  if (
    (Math.abs(dx) < 1e-9 && Math.abs(b.x) > w) ||
    (Math.abs(dy) < 1e-9 && Math.abs(b.y) > h)
  )
    return;
  const tx = Math.abs(dx) < 1e-9 ? -Infinity : (-Math.sign(dx) * w - b.x) / dx;
  const ty = Math.abs(dy) < 1e-9 ? -Infinity : (-Math.sign(dy) * h - b.y) / dy;
  const far = Math.min(
    Math.abs(dx) < 1e-9 ? Infinity : tx + (2 * w) / Math.abs(dx),
    Math.abs(dy) < 1e-9 ? Infinity : ty + (2 * h) / Math.abs(dy),
  );
  const t = Math.max(tx, ty);
  if (t < -0.0001 || t > far) return;
  return {
    t,
    n:
      tx > ty
        ? { x: -Math.sign(dx) * c, y: -Math.sign(dx) * s }
        : { x: Math.sign(dy) * s, y: -Math.sign(dy) * c },
  };
}
function circle(a: Point, v: Point, b: Point, r: number) {
  const x = b.x - a.x,
    y = b.y - a.y,
    d = x * v.x + y * v.y,
    disc = r * r - (x * x + y * y - d * d);
  return d >= 0 && disc >= 0 ? Math.max(0, d - Math.sqrt(disc)) : Infinity;
}
export class Game {
  level: Mission;
  gun: number;
  ace: Point;
  ball: Point;
  aim: Point;
  v = { x: 0, y: -1 };
  mode: "ready" | "flight" | "frozen" | "return" | "reload" | "clear" = "ready";
  time = 0;
  remaining: number;
  charges: number;
  reload = 0;
  travel = 0;
  lock = 0;
  shots = 0;
  bends = 0;
  recalls = 0;
  snaps = 0;
  bounces = 0;
  streak = 0;
  best = 0;
  chain = 0;
  longest = 0;
  bank = 0;
  most = 0;
  kills = 0;
  practice = false;
  infinite = false;
  lesson = false;
  guided = false;
  immune = new Set<Enemy>();
  emit: (s: Signal, p: Point) => void = () => {};
  constructor(level: Mission, gun = 0, practice = false) {
    this.level = structuredClone(level);
    this.gun = gun;
    this.ace = { ...level.spawn };
    this.ball = { ...this.ace };
    this.aim = level.targets.length ? { ...level.targets[0] } : { x: 0, y: -4 };
    this.charges = level.cap;
    this.remaining = level.targets.length;
    this.practice = practice;
  }
  get medal() {
    return this.shots > this.level.shots
      ? 1
      : this.recalls || this.bends > this.level.bends
        ? 2
        : 3;
  }
  freeze() {
    if (this.mode === "flight" && this.charges) {
      this.mode = "frozen";
      this.emit("freeze", this.ball);
    } else if (this.mode === "frozen") {
      this.mode = "flight";
      this.emit("resume", this.ball);
    }
  }
  shoot() {
    if (distance(this.ball, this.aim) < 0.08) return;
    if (this.mode === "ready") {
      this.lesson = false;
      this.shots++;
      this.travel = 0;
      this.chain = this.bank = this.lock = 0;
      this.immune.clear();
      this.emit("fire", this.ace);
    } else if (this.mode === "frozen" && this.charges) {
      this.bends++;
      if (!this.infinite) this.charges--;
      this.emit("turn", this.ball);
    } else return;
    this.v = unit(this.ball, this.aim);
    this.mode = "flight";
  }
  recall() {
    if (this.mode !== "flight" && this.mode !== "frozen") return;
    this.mode = "return";
    this.recalls++;
    this.streak = 0;
    this.emit("recall", this.ball);
  }
  catch(manual: boolean) {
    this.mode = "reload";
    this.charges = this.level.cap;
    this.reload = this.gun === 2 ? 0.13 : this.gun === 3 ? 0.55 : 0.27;
    if (manual) {
      this.snaps++;
      if (this.chain) this.streak++;
      this.best = Math.max(this.best, this.streak);
      this.emit("snap", this.ace);
    }
    this.ball = { ...this.ace };
  }
  move(dx: number, dy: number) {
    if (this.mode === "frozen" || this.mode === "clear") return;
    for (const [mx, my] of [
      [dx, 0],
      [0, dy],
    ]) {
      if (!mx && !my) continue;
      const p = {
        x: clamp(this.ace.x + mx, 11.3),
        y: clamp(this.ace.y + my, 7.3),
      };
      if (
        !this.level.props.some(
          (b) =>
            b.type !== "portal" &&
            !gateOpen(b, this.time) &&
            overlaps(b, p, 0.44) &&
            !(
              overlaps(b, this.ace, 0.44) &&
              distance(b, p) > distance(b, this.ace)
            ),
        ) &&
        !this.level.targets.some((e) => e.alive && distance(e, p) < 1.05)
      )
        this.ace = p;
    }
    if (this.mode === "ready" || this.mode === "reload")
      this.ball = { ...this.ace };
  }
  tick(dt = step) {
    if (this.mode === "frozen" || this.mode === "clear") return;
    this.time += dt;
    for (const p of this.level.props)
      if (p.type === "slider") p.y = p.home + Math.sin(this.time) * 0.95;
    for (const e of this.level.targets)
      if (e.alive && e.kind === "Dash") {
        const x = e.home + Math.sin(this.time * e.speed) * 1.2;
        if (!this.level.props.some((p) => overlaps(p, { x, y: e.y }, 0.55)))
          e.x = x;
      }
    if (this.mode === "reload") {
      if ((this.reload -= dt) <= 0) {
        this.mode = "ready";

        if (!this.remaining && !this.practice) {
          const n = this.level.n;
          if (
            (n === 2 && !this.bends) ||
            (n === 3 && !this.snaps) ||
            (n === 4 && !this.bounces)
          ) {
            this.lesson = true;
            // Keep the same objects watched by the renderer.
            const lesson = layout(n);
            lesson.targets.forEach((target, i) =>
              Object.assign(this.level.targets[i], target),
            );
            this.ace = { ...lesson.spawn };
            this.ball = { ...this.ace };
            this.aim = { ...lesson.targets[0] };
            this.immune.clear();
            this.streak = 0;
            this.remaining = this.level.targets.length;
            this.guided = false;
          } else {
            this.mode = "clear";
            this.emit("clear", this.ace);
          }
        }
        if (this.mode === "ready") this.emit("ready", this.ace);
      }
    } else if (this.mode === "return") {
      const u = unit(this.ball, this.ace);
      if (distance(this.ball, this.ace) < 0.45) this.catch(false);
      else {
        this.ball.x += u.x * dt * 24;
        this.ball.y += u.y * dt * 24;
      }
    } else if (this.mode === "flight") this.advance(dt * guns[this.gun][2]);
  }
  hit(e: Enemy) {
    const list = this.level.targets;
    if (protectedByGuard(e, list)) {
      this.emit("shield", e);
      return;
    }
    if (e.kind === "Twins") {
      e.linked = this.time + 4;
      const pair = list.filter((o) => o.kind === "Twins" && o.alive);
      if (pair.some((o) => o.linked <= this.time)) {
        this.emit("hit", e);
        return;
      }
      for (const o of pair) this.kill(o);
    } else if (--e.hp <= 0) this.kill(e);
    else {
      this.emit("hit", e);
      if (e.kind === "Flip") {
        this.v.x *= -1;
        this.v.y *= -1;
        this.bounce();
      }
    }
  }
  kill(e: Enemy) {
    e.alive = false;
    this.remaining--;
    this.kills++;
    this.streak++;
    this.chain++;
    this.longest = Math.max(this.longest, this.chain);
    this.best = Math.max(this.best, this.streak);
    this.emit("hit", e);
    if (
      !this.practice &&
      !this.guided &&
      [2, 3].includes(this.level.n) &&
      this.charges &&
      (this.level.n === 2 || !this.remaining)
    ) {
      this.guided = true;
      this.freeze();
    }
  }
  bounce() {
    this.bounces++;
    this.bank++;
    this.most = Math.max(this.most, this.bank);
    this.emit("bounce", this.ball);
  }
  advance(length: number) {
    const b = this.ball,
      v = this.v;
    for (
      let iteration = 0;
      iteration < 16 && length > 1e-6 && this.mode === "flight";
      iteration++
    ) {
      for (const e of this.immune)
        if (distance(e, b) > 0.91) this.immune.delete(e);
      const tx = v.x ? (Math.sign(v.x) * 12 - b.x) / v.x : Infinity,
        ty = v.y ? (Math.sign(v.y) * 8 - b.y) / v.y : Infinity;
      let d = Math.min(tx, ty),
        normal = tx < ty ? { x: 1, y: 0 } : { x: 0, y: 1 };
      let portal: Prop | undefined, enemy: Enemy | undefined;
      for (const p of this.level.props) {
        if (gateOpen(p, this.time) || (p.type === "portal" && this.lock > 0))
          continue;
        const hit = slab(p, b, v, 0.12);
        if (hit && hit.t < d) {
          d = hit.t;
          normal = hit.n;
          portal = p.type === "portal" ? p : undefined;
        }
      }
      for (const e of this.level.targets) {
        if (!e.alive || this.immune.has(e) || phased(e, this.time)) continue;
        const t = circle(b, v, e, 0.86);
        if (t < d) {
          d = t;
          enemy = e;
          portal = undefined;
        }
      }
      const back =
        this.travel > 1.35
          ? circle(b, v, this.ace, guns[this.gun][4])
          : Infinity;
      const dist = Math.max(0, Math.min(length, d, back));
      b.x += v.x * dist;
      b.y += v.y * dist;
      this.travel += dist;
      this.lock -= dist;
      length -= dist;
      if (back <= dist) {
        this.catch(true);
        return;
      }
      if (d > dist + 1e-7) return;
      if (enemy) {
        this.immune.add(enemy);
        if (enemy.kind === "King" && enemy.hp === 2 && v.x < -0.2) {
          v.x *= -1;
          this.bounce();
        } else if (enemy.kind === "Brick" && v.y * enemy.dir < -0.2) {
          v.y *= -1;
          this.bounce();
        } else this.hit(enemy);
      } else if (portal) {
        const exit = this.level.props.find(
          (p) => p.type === "portal" && p !== portal,
        );
        if (exit) {
          b.x = exit.x;
          b.y = exit.y;
          this.emit("warp", b);
        }
        this.lock = 1.6;
      } else {
        const dot = 2 * (v.x * normal.x + v.y * normal.y);
        v.x -= dot * normal.x;
        v.y -= dot * normal.y;
        this.bounce();
      }
    }
  }
  // Reuse the collision integrator, including shields and portals, on a disposable snapshot.
  sight() {
    if (
      (this.mode !== "ready" && this.mode !== "frozen") ||
      distance(this.ball, this.aim) < 0.08
    )
      return [];
    const preview = Object.assign(Object.create(Game.prototype), this) as Game;
    preview.level = {
      ...this.level,
      targets: this.level.targets.map((e) => ({ ...e })),
    };
    preview.ball = { ...this.ball };
    preview.v = unit(this.ball, this.aim);
    preview.mode = "flight";
    preview.practice = true;
    preview.immune = new Set(
      preview.level.targets.filter((_, i) =>
        this.immune.has(this.level.targets[i]),
      ),
    );
    if (this.mode === "ready") preview.travel = preview.lock = 0;
    let left =
      this.gun === 5 && this.mode === "frozen"
        ? 4
        : (guns[this.gun][3] as number);
    const path = [{ ...this.ball, break: false }];
    preview.emit = (s, p) => {
      if (s === "bounce" || s === "warp") {
        path.push({ ...p, break: s === "warp" });
        if (--left < 0) preview.mode = "frozen";
      }
    };
    for (let i = 0; i < 32 && preview.mode === "flight"; i++)
      preview.advance(4);
    path.push({ ...preview.ball, break: false });
    return path;
  }
}
