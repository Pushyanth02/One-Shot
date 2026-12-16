"use client";
import { useState, useEffect, useRef, useReducer } from "react";
import {
  Play,
  Pause,
  Map as MapIcon,
  Box,
  BarChart3,
  Settings,
  Maximize,
  Volume2,
  VolumeX,
  ChevronsRight,
  ChevronLeft,
  RotateCcw,
  Timer,
  CornerDownLeft,
  Medal,
  Trophy,
  Camera,
  Move,
  Target,
  PackageOpen,
  ArrowRight,
  Check,
} from "lucide-react";
import { mission } from "../game/generator";
import {
  asset,
  badges,
  enemies,
  guns,
  rank,
  worlds,
  tips,
} from "../game/catalog";
import { Game } from "../game/sim";
import { fresh, load, persist, reward, type Profile } from "../game/profile";
import { type Controls, play } from "../render/play";
import { loadCast } from "../render/cast";
import { sound } from "../lib/audio";
import {
  Locker,
  MissionList,
  Playground,
  Achievements,
  Records,
  SettingsPanel,
  Chip,
  num,
  medals,
} from "./Panels";

const menus = [
  ["Missions", MapIcon],
  ["Locker", PackageOpen],
  ["Playground", Box],
] as const;
const cameras = ["Classic", "Top Down", "Follow"];
const tools = [
  "",
  "Dot",
  "Dash",
  "Brick",
  "Twins",
  "Flip",
  "Blink",
  "Guard",
  "King",
  "box",
  "mirror",
  "slider",
  "gate",
  "portal",
  "Remove",
];
function hint(g: Game, touch: boolean) {
  const act = touch ? "Drag to aim and release" : "Aim and click",
    bend = touch ? "Tap Time Bend" : "Press Space",
    recall = touch ? "tap Recall" : "press R";
  if (g.practice && g.mode === "ready")
    return "Choose a tool to place objects. Select Play to shoot.";
  if (g.mode === "return") return "Returning to Ace…";
  if (g.mode === "reload") return "Reloading…";
  if (g.mode === "frozen")
    return !g.remaining || g.level.n === 3
      ? act + " toward Ace for a Snap."
      : act + " to turn. " + bend + " to resume for free.";
  if (!g.remaining && !g.practice)
    return "Bring it home. Catch the bullet or " + recall + ".";
  if (g.mode === "flight" && !g.charges)
    return "Out of Bends. Catch a bounce or " + recall + ".";
  if (g.mode === "flight") return bend + " to freeze and aim again.";
  const n = g.level.n;

  if (g.practice) return "Choose an object to place it.";
  if (n <= 6)
    return [
      act + " at Dot. Recover your bullet with Recall.",
      "Hit the left Dot. Time will stop for your first turn.",
      "Line up both Dots. Turn back to Ace for a Snap.",
      "Bounce off the far wall to get around cover.",
      "Aim ahead of Dash. " + bend + " in flight.",
      "The amber shield blocks front hits. Bounce behind Brick.",
    ][n - 1];
  const target = g.level.targets.find((e) => e.alive);
  return target ? tips[enemies.indexOf(target.kind)] : "";
}
export default function OneShot() {
  const [p, setP] = useState(fresh),
    [page, setPage] = useState("Home"),
    [g, setGame] = useState<Game>(),
    [paused, pause] = useState(false);
  const [notice, notify] = useState(""),
    [failure, fail] = useState(""),
    [loading, setLoading] = useState(false),
    [touch, isTouch] = useState(false);
  const [revision, rebuild] = useReducer((n) => n + 1, 0),
    [, refresh] = useReducer((n) => n + 1, 0);
  const host = useRef<HTMLDivElement>(null),
    timer = useRef(0),
    [result, setResult] = useState({ chips: 0, unlock: "", record: false });
  const ctrl = useRef<Controls>({
    paused: false,
    settings: p.settings,
    kit: p.equipped,
    tool: "",
    stick: { x: 0, y: 0 },
    message: () => {},
    change: refresh,
    finish: () => {},
    rebuild,
  });
  const c = ctrl.current;
  useEffect(() => {
    setP(load());
    isTouch(
      matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0,
    );
    return () => clearTimeout(timer.current);
  }, []);
  function message(text: string) {
    notify(text);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => notify(""), 1300);
  }
  const save = (q: Profile) => {
    setP(q);
    if (!persist(q)) message("Storage full. Export a save.");
  };
  useEffect(() => {
    c.settings = p.settings;
    c.kit = p.equipped;
    sound.volume = (p.settings.volume * p.settings.effects) / 10000;
    sound.music = (p.settings.volume * p.settings.music) / 10000;
    sound.muted = !p.settings.volume;
  }, [p, c]);
  function go(next: string) {
    sound.unlock();
    setPage(next);
    pause(false);
    notify("");
    fail("");
    c.tool = "";
    c.stick = { x: 0, y: 0 };
    if (next !== "Play" && next !== "Results") setGame(undefined);
  }
  function start(n = p.next, world?: number, bends = 0) {
    const m = mission(n);
    if (world !== undefined) {
      m.world = world;
      m.cap = bends || 5;
      m.props = [];
      m.targets = [];
      m.spawn = { x: 0, y: 4 };
    }
    const game = new Game(m, p.equipped[0], world !== undefined);
    game.infinite = game.practice && !bends;
    setGame(game);
    go("Play");
    setLoading(true);
  }
  function reset() {
    if (g)
      start(
        g.level.n,
        g.practice ? g.level.world : undefined,
        g.infinite ? 0 : g.level.cap,
      );
  }
  function freeze() {
    if (g?.mode === "flight" && !g.charges) message("Out of Bends");
    else g?.freeze();
  }
  function camera() {
    const camera = (p.settings.camera + 1) % 3;
    save({ ...p, settings: { ...p.settings, camera } });
    message(cameras[camera]);
  }
  function fullscreen() {
    (document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen?.()
    )?.catch(() => message("Fullscreen unavailable"));
  }
  c.message = message;
  c.paused = paused || page !== "Play";
  c.finish = () => {
    if (!g || g.practice) return;
    const q = structuredClone(p);
    reward(q, g);
    const newGun = guns.find((x) => x[1] === g.level.n && p.next <= x[1]);
    const unlock = [
      newGun?.[0],
      ...q.awards.filter((i) => !p.awards.includes(i)).map((i) => badges[i][0]),
    ]
      .filter(Boolean)
      .join(" · ");
    setResult({
      chips: q.earned - p.earned,
      unlock,
      record: g.shots < (p.best[g.level.n] || Infinity),
    });
    save(q);
    setPage("Results");
  };
  useEffect(() => {
    if (!g || !host.current) return;
    let cleanup: (() => void) | undefined,
      live = true;
    loadCast()
      .then((src) => {
        if (!live || !host.current) return;
        cleanup = play(host.current, src, g, c);
        setLoading(false);
      })
      .catch((e) => {
        if (live) {
          console.error(e);
          setLoading(false);
          fail(
            "The arena needs WebGL 2 and the game models. Check graphics acceleration and your connection.",
          );
        }
      });
    return () => {
      live = false;
      cleanup?.();
    };
  }, [g, revision, c]);
  useEffect(() => {
    const blur = () => {
      if (page === "Play") {
        pause(true);
        c.stick = { x: 0, y: 0 };
      }
    };
    function key(e: KeyboardEvent) {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.code === "Escape") {
        if (page === "Play") pause(!paused);
        else go("Home");
        return;
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      if (page === "Home" && e.code === "Space") {
        e.preventDefault();
        start();
        return;
      }
      if (page !== "Play" || paused || loading) return;
      if (e.code === "Space") {
        e.preventDefault();
        freeze();
      }
      if (e.code === "KeyR") g?.recall();
      if (e.code === "KeyT") reset();
      if (e.code === "KeyC") camera();
    }
    window.addEventListener("blur", blur);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("blur", blur);
      window.removeEventListener("keydown", key);
    };
  });
  const home = page === "Home",
    onBoard = g && (page === "Play" || page === "Results");
  const icon = (label: string, Icon: typeof Play, onClick: () => void) => (
    <button aria-label={label} title={label} className="icon" onClick={onClick}>
      <Icon size={22} />
    </button>
  );
  const joystick = (e: React.PointerEvent<HTMLDivElement>) => {
    const a = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - a.left - a.width / 2,
      y = e.clientY - a.top - a.height / 2;
    const l = Math.max(30, Math.hypot(x, y));
    c.stick = { x: x / l, y: y / l };
    e.currentTarget.style.setProperty(
      "--pos",
      "translate(" + (x / l) * 27 + "px," + (y / l) * 27 + "px)",
    );
  };
  return (
    <main
      className={p.settings.reduced ? "reduced" : ""}
      onPointerDown={() => sound.unlock()}
    >
      {!onBoard && (
        <div
          className={"art " + (!home ? "dim" : "")}
          style={{ backgroundImage: "url(" + asset("ace.webp") + ")" }}
        />
      )}
      {home && (
        <>
          <div className="sparks" aria-hidden>
            {Array.from({ length: 26 }, (_, i) => (
              <i
                key={i}
                style={{
                  left: 35 + ((i * 73) % 65) + "%",
                  bottom: ((i * 67) % 53) + "%",
                  animationDelay: -i * 0.31 + "s",
                }}
              />
            ))}
          </div>
          <header className="homeTop">
            <div className="agent">
              <span
                className="avatar"
                style={{ backgroundImage: "url(" + asset("ace.webp") + ")" }}
              />
              <div>
                ACE<small>{rank(p.next)}</small>
              </div>
            </div>
            <div className="actions">
              <Chip n={p.chips} />
              {icon(
                p.settings.volume ? "Mute" : "Unmute",
                p.settings.volume ? Volume2 : VolumeX,
                () =>
                  save({
                    ...p,
                    settings: {
                      ...p.settings,
                      volume: p.settings.volume ? 0 : 70,
                    },
                  }),
              )}
              {icon("Settings", Settings, () => go("Settings"))}
            </div>
          </header>
          <section className="homeMenu">
            <h1>
              ONE <em>SHOT</em>
              <i />
            </h1>
            <div className="tag">
              <i />
              Bend time. Make it count.
            </div>
            <button className="cta launch" onClick={() => start()}>
              <Play fill="currentColor" />
              {p.next > 1 ? "Continue" : "Play"}
              <ChevronsRight />
            </button>
            <nav>
              {menus.map(([name, Icon]) => (
                <button key={name} onClick={() => go(name)}>
                  <Icon />
                  {name}
                </button>
              ))}
            </nav>
          </section>
          <footer>
            <button onClick={() => go("Badges")}>
              <Medal />
              Badges
            </button>
            <button onClick={() => go("Records")}>
              <BarChart3 />
              Records
            </button>
            {icon("Fullscreen", Maximize, fullscreen)}
          </footer>
        </>
      )}
      {!home && !onBoard && (
        <section className="panel">
          <header>
            <button className="back" onClick={() => go("Home")}>
              <ChevronLeft />
              Back
            </button>
            <Chip n={p.chips} />
          </header>
          <h2>{page}</h2>
          {page === "Locker" && <Locker p={p} save={save} />}
          {page === "Missions" && <MissionList p={p} start={start} />}
          {page === "Badges" && <Achievements p={p} />}
          {page === "Records" && <Records p={p} />}
          {page === "Playground" && (
            <Playground p={p} start={(world, k) => start(1, world, k)} />
          )}
          {page === "Settings" && (
            <SettingsPanel p={p} save={save} training={() => start(1)} />
          )}
        </section>
      )}
      {onBoard && (
        <>
          <div className="game" ref={host} />
          {page === "Play" && (
            <>
              <div className={"hud " + (g.mode === "frozen" ? "freeze" : "")}>
                <header>
                  <div className="mission">
                    <small>
                      {g.practice
                        ? "Playground"
                        : (g.level.n <= 6
                            ? "Training"
                            : g.level.n % 10
                              ? "Mission"
                              : "Showdown") +
                          " " +
                          num(g.level.n)}{" "}
                      · {worlds[g.level.world]}
                    </small>
                    {g.practice ? "Free play" : g.level.title}
                  </div>
                  <div className="left">
                    <Target />
                    {g.remaining} left
                  </div>
                  <div className="actions">
                    {icon("Camera", Camera, camera)}
                    {icon("Restart", RotateCcw, reset)}
                    {icon("Pause", Pause, () => pause(true))}
                  </div>
                </header>
                {g.practice && (
                  <div className="edit">
                    <select
                      aria-label="Placement tool"
                      value={c.tool}
                      onChange={(e) => {
                        c.tool = e.target.value;
                        refresh();
                      }}
                    >
                      {tools.map((k) => (
                        <option key={k} value={k}>
                          {k || "Play"}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {!g.practice && (
                  <div className="par">
                    <Trophy size={15} /> Gold · {g.level.shots}{" "}
                    {g.level.shots === 1 ? "shot" : "shots"} / {g.level.bends}{" "}
                    {g.level.bends === 1 ? "Bend" : "Bends"} · No Recall
                  </div>
                )}
                <div className="hint">{hint(g, touch)}</div>
                <div className={"bottom " + (p.settings.lefty ? "swap" : "")}>
                  {touch && (
                    <div
                      className="stick"
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        joystick(e);
                      }}
                      onPointerMove={(e) => {
                        if (e.currentTarget.hasPointerCapture(e.pointerId))
                          joystick(e);
                      }}
                      onLostPointerCapture={(e) => {
                        c.stick = { x: 0, y: 0 };
                        e.currentTarget.style.removeProperty("--pos");
                      }}
                    >
                      <Move />
                    </div>
                  )}
                  <div className="status">
                    <span>
                      {g.mode === "ready"
                        ? "Ready"
                        : g.mode === "frozen"
                          ? "Time paused"
                          : g.mode === "return"
                            ? "Recall"
                            : g.mode === "reload"
                              ? "Reloading"
                              : "In flight"}
                    </span>
                    <small>
                      Bends{" "}
                      {g.infinite
                        ? "∞"
                        : Array.from({ length: g.level.cap }, (_, i) => (
                            <b className={i < g.charges ? "lit" : ""} key={i} />
                          ))}
                    </small>
                  </div>
                  {!!g.streak && (
                    <div className="streak">Streak ×{g.streak}</div>
                  )}
                  <div className="buttons">
                    <button
                      onClick={freeze}
                      disabled={
                        !g.charges || !["flight", "frozen"].includes(g.mode)
                      }
                    >
                      <Timer />
                      {g.mode === "frozen" ? "Resume" : "Time Bend"}
                      {!touch && <kbd>Space</kbd>}
                    </button>
                    <button
                      disabled={!["flight", "frozen"].includes(g.mode)}
                      onClick={() => g.recall()}
                    >
                      <CornerDownLeft />
                      Recall{!touch && <kbd>R</kbd>}
                    </button>
                  </div>
                </div>
              </div>
              {loading && <div className="veil">Loading arena…</div>}
              {failure && (
                <div className="veil">
                  <article>
                    <p>{failure}</p>
                    <button onClick={reset}>Retry</button>
                    <button onClick={() => go("Home")}>Home</button>
                  </article>
                </div>
              )}
              {paused && (
                <div className="veil">
                  <article>
                    <h2>Paused</h2>
                    <p>
                      {touch
                        ? "Use the stick to move. Drag and release to shoot or turn."
                        : "WASD to move · Click to shoot or turn · Space to freeze · R to recall · T to restart · C for camera"}
                    </p>
                    {[...new Set(g.level.targets.map((e) => e.kind))].map(
                      (k) => (
                        <p key={k}>
                          <strong>{k}</strong> · {tips[enemies.indexOf(k)]}
                        </p>
                      ),
                    )}
                    <button className="cta" onClick={() => pause(false)}>
                      Resume
                      <Play />
                    </button>
                    <button onClick={reset}>Restart</button>
                    <button onClick={() => go("Home")}>Main menu</button>
                  </article>
                </div>
              )}
            </>
          )}
          {page === "Results" && (
            <div className="veil">
              <article className="result">
                <small>
                  Mission {num(g.level.n)} · {g.level.title}
                </small>
                <h2>Mission clear</h2>
                <div className={"award m" + g.medal}>
                  <Trophy />
                  {medals[g.medal]}
                </div>
                <p>
                  Shots {g.shots} / {g.level.shots} · Bends {g.bends} /{" "}
                  {g.level.bends} · Streak ×{g.best}
                </p>
                {result.record && (
                  <small>
                    <Check size={16} /> Personal best
                  </small>
                )}
                <h3>+{result.chips} Chips</h3>
                {result.unlock && <p>Unlocked · {result.unlock}</p>}
                {guns.find((x) => x[1] > g.level.n) && (
                  <p>
                    Next weapon · {guns.find((x) => x[1] > g.level.n)?.[0]} at
                    mission {guns.find((x) => x[1] > g.level.n)?.[1]}
                  </p>
                )}
                <button className="cta" onClick={() => start(g.level.n + 1)}>
                  Next mission <ArrowRight />
                </button>
                <button onClick={reset}>Try again</button>
                <button onClick={() => go("Locker")}>Locker</button>
                <button onClick={() => go("Home")}>Main menu</button>
              </article>
            </div>
          )}
        </>
      )}
      {notice && (
        <div role="status" className="notice">
          {notice}
        </div>
      )}
    </main>
  );
}
