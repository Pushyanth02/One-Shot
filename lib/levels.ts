export type EnemyType = 'sentinel' | 'aegis' | 'patrol' | 'conduit';

export type MiniCharVariant = 'bandit' | 'knight' | 'soldier' | 'zombie';

export interface EnemySpec {
  id: string;
  type: EnemyType;
  variant: MiniCharVariant;
  x: number;
  z: number;
  facingAngle: number;
  moveSpeed: number;
  waypoints?: Array<{x: number; z: number}>;
}

export type ObstacleType = 'arena_wall' | 'monolith' | 'deflector' | 'barrel';

export interface ObstacleSpec {
  id: string;
  type: ObstacleType;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotationY?: number;
}

export interface BiomePalette {
  name: string;
  skyColor: string;
  fogColor: string;
  groundPrimary: string;
  groundSecondary: string;
  cliffColor: string;
  wallColor: string;
  wallTrimColor: string;
  foliageColor: string;
  sunColor: string;
  hemiSky: string;
  hemiGround: string;
}

export interface LevelConfig {
  id: number;
  title: string;
  subtitle: string;
  tacticalBrief: string;
  parRedirects: number;
  arenaHalfSize: number; // Half-width/depth of the ricochet wall enclosure
  biome: BiomePalette;
  playerStart: {x: number; z: number; angle: number};
  enemies: EnemySpec[];
  obstacles: ObstacleSpec[];
}

export const BIOMES: Record<string, BiomePalette> = {
  canyon: {
    name: 'Mini Arena: Redstone Fort',
    skyColor: '#19141b',
    fogColor: '#19141b',
    groundPrimary: '#c28d63',
    groundSecondary: '#a67249',
    cliffColor: '#6e422c',
    wallColor: '#cbd5e1',
    wallTrimColor: '#f59e0b',
    foliageColor: '#598c42',
    sunColor: '#ffcf96',
    hemiSky: '#8bb4db',
    hemiGround: '#593825',
  },
  caldera: {
    name: 'Mini Arena: Obsidian Keep',
    skyColor: '#10141f',
    fogColor: '#10141f',
    groundPrimary: '#525b6e',
    groundSecondary: '#3f4756',
    cliffColor: '#252a36',
    wallColor: '#94a3b8',
    wallTrimColor: '#38bdf8',
    foliageColor: '#8c6946',
    sunColor: '#ffb580',
    hemiSky: '#7597c7',
    hemiGround: '#292730',
  },
  alpine: {
    name: 'Mini Arena: Frostpeak Courtyard',
    skyColor: '#121d2b',
    fogColor: '#121d2b',
    groundPrimary: '#b8cce0',
    groundSecondary: '#94aec7',
    cliffColor: '#4e6075',
    wallColor: '#e2e8f0',
    wallTrimColor: '#06b6d4',
    foliageColor: '#356659',
    sunColor: '#fff5de',
    hemiSky: '#a8cef2',
    hemiGround: '#435566',
  },
  oasis: {
    name: 'Mini Arena: Emerald Ruins',
    skyColor: '#111c19',
    fogColor: '#111c19',
    groundPrimary: '#968b68',
    groundSecondary: '#786e51',
    cliffColor: '#4f4835',
    wallColor: '#d6d3d1',
    wallTrimColor: '#10b981',
    foliageColor: '#438a62',
    sunColor: '#ffe6b3',
    hemiSky: '#86c4b5',
    hemiGround: '#453e2e',
  },
};

/**
 * Generates the 8 enclosing perimeter ricochet walls (4 cardinal + 4 angled corner bank bumpers)
 * around the arena so the bullet always ricochets cleanly inside the map.
 */
