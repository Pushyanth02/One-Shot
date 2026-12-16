import { badges, items, cost, guns } from "./catalog.ts";
import type { Game } from "./sim.ts";
export const key = "one-shot:1";
export function fresh() {
  return {
    version: 1,
    medals: {} as Record<number, number>,
    best: {} as Record<number, number>,
    chips: 0,
    earned: 0,
    equipped: [0, 0, 0, 0, 0],
    owned: [] as string[],
    awards: [] as number[],
    clean: [] as number[],
    next: 1,
    stats: {
      kills: 0,
      shots: 0,
      bends: 0,
      snaps: 0,
      bounces: 0,
      streak: 0,
      chain: 0,
      seconds: 0,
    },
    settings: {
      volume: 70,
      music: 35,
      effects: 80,
      quality: 1,
      camera: 0,
      shake: 30,
      reduced: false,
      contrast: false,
      sensitivity: 100,
      lefty: false,
    },
  };
}
export type Profile = ReturnType<typeof fresh>;
export type Settings = Profile["settings"];
export function parseSave(raw: string): Profile {
  const p = JSON.parse(raw),
    defaults = fresh();
  const num = (v: number) => Number.isSafeInteger(v) && v >= 0;
  if (
    p.version !== 1 ||
    !num(p.next) ||
    !p.next ||
    !num(p.chips) ||
    !num(p.earned) ||
    !Array.isArray(p.owned) ||
    !Array.isArray(p.clean) ||
    !Array.isArray(p.awards) ||
    !Array.isArray(p.equipped) ||
    p.equipped.length !== 5 ||
    !p.equipped.every((v: number, i: number) => num(v) && items[i][v]) ||
    !Object.values(p.medals).every((x) => [1, 2, 3].includes(Number(x))) ||
    !Object.values(p.best).every(Number.isFinite) ||
    !Object.keys(defaults.stats).every((k) => Number.isFinite(p.stats[k]))
  )
    throw Error("Invalid save");
  if (
    !p.settings ||
    typeof p.settings !== "object" ||
    Array.isArray(p.settings)
  )
    throw Error("Invalid settings");
  for (const [k, v] of Object.entries(defaults.settings))
    if (typeof p.settings[k] !== typeof v) p.settings[k] = v;
  for (const [k, max] of Object.entries({
    volume: 100,
    effects: 100,
    music: 100,
    quality: 2,
    camera: 2,
    shake: 100,
    sensitivity: 140,
  })) {
    if (
      !num(p.settings[k]) ||
      p.settings[k] > max ||
      (k === "sensitivity" && p.settings[k] < 60)
    )
      p.settings[k] = defaults.settings[k as keyof Settings];
  }
  return p;
}
export function load() {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return parseSave(raw);
  } catch {}
  try {
    const raw = localStorage.getItem(key + ":backup");
    if (raw) return parseSave(raw);
  } catch {}
  const p = fresh();
  p.settings.reduced = !!window.matchMedia?.("(prefers-reduced-motion: reduce)")
    .matches;
  return p;
}
export function persist(p: Profile) {
  try {
    const old = localStorage.getItem(key);
    if (old) {
      try {
        parseSave(old);
        localStorage.setItem(key + ":backup", old);
      } catch {}
    }
    localStorage.setItem(key, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}
export const owns = (p: Profile, t: number, i: number) =>
  !i || (t === 0 ? p.next > guns[i][1] : p.owned.includes(t + "-" + i));
function award(p: Profile, index: number) {
  if (p.awards.includes(index)) return;
  p.awards.push(index);
  const gain = 50 * (1 + Math.floor(index / 3));
  p.earned += gain;
  p.chips += gain;
}
export function equip(p: Profile, t: number, i: number) {
  if (!owns(p, t, i)) {
    const price = cost(t, i);
    if (!t || price > p.chips) return false;
    p.chips -= price;
    p.owned.push(t + "-" + i);
  }
  p.equipped[t] = i;
  if (items[2].every((_, j) => owns(p, 2, j))) award(p, 10);
  return true;
}
export function reward(p: Profile, g: Game) {
  if (g.practice || g.mode !== "clear") return;
  const n = g.level.n,
    old = p.medals[n] || 0,
    medal = g.medal;
  const amount =
    (!old ? 50 + (n % 10 === 0 ? 250 : 0) : 0) +
    (old < 2 && medal >= 2 ? 25 : 0) +
    (old < 3 && medal === 3 ? 50 : 0);
  p.medals[n] = Math.max(old, medal);
  p.best[n] = Math.min(p.best[n] || Infinity, g.shots);
  p.next = Math.max(p.next, n + 1);
  p.chips += amount;
  p.earned += amount;
  if (!g.recalls && !p.clean.includes(n)) p.clean.push(n);
  const s = p.stats;
  for (const k of ["kills", "shots", "bends", "snaps", "bounces"] as const)
    s[k] += g[k];
  s.seconds += Math.round(g.time);
  s.streak = Math.max(s.streak, g.best);
  s.chain = Math.max(s.chain, g.longest);
  let gold = 0;
  if (medal === 3) {
    for (let i = n; p.medals[i] === 3 && gold < 10; i--) gold++;
    for (let i = n + 1; p.medals[i] === 3 && gold < 10; i++) gold++;
  }
  const done = Object.keys(p.medals).length;
  const flags = [
    g.kills,
    g.snaps,
    g.most >= 5,
    g.shots === 1,
    g.longest >= 3,
    p.clean.length >= 10,
    medal === 3 && !g.bends,
    gold >= 10,
    g.level.targets.some((e) => e.kind === "King"),
    p.next > 40,
    false,
    done >= 100,
    done >= 500,
  ];
  badges.forEach((_, i) => {
    if (flags[i]) award(p, i);
  });
}
