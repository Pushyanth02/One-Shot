export const worlds = [
  "The Vault",
  "Rain City",
  "Dust Town",
  "Ice Bay",
  "Wildwood",
  "Skyfall",
];
export const first = [1, 7, 11, 16, 22, 31];
export const enemies = [
  "Dot",
  "Dash",
  "Brick",
  "Twins",
  "Flip",
  "Blink",
  "Guard",
  "King",
] as const;
export type Kind = (typeof enemies)[number];
export const intro = [1, 5, 6, 16, 22, 31, 36, 50];
export const tips = [
  "Strike a Dot from any angle. The bullet keeps flying.",
  "Lead Dash along the dotted patrol route.",
  "Brick deflects front hits. Bounce behind the shield.",
  "Hit both linked Twins within four seconds of game time.",
  "Flip sends the first hit straight back. Strike again.",
  "Blink fades out of reach. Strike when solid.",
  "Break the Guard to free all linked targets.",
  "Strike King three times. Watch for a shield and a phase shift.",
];
export const guns = [
  ["Pip", 0, 11, 1, 0.78, "Balanced speed and handling."],
  ["Drift", 5, 7, 1, 0.78, "More time to aim, slower travel."],
  ["Zip", 10, 16, 1, 0.78, "Fast flight and recovery. Less time to react."],
  ["Echo", 18, 11, 3, 0.78, "See three bounces ahead. Slower recovery."],
  ["Loop", 25, 9, 1, 1.25, "Wide catch radius, slower flight."],
  ["Ray", 40, 11, 0, 0.78, "Four bounces in Time Bend. Shorter normal sight."],
] as const;
export const tabs = ["Weapons", "Finishes", "Outfits", "Bullets", "Trails"];
export const items = [
  guns.map((g) => g[0]),
  "Carbon Chrome Ember Pearl Moss Rust Ink Mint Candy Royal Copper Onyx".split(
    " ",
  ),
  "Classic Shadow Frost Blaze Ghost Rogue Gold Midnight".split(" "),
  "Spark Comet Frostbite Firefly Nova Bubble Bolt Eclipse Stardust Glitch".split(
    " ",
  ),
  "Smoke Ribbon Lightning Flame Mist Pulse Rainbow Void".split(" "),
];
export const colors = [
  [],
  [
    0x333a47, 0xbdd8fa, 0xd73614, 0xffead2, 0x536544, 0xaa4b23, 0x282166,
    0x35e6cd, 0xff5082, 0x6026ab, 0xf58c48, 0x090910,
  ],
  [
    0x222a3d, 0x0a0c10, 0xe1f5ff, 0xe12c27, 0x94a6bf, 0x917446, 0xbc8327,
    0x202978,
  ],
  [
    0xffb326, 0xff5a10, 0x66dbff, 0xa2fa45, 0xffd7f3, 0x43ffe0, 0x527dff,
    0xd955ff, 0xff87a9, 0x37ffbf,
  ],
  [
    0xf8eddf, 0x60eaff, 0xb7caff, 0xff4a16, 0x8bffea, 0xffec57, 0xde56ff,
    0x873eff,
  ],
];
export const badges = [
  ["First Hit", "Eliminate an enemy"],
  ["Nice Catch", "Perform a Snap"],
  ["Pinball", "Bounce 5 times in one shot"],
  ["Clean Sweep", "Clear a mission in one shot"],
  ["Triple Trouble", "Hit 3 enemies in one flight"],
  ["Untouchable", "Clear 10 missions without Recall"],
  ["One and Done", "Earn gold without a Bend"],
  ["Perfect Ten", "Earn gold in 10 consecutive missions"],
  ["King Slayer", "Defeat King"],
  ["The Collector", "Unlock all weapons"],
  ["Fashion Icon", "Own all outfits"],
  ["Century", "Complete 100 missions"],
  ["Legend", "Complete 500 missions"],
];
export const cost = (category: number, index: number) =>
  index ? Math.min(1500, index * (category === 2 ? 200 : 100)) : 0;
export const rank = (n: number) =>
  ["Rookie", "Scout", "Agent", "Elite", "Legend"][capacity(n) - 1];
export const capacity = (n: number) =>
  1 + Number(n >= 7) + Number(n >= 16) + Number(n >= 31) + Number(n >= 51);
export const asset = (file: string) =>
  (process.env.NEXT_PUBLIC_BASE || "") + "/" + file;