export function buildPerimeterWalls(halfSize: number = 14.0): ObstacleSpec[] {
  const thickness = 1.2;
  const height = 2.6;
  const cardinalLen = halfSize * 1.45;
  const cornerOffset = halfSize * 0.84;
  const cornerLen = halfSize * 0.52;

  return [
    // North, South, East, West Ricochet Walls
    {
      id: 'wall_north',
      type: 'arena_wall',
      x: 0,
      z: -halfSize,
      width: cardinalLen,
      depth: thickness,
      height,
      rotationY: 0,
    },
    {
      id: 'wall_south',
      type: 'arena_wall',
      x: 0,
      z: halfSize,
      width: cardinalLen,
      depth: thickness,
      height,
      rotationY: 0,
    },
    {
      id: 'wall_west',
      type: 'arena_wall',
      x: -halfSize,
      z: 0,
      width: thickness,
      depth: cardinalLen,
      height,
      rotationY: 0,
    },
    {
      id: 'wall_east',
      type: 'arena_wall',
      x: halfSize,
      z: 0,
      width: thickness,
      depth: cardinalLen,
      height,
      rotationY: 0,
    },
    // 4 Angled 45-degree Corner Ricochet Bumpers
    {
      id: 'wall_nw',
      type: 'arena_wall',
      x: -cornerOffset,
      z: -cornerOffset,
      width: cornerLen,
      depth: thickness,
      height,
      rotationY: Math.PI / 4,
    },
    {
      id: 'wall_ne',
      type: 'arena_wall',
      x: cornerOffset,
      z: -cornerOffset,
      width: cornerLen,
      depth: thickness,
      height,
      rotationY: -Math.PI / 4,
    },
    {
      id: 'wall_sw',
      type: 'arena_wall',
      x: -cornerOffset,
      z: cornerOffset,
      width: cornerLen,
      depth: thickness,
      height,
      rotationY: -Math.PI / 4,
    },
    {
      id: 'wall_se',
      type: 'arena_wall',
      x: cornerOffset,
      z: cornerOffset,
      width: cornerLen,
      depth: thickness,
      height,
      rotationY: Math.PI / 4,
    },
  ];
}

/**
 * Deterministic terrain elevation: flat tactical floor inside the walled arena
 * so multi-wall ricochets stay true, with sculpted hills outside the arena walls.
 */
export function groundHeightAt(
  x: number,
  z: number,
  levelId: number = 1,
  arenaHalfSize: number = 14.0
): number {
  const seed = levelId * 1.73;
  const maxCoord = Math.max(Math.abs(x), Math.abs(z));

  if (maxCoord <= arenaHalfSize + 0.8) {
    // Gentle micro-relief inside the arena
    return Math.sin(x * 0.2 + seed) * Math.cos(z * 0.2 - seed) * 0.05;
  }

  const dist = Math.sqrt(x * x + z * z);
  const excess = Math.max(0, dist - (arenaHalfSize + 1.5));
  const ridgeNoise =
    1 +
    0.3 * Math.sin(Math.atan2(z, x) * 6 + seed) +
    0.2 * Math.cos(dist * 0.5 - seed);
  return Math.pow(Math.min(excess, 22) * 0.26, 1.6) * ridgeNoise;
}

