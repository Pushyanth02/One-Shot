import { Game, distance, overlaps, step } from "./sim.ts";
import { layout, type Mission } from "./levels.ts";

// Constructive proof: move along the free edge, wait for patrols, bank shots
// back to Ace. More creative paths can clear several lanes with one shot.
export function verify(m: Mission) {
  const g = new Game(m);
  const { targets, props } = g.level;
  if (
    targets.some(
      (e, i) =>
        targets.some((o, j) => j < i && distance(o, e) < 1.8) ||
        props.some(
          (p) =>
            overlaps(p, e, 0.86) ||
            (p.type === "slider" && overlaps(p, e, 1.55)),
        ),
    ) ||
    props.some((p, i) => props.some((q, j) => j < i && overlaps(p, q, 0.79)))
  )
    return;
  for (let attempt = 0; attempt < 3 * targets.length + 4; attempt++) {
    const e =
      targets.find((e) => e.alive && e.kind === "Guard") ||
      targets.find((e) => e.alive);
    if (!e) return g.mode === "clear" && !g.recalls ? g.shots : undefined;
    const x = e.home;
    for (let i = 0; i < 550 && Math.abs(g.ace.x - x) > 0.001; i++) {
      const d = x - g.ace.x;
      g.move(Math.sign(d) * Math.min(Math.abs(d), step * 6), 0);
      g.tick();
    }
    if (Math.abs(g.ace.x - x) > 0.001) return;
    if (e.kind === "Blink" || e.kind === "King" || e.kind === "Dash") {
      for (let i = 0; i < 500; i++) {
        const t = g.time + Math.abs(e.y - g.ace.y) / 11;
        if (
          e.kind === "Dash"
            ? Math.abs(Math.sin(t * e.speed)) < 0.35
            : t % 3.4 < 1.9
        )
          break;
        g.tick();
      }
    }
    g.aim = { x, y: 0 };
    g.shoot();
    for (let i = 0; i < 440 && g.mode !== "ready" && g.mode !== "clear"; i++)
      g.tick();
    if (g.mode === "clear") return g.shots;
    if (g.mode !== "ready") return;
  }
}
export function mission(n: number) {
  if (n <= 6) return layout(n);
  for (let a = 0; a <= 8; a++) {
    const m = layout(n, a),
      shots = verify(m);
    if (shots)
      return { ...m, shots, bends: Math.max(m.cap, Math.ceil(shots * 0.7)) };
  }
  // Fixed, spacious fallback with clear return lanes.
  const m = layout(n, 8);
  m.props = [];
  for (let i = 0; i < m.targets.length; i++) {
    const e = m.targets[i];
    if (
      i > 0 &&
      e.kind !== "King" &&
      e.kind !== "Twins" &&
      !([16, 22, 31, 36].includes(n) && i < 3)
    ) {
      e.kind = "Dot";
      e.hp = 1;
    }
    e.x = e.home = -9 + 4.5 * Math.floor(i / 4);
    e.y = -4.7 + (i % 4) * 3;
  }
  const shots = verify(m);
  if (!shots) throw Error("Mission proof failed: " + n);
  return { ...m, shots };
}
