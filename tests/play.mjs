// Black-box export check. Project known world points into screen pixels and use real pointer events.
import { chromium, webkit, firefox } from "playwright";
import { OrthographicCamera, Vector3 } from "three";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const base = process.env.URL || "http://127.0.0.1:3000/One-Shot/";
const name = process.env.BROWSER || "chromium";
const driver = { chromium, firefox, webkit }[name];
const browser = await driver.launch({
  headless: !process.env.HEADED,
  executablePath: process.env.BROWSER_PATH,
  args: name === "chromium" ? ["--enable-unsafe-swiftshader"] : [],
});
await mkdir("playtest", { recursive: true });
async function check(touch) {
  const viewport = touch
    ? { width: 390, height: 844 }
    : { width: 1280, height: 800 };
  const page = await browser.newPage({
    viewport,
    hasTouch: touch,
    ...(process.env.RECORD
      ? { recordVideo: { dir: "playtest", size: viewport } }
      : {}),
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  const prefix = "playtest/" + name + (touch ? "-touch" : "-mouse");
  const snap = (s) => page.screenshot({ path: prefix + s + ".png" });
  const click = async (s) => {
    const btn = page.getByRole("button", { name: s, exact: true });
    if (touch) await btn.tap();
    else await btn.click();
  };
  const wait = async (s) =>
    page.getByText(s, { exact: true }).first().waitFor({ timeout: 18000 });
  const { width, height } = viewport,
    ratio = width / height,
    half = Math.max(14.65, (ratio < 1.1 ? 11.65 : 11.1) * ratio),
    offset = ratio < 1 ? -0.7 : 0;
  const cam = new OrthographicCamera(
    -half,
    half,
    half / ratio,
    -half / ratio,
    0.05,
    140,
  );
  cam.position.set(4, 23, 16 + offset);
  cam.lookAt(0, 0.5, offset);
  cam.updateMatrixWorld();
  async function aim(x, y) {
    const pos = new Vector3(x, 1, y).project(cam);
    const a = ((1 + pos.x) * width) / 2,
      b = ((1 - pos.y) * height) / 2;
    if (touch) await page.touchscreen.tap(a, b);
    else await page.mouse.click(a, b);
  }
  async function recall() {
    if (
      await page
        .locator(".status span")
        .innerText()
        .then((t) => /flight|paused/i.test(t))
    ) {
      if (touch) await click("Recall");
      else await page.keyboard.press("r");
    }
  }
  async function enter(n) {
    if (n === 1) await click("Play");
    else await click("Next mission");
    await page.locator(".game canvas").waitFor();
    await page.getByText("Loading arena…").waitFor({ state: "hidden" });
    await page.waitForTimeout(150);
    console.log(name, touch ? "touch" : "mouse", "mission", n);
  }
  try {
    await page.goto(base);
    await page.waitForLoadState("networkidle");
    await snap("home");
    await enter(1);
    await snap("arena");
    await aim(4, -2);
    await wait("0 left");
    await recall();
    await wait("Mission clear");
    if (!process.env.SMOKE) {
      await enter(2);
      await aim(-5, -1);
      await wait("Time paused");
      await snap("bend");
      await aim(6, 1.52);
      await wait("0 left");
      await recall();
      await wait("Mission clear");
      await enter(3);
      await aim(4, -2);
      await wait("Time paused");
      await aim(-5, 5);
      await wait("Mission clear");
      await wait("Gold");
      await enter(4);
      await aim(0, -8);
      await wait("0 left");
      await recall();
      await wait("Mission clear");
      await enter(5);
      for (const [x, y, num] of [
        [-5, -2, 1],
        [5, 2, 0],
      ]) {
        for (let i = 0; i < 10; i++) {
          if (
            (await page.getByText(num + " left", { exact: true }).count()) ||
            (await page.getByText("0 left", { exact: true }).count())
          )
            break;
          await wait("Ready");
          await aim(x + ((i % 3) - 1) * 0.45, y);
          await page
            .getByText(num + " left", { exact: true })
            .waitFor({ timeout: 2600 })
            .catch(() => {});
          await recall();
        }
        if (await page.getByText("0 left", { exact: true }).count()) break;
      }
      await wait("Mission clear");
      await enter(6);
      for (const [x, y] of [
        [-12, -5],
        [-2.24, 3.79],
        [-3.24, 7.42],
      ]) {
        if (await page.getByText("0 left", { exact: true }).count()) break;
        await wait("Ready");
        await aim(x, y);
        await page
          .getByText("0 left", { exact: true })
          .waitFor({ timeout: 5400 })
          .catch(() => {});
        await recall();
      }
      await wait("Mission clear");
      await snap("results");
      await enter(7);
      await snap("endless");
      await click("Pause");
      await click("Main menu");
    } else await click("Main menu");
    await page.reload();
    await wait("Continue");
    await click("Locker");
    await click("Outfits");
    await page.locator(".preview canvas").waitFor();
    await snap("locker");
    await click("Back");
    await click("Playground");
    await click("Enter Playground");
    await page.locator(".game canvas").waitFor();
    await page.getByLabel("Placement tool").selectOption("Brick");
    await aim(2, -1);
    await wait("1 left");
    await click("Pause");
    await click("Main menu");
    assert.deepEqual(errors, []);
  } catch (e) {
    console.log(await page.locator("body").innerText(), errors);
    await snap("failure");
    throw e;
  } finally {
    await page.close();
  }
}
try {
  for (const touch of [false, true]) await check(touch);
} finally {
  await browser.close();
}
