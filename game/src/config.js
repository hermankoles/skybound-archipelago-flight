// Skybound Archipelago — stage definitions and shared tuning.
// One job: describe the three sorties and the numbers the flight model uses.

export const VIEW = { width: 1280, height: 720 };

export const FLIGHT = {
  minSpeed: 42,          // knots at idle throttle
  maxSpeed: 168,         // knots at full boost
  cruiseSpeed: 96,
  maxAltitude: 4200,     // feet shown on the altimeter
  minAltitude: 120,
  lateralLimit: 1.15,    // how far the plane may drift from the course line
  fuelDrainCruise: 0.55, // fuel units per second at cruise
  fuelDrainBoost: 1.9,
  ringFuelSip: 2.2,      // a threaded ring tops the tank up a little
  startFuel: 100,
  startHull: 100,
};

export const STAGES = [
  {
    name: 'Dawn Coast',
    brief: 'Thread 8 golden rings over the waking islands.',
    ringsNeeded: 8,
    length: 3150,        // course units until the stage ends (rings to spare)
    spawnEvery: 265,
    stormChance: 0.16,
    spireChance: 0.14,
    sky: ['#2b4a7a', '#7fb2d9', '#f6c98b'],
    sea: '#1d5f7a',
    seaLight: '#2e86a3',
    island: '#3e7d4e',
    islandTop: '#69a85c',
    sun: '#ffd98a',
    sunHeight: 0.34,
    fog: 'rgba(246,201,139,0.20)',
  },
  {
    name: 'Storm Pass',
    brief: 'Thread 12 rings. Lightning guards the narrow pass.',
    ringsNeeded: 12,
    length: 3950,
    spawnEvery: 235,
    stormChance: 0.34,
    spireChance: 0.24,
    sky: ['#1c2733', '#46586b', '#8fa3b5'],
    sea: '#17384a',
    seaLight: '#24536b',
    island: '#2c4a3a',
    islandTop: '#476b4f',
    sun: '#cfd8de',
    sunHeight: 0.20,
    fog: 'rgba(120,140,160,0.28)',
  },
  {
    name: 'Sunset Summit',
    brief: 'Thread 16 rings, then line up on the summit runway.',
    ringsNeeded: 16,
    length: 4750,
    spawnEvery: 205,
    stormChance: 0.26,
    spireChance: 0.34,
    sky: ['#33254d', '#9a4a6b', '#f59a56'],
    sea: '#274b6e',
    seaLight: '#3a6a92',
    island: '#4a4a3d',
    islandTop: '#7d7a4e',
    sun: '#ffb347',
    sunHeight: 0.42,
    fog: 'rgba(245,154,86,0.22)',
  },
];

export const SCORE = {
  ring: 250,
  nearMiss: 60,
  closeShave: 90,
  fuelPickup: 40,
  stageClearFuelBonus: 4,   // per remaining fuel unit
  stageClearHullBonus: 3,   // per remaining hull point
  maxCombo: 8,
};

export function stageAt(index) {
  return STAGES[Math.min(index, STAGES.length - 1)];
}
