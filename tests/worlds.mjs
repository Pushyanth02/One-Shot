import { chromium } from "playwright";
import { fresh } from "../game/profile.ts";
import { mkdir } from "node:fs/promises";
await mkdir("playtest", { recursive: true });
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
const errors = [];
page.on("dialog", (d) => d.accept());
page.on("response", (r) => {
  if (!r.ok() && r.status() !== 304) errors.push([r.status(), r.url()]);
});
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text().slice(0, 160));
});
page.on("pageerror", (e) => errors.push(e.message));
const click = (name) => page.getByRole("button", { name, exact: true }).click();
const url = process.env.URL || "http://127.0.0.1:3000/One-Shot/";
try {
  await page.goto(url);
  await page.waitForLoadState("networkidle");
  for (const [i, n] of [7, 11, 16, 22, 31, 50].entries()) {
    // Exercise every environment and equipment category through the save import UI.
    const p = fresh();
    p.next = n;
    p.equipped = [i, i, i, i, i];
    p.settings.volume = 0;
    await click("Settings");
    await page
      .locator("input[type=file]")
      .setInputFiles({
        name: "qa.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(p)),
      });
    await page.getByText("Save loaded").waitFor();
    await click("Back");
    await click("Continue");
    await page.locator("canvas").waitFor();
    await page.getByText("Loading arena…").waitFor({ state: "hidden" });
    await page.waitForTimeout(750);
    await page.screenshot({ path: "playtest/world" + n + ".jpg" });
    console.log(n, await page.locator(".mission").innerText(), errors);
    await click("Pause");
    await click("Main menu");
  }
  if (errors.length) throw Error(JSON.stringify(errors));
} finally {
  await browser.close();
}
