import { capacity, first, intro, enemies, type Kind } from "./catalog.ts";
export type Point = { x: number; y: number };
export type Enemy = Point & {
  kind: Kind;
  home: number;
  alive: boolean;
  hp: number;
  dir: number;
  speed: number;
  linked: number;
};
export type Prop = Point & {
  type: "box" | "mirror" | "slider" | "gate" | "portal";
  w: number;
  h: number;
  home: number;
  angle: number;
};
export type Mission = {
  n: number;
  title: string;
  world: number;
  cap: number;
  spawn: Point;
  targets: Enemy[];
  props: Prop[];
  shots: number;
  bends: number;
};
export function enemy(
  kind: Kind,
  x: number,
  y: number,
  dir = 1,
  speed = 1.3,
): Enemy {
  return {
    kind,
    x,
    y,
    dir,
    speed,
    alive: true,
    hp: kind === "King" ? 3 : kind === "Flip" ? 2 : 1,
    linked: 0,
    home: x,
  };
}
export function prop(
  x: number,
  y: number,
  w = 1.2,
  h = 2,
  type: Prop["type"] = "box",
  angle = 0,
): Prop {
  return { x, y, w, h, type, angle, home: y };
}
export function random(seed: number) {
  let a = seed | 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) | 0;
    return (a >>> 0) / 4294967296;
  };
}
const titles = [
  "Hello, Ace",
  "Bend It",
  "Catch Me",
  "Off the Wall",
  "On the Run",
  "Watch Your Back",
];
const shows = [
  "The Chase",
  "Double Trouble",
  "The Maze",
  "Now You See Me",
  "Checkmate",
];
const jobs = [
  "Night Shift",
  "Dead Drop",
  "Blind Spot",
  "The Exchange",
  "Hot Exit",
  "Last Stop",
  "Cross Fire",
  "Lost Signal",
  "Short Cut",
  "Exit Plan",
  "Second Wind",
  "Loose Ends",
];
export const title = (n: number) =>
  titles[n - 1] ||
  (n % 10 === 0
    ? shows[n / 10 - 1] || "Showdown"
    : jobs[Math.floor(random(n * 979)() * jobs.length)]);
export function layout(n: number, attempt = 0): Mission {
  const cap = capacity(n),
    rng = random(Math.imul(n, 7919) + attempt * 11213),
    dir = n < 7 || rng() > 0.5 ? 1 : -1;
  const available = first.filter((v) => n >= v).length;
  const world =
    n <= 6 ? 0 : (available - 1 + n - first[available - 1]) % available;
  const spawn = { x: -5, y: 5 };
  const targets: Enemy[] = [],
    props: Prop[] = [];
  const add = (k: Kind, x: number, y: number) =>
    targets.push(
      enemy(k, x, y, dir, 1.15 + rng() * 0.7 + Math.min(0.9, n / 100)),
    );
  const level = {
    n,
    title: title(n),
    world,
    cap,
    spawn,
    targets,
    props,
    shots: 1,
    bends: 1,
  };
  if (n === 1) {
    add("Dot", 4, -2);
    props.push(prop(-7, -4, 3, 1.5), prop(7, 4, 2, 2));
  } else if (n === 2) {
    add("Dot", -5, -1);
    add("Dot", 6, 1.52);
    props.push(prop(0, -3, 2, 5));
  } else if (n === 3) {
    add("Dot", 0, 1);
    add("Dot", 4, -2);
    props.push(prop(-6, -4, 4, 1), prop(7, 3, 3, 1));
  } else if (n === 4) {
    spawn.x = -6;
    spawn.y = 1;
    add("Dot", 6, 1);
    props.push(prop(0, 1, 2, 7));
    level.bends = 1;
  } else if (n === 5) {
    add("Dash", -5, -2);
    add("Dash", 5, 2);
    props.push(prop(0, 0, 1.5, 5));
    level.shots = 2;
    level.bends = 2;
  } else if (n === 6) {
    add("Brick", -5, -1);
    add("Dot", 5, -3);
    add("Dot", 5, 1);
    props.push(prop(0, 0, 2, 4));
    level.shots = 2;
    level.bends = 2;
  } else {
    spawn.y = dir * 6.6;
    spawn.x = 0;
    const count =
      [0, 3, 5, 7, 9][cap - 1] +
      Math.floor(rng() * (cap === 5 ? 8 : cap >= 4 ? 5 : 4));
    const lanes = Math.min(
      count - (n >= 16 ? 1 : 0),
      3 + Math.floor(rng() * 3) + (cap >= 4 ? 1 : 0),
    );
    const spacing = 21 / lanes;
    const kinds: Kind[] = ["Dash"];
    enemies.forEach((k, i) => {
      if (intro[i] === n && !kinds.includes(k)) kinds.unshift(k);
    });
    if (n === 10) kinds.push("Dash", "Dash");
    if (n >= 16 && (rng() > 0.45 || n === 20) && !kinds.includes("Twins"))
      kinds.unshift("Twins");
    if (kinds.includes("Twins")) {
      kinds.splice(kinds.indexOf("Twins"), 1);
      kinds.unshift("Twins", "Twins");
    }
    if (n >= 50 && n % 10 === 0 && !kinds.includes("King")) kinds.push("King");
    if (n === 40) kinds.push("Blink", "Blink");
    const pool = enemies.filter(
      (k, i) => intro[i] <= n && !["King", "Guard", "Twins"].includes(k),
    );
    if (n > 36 && rng() < 0.4) kinds.push("Guard");
    while (kinds.length < count)
      kinds.push(pool[Math.floor(rng() * pool.length)]);
    const template = attempt === 8 ? 0 : Math.floor(rng() * 4);
    for (let i = 0; i < lanes; i++) {
      const x = -10.5 + (i + 0.5) * spacing + (rng() - 0.5) * 0.55;
      const total = Math.ceil((count - targets.length) / (lanes - i));
      for (let j = 0; j < total; j++) {
        const k = kinds[targets.length];
        const y =
          dir * (-5.8 + ((j + 0.5) * 10.8) / total + (rng() - 0.5) * 1.8);
        add(k, x + (rng() - 0.5) * 0.86, y);
        if (k === "Brick" || k === "King")
          targets[targets.length - 1].dir = -dir;
      }
      if (i === lanes - 1) continue;
      const style: Prop["type"] = (
        ["box", "mirror", "mirror", "slider", "gate", "box"] as const
      )[world];
      const py =
        template === 0
          ? (rng() - 0.5) * 5
          : template === 1
            ? i % 2
              ? 3
              : -3
            : template === 2
              ? 0
              : Math.sin(i * 2) * 3;
      const h = template === 2 ? 5.5 : 1.8 + rng() * 2.5;
      const ox = x + spacing / 2;
      if (world === 5 && (i === 0 || i === lanes - 2))
        props.push(prop(ox, py, 1.45, 1.45, "portal"));
      else
        props.push(
          prop(
            ox,
            py,
            1.05,
            h,
            style,
            style === "mirror" ? (i % 2 ? -0.32 : 0.32) : 0,
          ),
        );
      if (n >= 30 && Math.abs(py) > 1.9)
        props.push(prop(ox, -py, 1, 1.5, "box"));
    }
    level.shots = lanes;
    level.bends = cap;
  }
  return level;
}
