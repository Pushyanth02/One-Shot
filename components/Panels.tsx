import { useEffect, useRef, useState } from "react";
import {
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  LockKeyhole,
  Rotate3D,
} from "lucide-react";
import {
  badges,
  cost,
  guns,
  items,
  tabs,
  worlds,
  first,
  capacity,
  colors,
} from "../game/catalog";
import { type Profile, equip, owns, parseSave } from "../game/profile";
import { title } from "../game/levels";
import { loadCast, lockerScene } from "../render/cast";
import { sound } from "../lib/audio";

export const num = (n: number) => String(n).padStart(2, "0");
export const medals = ["", "Bronze", "Silver", "Gold"];
export const Chip = ({ n }: { n: number }) => (
  <span className="chip">
    <Coins size={20} />
    {n.toLocaleString()}
  </span>
);
export function Locker({
  p,
  save,
}: {
  p: Profile;
  save: (p: Profile) => void;
}) {
  const [tab, setTab] = useState(0),
    [item, setItem] = useState(p.equipped[0]),
    mount = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);
  const has = owns(p, tab, item),
    selected = p.equipped[tab] === item,
    price = cost(tab, item);
  useEffect(() => {
    let stop: (() => void) | undefined,
      live = true;
    const kit = [...p.equipped];
    kit[tab] = item;
    loadCast()
      .then((source) => {
        if (live && mount.current)
          stop = lockerScene(
            mount.current,
            source,
            kit,
            tab,
            p.settings.reduced,
          );
      })
      .catch(() => setError(true));
    return () => {
      live = false;
      stop?.();
    };
  }, [p, tab, item]);
  return (
    <>
      <div className="tabs">
        {tabs.map((name, i) => (
          <button
            key={name}
            aria-pressed={tab === i}
            onClick={() => {
              setTab(i);
              setItem(p.equipped[i]);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="locker">
        <div>
          <div ref={mount} className="preview">
            {error && "3D preview unavailable"}
          </div>
          <small>
            <Rotate3D size={16} /> Drag to rotate
          </small>
          <h3>{items[tab][item]}</h3>
          <p>{!tab && guns[item][5]}</p>
          <button
            className="cta"
            disabled={selected || (!has && (!tab || p.chips < price))}
            onClick={() => {
              const q = structuredClone(p);
              if (equip(q, tab, item)) {
                save(q);
                sound.playReload();
              }
            }}
          >
            {selected
              ? "Equipped"
              : has
                ? "Equip"
                : !tab
                  ? "Clear Mission " + guns[item][1]
                  : "Buy & equip · " + price + " Chips"}
          </button>
        </div>
        <div className="gallery">
          {items[tab].map((name, i) => (
            <button
              key={name}
              aria-pressed={item === i}
              onClick={() => setItem(i)}
            >
              {tab > 0 && (
                <i
                  style={{
                    background:
                      "#" + colors[tab][i].toString(16).padStart(6, "0"),
                  }}
                />
              )}
              {name}
              {p.equipped[tab] === i ? (
                <Check />
              ) : !owns(p, tab, i) ? (
                <LockKeyhole />
              ) : null}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
export function MissionList({
  p,
  start,
}: {
  p: Profile;
  start: (n: number) => void;
}) {
  const [page, set] = useState(Math.floor((p.next - 1) / 12));
  return (
    <>
      <div className="pager">
        <button
          aria-label="Earlier"
          disabled={!page}
          onClick={() => set(page - 1)}
        >
          <ChevronLeft />
        </button>
        <strong>
          Missions {num(12 * page + 1)} – {num(12 * page + 12)}
        </strong>
        <button
          aria-label="Later"
          disabled={p.next <= 12 * page + 12}
          onClick={() => set(page + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="list">
        {Array.from({ length: 12 }, (_, i) => {
          const n = page * 12 + i + 1;
          return (
            <button key={n} disabled={n > p.next} onClick={() => start(n)}>
              <b>{num(n)}</b>
              <span>
                {title(n)}
                <small>
                  {n <= 6 ? "Training" : n % 10 === 0 ? "Showdown" : "Endless"}{" "}
                  · {capacity(n)} {n <= 6 ? "Bend" : "Bends"}
                </small>
              </span>
              {n > p.next ? (
                <LockKeyhole />
              ) : (
                <small>{medals[p.medals[n]] || "Play"}</small>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}
export function Playground({
  p,
  start,
}: {
  p: Profile;
  start: (w: number, k: number) => void;
}) {
  const [world, setWorld] = useState(0),
    [bends, setBends] = useState(0);
  return (
    <>
      <p>
        Set up your own arena. Practice runs don’t affect rewards or records.
      </p>
      <div className="list">
        {worlds.map((name, i) => (
          <button
            disabled={first[i] > p.next}
            aria-pressed={world === i}
            onClick={() => setWorld(i)}
            key={name}
          >
            {name}
            {first[i] > p.next && <small>Mission {first[i]}</small>}
          </button>
        ))}
      </div>
      <h3>Bends</h3>
      <div className="tabs">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            aria-pressed={bends === i}
            onClick={() => setBends(i)}
          >
            {i || "Unlimited"}
          </button>
        ))}
      </div>
      <button className="cta" onClick={() => start(world, bends)}>
        Enter Playground
      </button>
    </>
  );
}
export function Achievements({ p }: { p: Profile }) {
  return (
    <div className="list badges">
      {badges.map(([name, desc], i) => (
        <article key={name} className={p.awards.includes(i) ? "won" : ""}>
          <Award />
          <span>
            {name}
            <small>{desc}</small>
          </span>
          <small>
            {p.awards.includes(i)
              ? "Earned"
              : "+" + 50 * (1 + Math.floor(i / 3))}
          </small>
        </article>
      ))}
    </div>
  );
}
export function Records({ p }: { p: Profile }) {
  const s = p.stats,
    m = Object.values(p.medals);
  return (
    <>
      <p>Across completed mission attempts</p>
      <div className="stats">
        {Object.entries({
          "Highest mission": p.next,
          "Missions cleared": m.length,
          "Enemies hit": s.kills,
          "Shots fired": s.shots,
          "Bends used": s.bends,
          Snaps: s.snaps,
          Bounces: s.bounces,
          "Best streak": s.streak,
          "Longest chain": s.chain,
          "Gold medals": m.filter((n) => n === 3).length,
          "Silver medals": m.filter((n) => n === 2).length,
          "Bronze medals": m.filter((n) => n === 1).length,
          "Chips earned": p.earned,
          Collection:
            4 +
            p.owned.length +
            guns.filter((g) => p.next > g[1]).length +
            " / 44",
          "Play time":
            Math.floor(s.seconds / 60) + "m " + (s.seconds % 60) + "s",
        }).map(([k, v]) => (
          <div key={k}>
            {k}
            <b>{v}</b>
          </div>
        ))}
      </div>
    </>
  );
}
export function SettingsPanel({
  p,
  save,
  training,
}: {
  p: Profile;
  save: (p: Profile) => void;
  training: () => void;
}) {
  const s = p.settings,
    set = (k: keyof typeof s, v: boolean | number) =>
      save({ ...p, settings: { ...s, [k]: v } });
  const [message, setMessage] = useState("");
  return (
    <>
      <div className="stats settings">
        {(
          [
            ["volume", "Master volume"],
            ["music", "Music"],
            ["effects", "Sound effects"],
            ["shake", "Screen shake"],
            ["sensitivity", "Aim sensitivity"],
          ] as const
        ).map(([k, name]) => (
          <label key={k}>
            {name}{" "}
            <input
              type="range"
              min={k === "sensitivity" ? 60 : 0}
              max={k === "sensitivity" ? 140 : 100}
              value={s[k]}
              onChange={(e) => set(k, +e.target.value)}
            />
            {s[k]}
          </label>
        ))}
        {(
          [
            ["camera", "Camera", ["Classic", "Top Down", "Follow"]],
            ["quality", "Graphics", ["Low", "Auto", "High"]],
          ] as const
        ).map(([k, name, options]) => (
          <label key={k}>
            {name}
            <select value={s[k]} onChange={(e) => set(k, +e.target.value)}>
              {options.map((o, i) => (
                <option value={i} key={o}>
                  {o}
                </option>
              ))}
            </select>
          </label>
        ))}
        {(
          [
            ["reduced", "Reduced motion"],
            ["contrast", "High contrast targets"],
            ["lefty", "Swap touch controls"],
          ] as const
        ).map(([k, name]) => (
          <label key={k}>
            {name}
            <input
              type="checkbox"
              checked={s[k]}
              onChange={(e) => set(k, e.target.checked)}
            />
          </label>
        ))}
      </div>
      <div className="tabs">
        <button onClick={training}>Replay tutorial</button>
        <a
          download="one-shot.json"
          href={
            "data:application/json;charset=utf-8," +
            encodeURIComponent(JSON.stringify(p))
          }
        >
          Export save
        </a>
        <label className="import">
          Import save
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const other = parseSave(await f.text());
                if (confirm("Replace current progress with this save?")) {
                  save(other);
                  setMessage("Save loaded");
                }
              } catch {
                setMessage("Invalid save file");
              }
            }}
          />
        </label>
      </div>
      <p>
        {message ||
          "Progress saves in this browser. Export a copy to move it to another device."}
      </p>
    </>
  );
}
