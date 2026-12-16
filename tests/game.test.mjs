import { test } from "node:test";
import assert from "node:assert/strict";
import { Game, step } from "../game/sim.ts";
import { mission, verify } from "../game/generator.ts";
import { enemy, prop } from "../game/levels.ts";
import { fresh, reward, parseSave, equip, owns } from "../game/profile.ts";
import { items, guns, capacity } from "../game/catalog.ts";
function ticks(g, n) {
  for (let i = 0; i < n; i++) g.tick();
}
function shot(g, x, y) {
  g.aim = { x, y };
  g.shoot();
}
function when(g, test, n = 800) {
  while (!test() && n-- > 0) g.tick();
  assert.ok(test());
}
test("generated missions replay identically and Pip can achieve gold", () => {
  for (const n of [
    ...Array.from({ length: 1000 }, (_, i) => i + 7),
    10000,
    100000,
  ]) {
    const m = mission(n);
    assert.deepEqual(m, mission(n));
    assert.equal(m.cap, capacity(n));
    assert.equal(verify(m), m.shots);
    assert.ok(m.targets.length >= 3 && m.targets.length <= 16);
  }
});
test("one projectile, freeze, resume, turn and harmless recall", () => {
  for (let i = 0; i < guns.length; i++) {
    const g = new Game(mission(1), i);
    shot(g, 4, -2);
    ticks(g, 9);
    g.freeze();
    const pos = { ...g.ball },
      t = g.time;
    ticks(g, 100);
    assert.equal(g.time, t);
    assert.deepEqual(g.ball, pos);
    g.freeze();
    assert.equal(g.charges, 1);
    g.freeze();
    shot(g, -1, 7);
    shot(g, 1, 4);
    assert.equal(g.shots, 1);
    assert.equal(g.charges, 0);
    g.streak = 4;
    g.recall();
    ticks(g, 150);
    assert.equal(g.mode, "ready");
    assert.equal(g.streak, 0);
    assert.equal(g.charges, 1);
    assert.equal(g.remaining, 1);
  }
});
test("all six tutorials have Pip gold routes", () => {
  for (let n = 1; n <= 6; n++) {
    const g = new Game(mission(n));
    function back() {
      g.aim = { ...g.ace };
      g.shoot();
      when(g, () => ["ready", "clear"].includes(g.mode));
    }
    if (n === 1) {
      shot(g, 4, -2);
      when(g, () => !g.remaining);
      g.freeze();
      back();
    }
    if (n === 2) {
      shot(g, -5, -3);
      when(g, () => g.mode === "frozen");
      // Choose a bank that crosses the second Dot and travels back via the rails.
      shot(g, 6, 1.52);
      when(g, () => g.mode === "clear", 650);
    }
    if (n === 3) {
      shot(g, 4, -2);
      when(g, () => g.mode === "frozen");
      back();
    }
    if (n === 4) {
      shot(g, 0, -8);
      when(g, () => !g.remaining);
      g.freeze();
      shot(g, 0, -8);
      when(g, () => g.mode === "clear");
    }
    if (n === 5) {
      for (const e of g.level.targets) {
        const direction = e.x === -5 ? -1 : 1;
        const x = e.x;
        while (Math.abs(g.ace.x - x) > 0.001) {
          g.move(direction * Math.min(0.05, Math.abs(g.ace.x - x)), 0);
          g.tick();
        }
        when(
          g,
          () =>
            Math.abs(Math.sin(e.speed * (g.time + Math.abs(e.y - 5) / 11))) <
            0.3,
        );
        shot(g, x, -7);
        when(g, () => ["ready", "clear"].includes(g.mode));
      }
    }
    if (n === 6) {
      for (let i = 0; i < 50; i++) {
        g.move(0.05, 0);
        g.tick();
      }
      shot(g, -4.125, -8);
      when(g, () => !g.level.targets[0].alive);
      g.freeze();
      shot(g, -4.125, -8);
      when(g, () => g.mode === "ready");
      while (g.ace.x < 4.99) {
        g.move(0.05, 0);
        g.tick();
      }
      shot(g, 5, -7);
      when(g, () => g.mode === "clear");
    }
    assert.equal(g.mode, "clear", String(n));
    assert.equal(g.medal, 3, String(n));
  }
});
test("linked enemies, shields, phases, Flip, Guard and King", () => {
  const m = mission(1);
  m.props = [];
  m.spawn = { x: 0, y: 5 };
  const setup = (...kinds) => {
    const g = new Game({
      ...m,
      targets: kinds.map((k, i) => enemy(k, 0, 1 - i * 3)),
    });
    shot(g, 0, -7);
    return g;
  };
  let g = setup("Brick");
  ticks(g, 90);
  assert.ok(g.bounces && !g.kills);
  g = setup("Twins", "Twins");
  ticks(g, 45);
  assert.equal(g.remaining, 2);
  ticks(g, 40);
  assert.equal(g.remaining, 0);
  g = setup("Guard", "Dot");
  ticks(g, 90);
  assert.equal(g.remaining, 0);
  g = setup("Dot", "Guard");
  ticks(g, 90);
  assert.equal(g.remaining, 1);
  g = setup("Blink");
  g.time = 2.3;
  ticks(g, 70);
  assert.equal(g.remaining, 1);
  g = setup("Flip");
  ticks(g, 90);
  assert.equal(g.level.targets[0].hp, 1);
  g = setup("King");
  ticks(g, 60);
  assert.equal(g.level.targets[0].hp, 2);
});
test("portal transport and bounce count without spending Bends", () => {
  const m = mission(1);
  m.props = [prop(-5, 0, 1, 1, "portal"), prop(2, 0, 1, 1, "portal")];
  const g = new Game(m);
  shot(g, -5, -7);
  ticks(g, 65);
  assert.equal(g.ball.x, 2);
  ticks(g, 400);
  assert.ok(g.bounces >= 1);
  assert.equal(g.charges, 1);
  assert.equal(step, 1 / 120);
});
test("progress, replay rewards, all cosmetics and save round trip", () => {
  const p = fresh(),
    g = new Game(mission(1));
  shot(g, 4, -2);
  when(g, () => !g.remaining);
  assert.notEqual(g.mode, "clear");
  g.recall();
  when(g, () => g.mode === "clear");
  reward(p, g);
  assert.equal(p.medals[1], 2);
  const paid = p.chips;
  reward(p, g);
  assert.equal(p.chips, paid);
  assert.equal(equip(p, 0, 3), false);
  p.next = 51;
  p.chips = 50000;
  items.forEach((group, t) =>
    group.forEach((_, i) => {
      assert.equal(equip(p, t, i), true);
      assert.ok(owns(p, t, i));
      assert.equal(p.equipped[t], i);
    }),
  );
  assert.deepEqual(parseSave(JSON.stringify(p)), p);
  assert.throws(() => parseSave("{}"));
  const q = structuredClone(p);
  g.practice = true;
  reward(p, g);
  assert.deepEqual(p, q);
});

test("missing a Snap restores visible targets and allows retry", () => {
  const g = new Game(mission(3)),
    models = [...g.level.targets];
  shot(g, 4, -2);
  when(g, () => g.mode === "frozen");
  g.recall();
  when(g, () => g.mode === "ready");
  assert.equal(g.remaining, 2);
  assert.ok(models.every((e, i) => e === g.level.targets[i] && e.alive));
  shot(g, 4, -2);
  when(g, () => g.mode === "frozen");
  shot(g, -5, 5);
  when(g, () => g.mode === "clear");
});
test("empty playground has a finite first Sightline", () => {
  const g = new Game({ ...mission(1), targets: [] }, 0, true);
  assert.ok(
    g.sight().every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
  );
});
