// Coral Skies — Island Hopper: every tuning number, colour and the whole world
// (islands, rings, beacons, runway) in one place. The playfield is a fixed
// 1280x800 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size.

export const FIELD = { width: 1280, height: 800 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** One world unit is 10 m; a knot is ~0.45 world units a second. */
export const KT = 0.45;
export const FT = 0.12; // one world unit of altitude is ~8.3 ft; display only

export const PLANE = {
  /** Top speed at full throttle, world units / s (~165 kt). */
  maxSpeed: 76,
  /** Lowest speed that still flies (~62 kt). */
  minSpeed: 28,
  /** Stall speed: below this the nose drops (~58 kt). */
  stallSpeed: 26,
  /** How fast speed chases the throttle's target. */
  accel: 9,
  /** Pitch rate, rad / s. */
  pitchRate: 0.55,
  maxPitch: 0.5,
  /** Roll rate, rad / s. */
  rollRate: 1.8,
  maxRoll: 1.05,
  /** Turn rate at full bank, rad / s. */
  turnRate: 0.6,
  /** Hull points; a hard hit costs 34, a graze 12. */
  hull: 100,
  lives: 3,
};

export const FUEL = {
  start: 100,
  /** Burn per second at full throttle; cruise burns ~0.5 / s. */
  burnFull: 0.75,
  burnIdle: 0.1,
  /** Below this the gauge flashes and the warning sounds. */
  lowAt: 25,
};

/** A ring's catch radius, world units. */
export const RING_RADIUS = 21;
/** How far past a ring you may fly before it counts as missed. */
export const RING_MISS_Z = 90;

export const RUNWAY = {
  x: 0,
  zStart: 5400,
  zEnd: 5850,
  halfWidth: 13,
  /** Touch down below this speed and descent to land (~120 kt). */
  maxLandSpeed: 54,
  maxLandDescent: 9,
};

/** The course runs from z = 0 to z = 6000 along +Z. */
export const COURSE_END_Z = 6000;

/**
 * The islands. kind: 'atoll' | 'peaks' | 'town' | 'volcano' | 'cay' | 'runway' | 'islet'.
 * peak is the height of the bump in world units; sigma shapes the slope.
 */
export const ISLANDS = [
  { name: 'Turtle Atoll', x: -130, z: 900, radius: 175, peak: 16, sigma: 95, kind: 'atoll' },
  { name: 'Twin Peaks', x: 150, z: 1700, radius: 205, peak: 88, sigma: 105, kind: 'peaks' },
  { name: 'Coral Town', x: -85, z: 2600, radius: 215, peak: 26, sigma: 110, kind: 'town' },
  { name: 'Mt. Ember', x: 125, z: 3500, radius: 195, peak: 128, sigma: 100, kind: 'volcano' },
  { name: 'Palm Cay', x: -165, z: 4300, radius: 140, peak: 14, sigma: 75, kind: 'cay' },
  { name: 'Runway Isle', x: 0, z: 5600, radius: 265, peak: 3, sigma: 150, kind: 'runway' },
  { name: 'Gull Rock', x: 255, z: 1250, radius: 62, peak: 9, sigma: 34, kind: 'islet' },
  { name: 'Shell Islet', x: -265, z: 2150, radius: 72, peak: 10, sigma: 38, kind: 'islet' },
  { name: 'Crab Key', x: 225, z: 3150, radius: 56, peak: 7, sigma: 30, kind: 'islet' },
  { name: 'Heron Rock', x: -245, z: 3950, radius: 66, peak: 9, sigma: 35, kind: 'islet' },
  { name: 'Dolphin Cay', x: 265, z: 4800, radius: 62, peak: 8, sigma: 33, kind: 'islet' },
  { name: 'Anchor Rock', x: 85, z: 5200, radius: 52, peak: 6, sigma: 28, kind: 'islet' },
];

/** Boats drifting on the sea: x, z, heading (rad), speed. */
export const BOATS = [
  { x: -40, z: 600, heading: 0.6, speed: 1.6, kind: 'sail' },
  { x: 190, z: 1500, heading: -0.4, speed: 2.4, kind: 'ferry' },
  { x: -220, z: 2300, heading: 1.2, speed: 1.4, kind: 'sail' },
  { x: 60, z: 3000, heading: 2.6, speed: 2.0, kind: 'ferry' },
  { x: -180, z: 4100, heading: -1.0, speed: 1.5, kind: 'sail' },
  { x: 140, z: 4900, heading: 0.2, speed: 2.2, kind: 'ferry' },
];

/**
 * The three missions. Each names its own ring/beacon course, fuel and weather,
 * so the same island chain plays three different sorties.
 */
export const MISSIONS = [
  {
    id: 'ring-run',
    name: 'Ring Run',
    tag: 'Fly all 8 rings, then land on Runway Isle',
    rings: [
      { x: -60, y: 130, z: 700 },
      { x: 80, y: 150, z: 1300 },
      { x: -100, y: 140, z: 1900 },
      { x: 120, y: 170, z: 2500 },
      { x: -40, y: 150, z: 3100 },
      { x: 100, y: 180, z: 3700 },
      { x: -120, y: 160, z: 4300 },
      { x: 0, y: 110, z: 4900 },
    ],
    beacons: [],
    fuel: 100,
    wind: 0,
    rain: false,
    sky: 'day',
  },
  {
    id: 'island-tour',
    name: 'Island Tour',
    tag: 'Visit 4 island beacons low and slow, then land',
    rings: [],
    beacons: [
      { name: 'Turtle Atoll', x: -130, y: 80, z: 900 },
      { name: 'Coral Town', x: -85, y: 90, z: 2600 },
      { name: 'Mt. Ember', x: 125, y: 185, z: 3500 },
      { name: 'Palm Cay', x: -165, y: 80, z: 4300 },
    ],
    fuel: 110,
    wind: 0,
    rain: false,
    sky: 'day',
  },
  {
    id: 'storm-run',
    name: 'Storm Run',
    tag: '6 rings in a squall — gusts, rain, half a tank',
    rings: [
      { x: -40, y: 140, z: 800 },
      { x: 100, y: 160, z: 1600 },
      { x: -110, y: 150, z: 2400 },
      { x: 90, y: 170, z: 3200 },
      { x: -60, y: 150, z: 4000 },
      { x: 20, y: 110, z: 4700 },
    ],
    beacons: [],
    fuel: 70,
    wind: 1,
    rain: true,
    sky: 'storm',
  },
];

export const SCORE = {
  ring: 100,
  beacon: 150,
  land: 500,
  /** Extra points per unit of fuel left on landing. */
  fuelPerUnit: 4,
  /** Time bonus per second under the par time, on landing. */
  timePerSecond: 6,
  parTime: 200,
};

export const PALETTE = {
  skyTopDay: '#2f7fd0',
  skyMidDay: '#7ec2ee',
  skyHorizonDay: '#cfeefb',
  skyTopStorm: '#3d4a5c',
  skyMidStorm: '#6d7d90',
  skyHorizonStorm: '#aab6c2',
  sun: '#fff3c4',
  seaDeep: '#0b5e7a',
  seaShallow: '#2fa8a0',
  seaSparkle: '#bfefff',
  sand: '#f2dfa7',
  grass: '#4da34d',
  grassDark: '#357a38',
  rock: '#8d7d6b',
  rockDark: '#6b5d4f',
  volcano: '#5d4a42',
  lava: '#ff7a2a',
  townRoof: '#d95f4b',
  townWall: '#f4ead8',
  lighthouse: '#f2f2f2',
  runway: '#3a3f46',
  runwayLine: '#f5f5f0',
  ring: '#ffb020',
  ringGlow: '#ffd76a',
  ringDone: '#58d68d',
  beacon: '#ff5fa2',
  cloud: '#ffffff',
  planeBody: '#ff6b4a',
  planeWing: '#ffd23f',
  planeTrim: '#ffffff',
  canopy: '#123a5c',
  hudText: '#eaf6ff',
  hudDim: '#9fc6dd',
  hudAmber: '#ffb020',
  hudRed: '#ff5a4e',
  hudGreen: '#58d68d',
  panel: 'rgba(8, 24, 40, 0.72)',
  panelEdge: 'rgba(160, 210, 240, 0.35)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'coral-skies.best';