export const LEVELS: LevelConfig[] = [
  {
    id: 1,
    title: 'Sector 01: Chrono Redirect',
    subtitle: 'Redstone Ricochet Courtyard',
    tacticalBrief:
      'Fire your SINGLE bullet! Press SPACE or Right-Click mid-flight to STOP TIME, aim a new trajectory (or bounce off the arena walls), and Left-Click to redirect until all mobile bandits fall!',
    parRedirects: 3,
    arenaHalfSize: 14.0,
    biome: BIOMES.canyon,
    playerStart: {x: 0, z: 10.2, angle: 0},
    enemies: [
      {
        id: 'e1',
        type: 'sentinel',
        variant: 'bandit',
        x: -7.5,
        z: 2.0,
        facingAngle: 0.4,
        moveSpeed: 3.2,
        waypoints: [
          {x: -8.5, z: 4.5},
          {x: -4.5, z: -2.0},
          {x: -9.0, z: -4.5},
        ],
      },
      {
        id: 'e2',
        type: 'sentinel',
        variant: 'soldier',
        x: 0,
        z: -7.0,
        facingAngle: 0,
        moveSpeed: 3.6,
        waypoints: [
          {x: -5.5, z: -7.5},
          {x: 5.5, z: -7.5},
          {x: 0, z: -4.0},
        ],
      },
      {
        id: 'e3',
        type: 'sentinel',
        variant: 'bandit',
        x: 7.5,
        z: 2.0,
        facingAngle: -0.4,
        moveSpeed: 3.2,
        waypoints: [
          {x: 8.5, z: 4.5},
          {x: 4.5, z: -2.0},
          {x: 9.0, z: -4.5},
        ],
      },
      {
        id: 'e4',
        type: 'patrol',
        variant: 'soldier',
        x: 0,
        z: -1.5,
        facingAngle: 0,
        moveSpeed: 4.0,
        waypoints: [
          {x: -6.5, z: 5.0},
          {x: 6.5, z: 5.0},
        ],
      },
    ],
    obstacles: [
      ...buildPerimeterWalls(14.0),
      {id: 'o1', type: 'monolith', x: 0, z: 1.5, width: 4.4, depth: 1.8, height: 2.4},
    ],
  },
  {
    id: 2,
    title: 'Sector 02: Wall-Bank Backstab',
    subtitle: 'Armored Knight Patrols',
    tacticalBrief:
      'Armored Mini-Knights carry frontal shields as they march! Ricochet your bullet off the perimeter walls or press SPACE to Stop Time mid-flight and redirect into their unshielded backs.',
    parRedirects: 4,
    arenaHalfSize: 14.0,
    biome: BIOMES.canyon,
    playerStart: {x: 0, z: 10.5, angle: 0},
    enemies: [
      {
        id: 'e1',
        type: 'aegis',
        variant: 'knight',
        x: -5.5,
        z: 0.5,
        facingAngle: 0,
        moveSpeed: 2.6,
        waypoints: [
          {x: -8.0, z: 2.5},
          {x: -3.5, z: -2.5},
        ],
      },
      {
        id: 'e2',
        type: 'aegis',
        variant: 'knight',
        x: 5.5,
        z: 0.5,
        facingAngle: 0,
        moveSpeed: 2.6,
        waypoints: [
          {x: 8.0, z: 2.5},
          {x: 3.5, z: -2.5},
        ],
      },
      {
        id: 'e3',
        type: 'sentinel',
        variant: 'bandit',
        x: -4.0,
        z: -8.0,
        facingAngle: 0,
        moveSpeed: 3.8,
        waypoints: [
          {x: -7.5, z: -8.5},
          {x: 0, z: -6.5},
        ],
      },
      {
        id: 'e4',
        type: 'sentinel',
        variant: 'bandit',
        x: 4.0,
        z: -8.0,
        facingAngle: 0,
        moveSpeed: 3.8,
        waypoints: [
          {x: 7.5, z: -8.5},
          {x: 0, z: -9.5},
        ],
      },
    ],
    obstacles: [
      ...buildPerimeterWalls(14.0),
      {id: 'o1', type: 'monolith', x: 0, z: 4.2, width: 3.6, depth: 1.6, height: 2.4},
      {id: 'o2', type: 'deflector', x: -9.5, z: -4.5, width: 2.4, depth: 2.4, height: 2.3, rotationY: 0.78},
      {id: 'o3', type: 'deflector', x: 9.5, z: -4.5, width: 2.4, depth: 2.4, height: 2.3, rotationY: -0.78},
    ],
  },
  {
    id: 3,
    title: 'Sector 03: Ricochet Pinball',
    subtitle: 'Obsidian Keep Courtyard',
    tacticalBrief:
      'Use the enclosed arena walls and angled Deflector Prisms to pinball your single bullet across mobile squads. Freeze time at any point to line up the next precision redirect!',
    parRedirects: 4,
    arenaHalfSize: 14.0,
    biome: BIOMES.caldera,
    playerStart: {x: 0, z: 10.8, angle: 0},
    enemies: [
      {
        id: 'e1',
        type: 'sentinel',
        variant: 'soldier',
        x: -7.8,
        z: -5.5,
        facingAngle: 0.5,
        moveSpeed: 3.5,
        waypoints: [
          {x: -9.0, z: -3.5},
          {x: -5.0, z: -8.0},
        ],
      },
      {
        id: 'e2',
        type: 'sentinel',
        variant: 'bandit',
        x: -4.5,
        z: -7.5,
        facingAngle: 0.3,
        moveSpeed: 3.8,
        waypoints: [
          {x: -2.0, z: -8.5},
          {x: -7.5, z: -7.0},
        ],
      },
      {
        id: 'e3',
        type: 'aegis',
        variant: 'knight',
        x: 6.5,
        z: -4.5,
        facingAngle: -0.35,
        moveSpeed: 2.8,
        waypoints: [
          {x: 8.5, z: -2.5},
          {x: 3.5, z: -6.5},
        ],
      },
      {
        id: 'e4',
        type: 'patrol',
        variant: 'soldier',
        x: -3,
        z: 3.5,
        facingAngle: 0,
        moveSpeed: 4.4,
        waypoints: [
          {x: -7.5, z: 4.5},
          {x: 7.5, z: 4.5},
        ],
      },
      {
        id: 'e5',
        type: 'sentinel',
        variant: 'bandit',
        x: 6.5,
        z: -8.5,
        facingAngle: 0,
        moveSpeed: 3.6,
        waypoints: [
          {x: 9.0, z: -7.5},
          {x: 2.5, z: -9.5},
        ],
      },
    ],
    obstacles: [
      ...buildPerimeterWalls(14.0),
      {id: 'o1', type: 'monolith', x: -4.5, z: -1.0, width: 4.8, depth: 1.6, height: 2.5},
      {id: 'o2', type: 'monolith', x: 4.5, z: 0.5, width: 4.8, depth: 1.6, height: 2.5},
      {id: 'o3', type: 'barrel', x: -6.2, z: -6.0, width: 1.3, depth: 1.3, height: 1.8},
      {id: 'o4', type: 'deflector', x: -9.8, z: 1.5, width: 2.4, depth: 2.4, height: 2.4, rotationY: 0.6},
      {id: 'o5', type: 'deflector', x: 9.8, z: -5.5, width: 2.4, depth: 2.4, height: 2.4, rotationY: -0.6},
    ],
  },
  {
    id: 4,
    title: 'Sector 04: Undead Horde Sync',
    subtitle: 'Frostpeak Courtyard',
    tacticalBrief:
      'Linked Zombie Conduits roam the frozen courtyard and revive if not all struck within 8 seconds! Stop time mid-flight to chain all 3 roaming Zombies and the patrolling Knight in one bullet run.',
    parRedirects: 5,
    arenaHalfSize: 14.0,
    biome: BIOMES.alpine,
    playerStart: {x: 0, z: 10.8, angle: 0},
    enemies: [
      {
        id: 'e1',
        type: 'conduit',
        variant: 'zombie',
        x: -8.0,
        z: 2.5,
        facingAngle: 0,
        moveSpeed: 2.9,
        waypoints: [
          {x: -9.5, z: 5.5},
          {x: -7.0, z: -2.5},
        ],
      },
      {
        id: 'e2',
        type: 'conduit',
        variant: 'zombie',
        x: 0,
        z: -8.2,
        facingAngle: 0,
        moveSpeed: 3.1,
        waypoints: [
          {x: -5.0, z: -8.8},
          {x: 5.0, z: -8.8},
        ],
      },
      {
        id: 'e3',
        type: 'conduit',
        variant: 'zombie',
        x: 8.0,
        z: 2.5,
        facingAngle: 0,
        moveSpeed: 2.9,
        waypoints: [
          {x: 9.5, z: 5.5},
          {x: 7.0, z: -2.5},
        ],
      },
      {
        id: 'e4',
        type: 'aegis',
        variant: 'knight',
        x: 0,
        z: -1.5,
        facingAngle: 0,
        moveSpeed: 2.7,
        waypoints: [
          {x: -3.5, z: -1.5},
          {x: 3.5, z: -1.5},
        ],
      },
      {
        id: 'e5',
        type: 'patrol',
        variant: 'soldier',
        x: -6,
        z: -5.0,
        facingAngle: 0,
        moveSpeed: 4.2,
        waypoints: [
          {x: -8.0, z: -5.0},
          {x: 8.0, z: -5.0},
        ],
      },
    ],
    obstacles: [
      ...buildPerimeterWalls(14.0),
      {id: 'o1', type: 'deflector', x: -4.2, z: 3.5, width: 2.5, depth: 2.5, height: 2.4, rotationY: 0.35},
      {id: 'o2', type: 'deflector', x: 4.2, z: 3.5, width: 2.5, depth: 2.5, height: 2.4, rotationY: -0.35},
      {id: 'o3', type: 'monolith', x: 0, z: -5.0, width: 3.6, depth: 1.6, height: 2.4},
    ],
  },
  {
    id: 5,
    title: 'Sector 05: Corridor Ricochet Maze',
    subtitle: 'Emerald Ruins Enclosure',
    tacticalBrief:
      'Parallel ruin walls divide the arena into three lanes of moving guards. Bank your bullet off the North & South arena walls or freeze time to zig-zag across every lane!',
    parRedirects: 5,
    arenaHalfSize: 14.0,
    biome: BIOMES.oasis,
    playerStart: {x: -7.5, z: 10.5, angle: 0},
    enemies: [
      {
        id: 'e1',
        type: 'aegis',
        variant: 'knight',
        x: -7.5,
        z: 1.5,
        facingAngle: 0,
        moveSpeed: 2.8,
        waypoints: [
          {x: -9.5, z: 3.5},
          {x: -6.0, z: -1.5},
        ],
      },
      {
        id: 'e2',
        type: 'sentinel',
        variant: 'bandit',
        x: -7.5,
        z: -7.5,
        facingAngle: 0.2,
        moveSpeed: 3.7,
        waypoints: [
          {x: -9.5, z: -8.5},
          {x: -5.5, z: -5.5},
        ],
      },
      {
        id: 'e3',
        type: 'patrol',
        variant: 'soldier',
        x: 0,
        z: -2.5,
        facingAngle: 0,
        moveSpeed: 4.3,
        waypoints: [
          {x: 0, z: 5.5},
          {x: 0, z: -8.5},
        ],
      },
      {
        id: 'e4',
        type: 'aegis',
        variant: 'knight',
        x: 7.5,
        z: -6.5,
        facingAngle: Math.PI,
        moveSpeed: 2.8,
        waypoints: [
          {x: 6.0, z: -8.5},
          {x: 9.5, z: -3.5},
        ],
      },
      {
        id: 'e5',
        type: 'sentinel',
        variant: 'bandit',
        x: 7.5,
        z: 3.5,
        facingAngle: -0.3,
        moveSpeed: 3.8,
        waypoints: [
          {x: 5.8, z: 6.5},
          {x: 9.5, z: 0.5},
        ],
      },
    ],
    obstacles: [
      ...buildPerimeterWalls(14.0),
      {id: 'o1', type: 'monolith', x: -3.5, z: -0.5, width: 1.4, depth: 9.5, height: 2.4},
      {id: 'o2', type: 'monolith', x: 3.5, z: -0.5, width: 1.4, depth: 9.5, height: 2.4},
      {id: 'o3', type: 'barrel', x: 0, z: -6.5, width: 1.3, depth: 1.3, height: 1.8},
      {id: 'o4', type: 'deflector', x: 0, z: 6.8, width: 2.2, depth: 2.2, height: 2.4, rotationY: 0.78},
    ],
  },
  {
    id: 6,
    title: 'Sector 06: Grand Arena Showdown',
    subtitle: 'Citadel Omega Enclosure',
    tacticalBrief:
      'Seven mobile Mini-Character defenders patrol the Grand Arena. Stop time mid-flight as many times as needed, ricochet off the perimeter walls, and defeat all 7 with your single bullet!',
    parRedirects: 6,
    arenaHalfSize: 14.0,
    biome: BIOMES.caldera,
    playerStart: {x: 0, z: 10.8, angle: 0},
    enemies: [
      {
        id: 'e1',
        type: 'aegis',
        variant: 'knight',
        x: -8.0,
        z: 4.0,
        facingAngle: 0.25,
        moveSpeed: 3.0,
        waypoints: [
          {x: -10.0, z: 5.5},
          {x: -6.0, z: 1.5},
        ],
      },
      {
        id: 'e2',
        type: 'aegis',
        variant: 'knight',
        x: 8.0,
        z: 4.0,
        facingAngle: -0.25,
        moveSpeed: 3.0,
        waypoints: [
          {x: 10.0, z: 5.5},
          {x: 6.0, z: 1.5},
        ],
      },
      {
        id: 'e3',
        type: 'conduit',
        variant: 'zombie',
        x: -8.5,
        z: -6.0,
        facingAngle: 0,
        moveSpeed: 3.2,
        waypoints: [
          {x: -10.0, z: -3.5},
          {x: -6.5, z: -8.5},
        ],
      },
      {
        id: 'e4',
        type: 'conduit',
        variant: 'zombie',
        x: 8.5,
        z: -6.0,
        facingAngle: 0,
        moveSpeed: 3.2,
        waypoints: [
          {x: 10.0, z: -3.5},
          {x: 6.5, z: -8.5},
        ],
      },
      {
        id: 'e5',
        type: 'aegis',
        variant: 'knight',
        x: 0,
        z: -3.0,
        facingAngle: 0,
        moveSpeed: 2.9,
        waypoints: [
          {x: -3.5, z: -3.0},
          {x: 3.5, z: -3.0},
        ],
      },
      {
        id: 'e6',
        type: 'patrol',
        variant: 'soldier',
        x: -5,
        z: -8.0,
        facingAngle: 0,
        moveSpeed: 4.6,
        waypoints: [
          {x: -7.5, z: -8.5},
          {x: 7.5, z: -8.5},
        ],
      },
      {
        id: 'e7',
        type: 'sentinel',
        variant: 'bandit',
        x: 0,
        z: -10.2,
        facingAngle: 0,
        moveSpeed: 3.8,
        waypoints: [
          {x: -4.5, z: -10.5},
          {x: 4.5, z: -10.5},
        ],
      },
    ],
    obstacles: [
      ...buildPerimeterWalls(14.0),
      {id: 'o1', type: 'monolith', x: -4.8, z: 0.5, width: 3.6, depth: 1.8, height: 2.4, rotationY: 0.2},
      {id: 'o2', type: 'monolith', x: 4.8, z: 0.5, width: 3.6, depth: 1.8, height: 2.4, rotationY: -0.2},
      {id: 'o3', type: 'monolith', x: 0, z: 5.0, width: 3.2, depth: 1.5, height: 2.3},
      {id: 'o4', type: 'barrel', x: -5.5, z: -5.2, width: 1.3, depth: 1.3, height: 1.8},
      {id: 'o5', type: 'barrel', x: 5.5, z: -5.2, width: 1.3, depth: 1.3, height: 1.8},
    ],
  },
];
