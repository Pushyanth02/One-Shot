// Fetch only reviewed Markdown references. No upstream code is executed.
import { mkdir, writeFile } from "node:fs/promises";
const upstream = [
  [
    "openai/plugins",
    "b81fd9eb0c96f5cfa06cab4479560bdec4c52592",
    ...[
      "game-studio",
      "game-playtest",
      "game-ui-frontend",
      "three-webgl-game",
      "web-3d-asset-pipeline",
      "web-game-foundations",
    ].map((skill) => "plugins/game-studio/skills/" + skill + "/SKILL.md"),
    ...[
      "three-webgl-architecture",
      "playtest-checklist",
      "three-hud-layout-patterns",
      "webgl-debugging-and-performance",
    ].map((s) => "plugins/game-studio/references/" + s + ".md"),
  ],
  [
    "anthropics/skills",
    "c82f95bc9d46711013adb11f692bcd915f559ce0",
    "skills/frontend-design/SKILL.md",
    "skills/frontend-design/LICENSE.txt",
  ],
  [
    "pbakaus/impeccable",
    "637e3adaa1adc72a38bbb80c82e1f200f239ceec",
    "LICENSE",
    ".agents/skills/impeccable/SKILL.md",
    ...["new-work", "new-work-world", "craft-floor", "critique-rubric"].map(
      (s) => ".agents/skills/impeccable/reference/" + s + ".md",
    ),
  ],
];
for (const [repo, ref, ...paths] of upstream) {
  await Promise.all(
    paths.map(async (path) => {
      const url =
        "https://raw.githubusercontent.com/" + repo + "/" + ref + "/" + path;
      const response = await fetch(url);
      if (!response.ok) throw Error(url + " " + response.status);
      const dest = ".design-references/" + repo + "/" + path;
      await mkdir(dest.slice(0, dest.lastIndexOf("/")), { recursive: true });
      await writeFile(dest, await response.text());
    }),
  );
  console.log(repo, ref);
}
