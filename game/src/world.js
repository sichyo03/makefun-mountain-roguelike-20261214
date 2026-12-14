// The pass: nine connected regions, one seeded quest, gear that gates danger.
import { makeRng } from './rng.js';

export const W = 34;
export const H = 19;

export const REGION_NAMES = [
  'Trailhead Pines', 'Scree Steps', 'Icefall Gallery', 'The Chasm Bridge',
  'Lantern Dark', 'Salt Flats', 'Wolf Hollow', 'Avalanche Shelf', 'The Summit Shrine',
];

// Each gate names the gear that opens it; the gear always lies before its gate.
export const GATES = [
  null, null,
  { gear: 'crampons', label: 'sheet ice', glyph: '=' },
  { gear: 'rope', label: 'the chasm', glyph: ':' },
  { gear: 'lantern', label: 'pitch dark', glyph: ' ' },
  { gear: 'salt', label: 'curse mist', glyph: '~' },
  null, null, null,
];

export const GEAR = {
  pick: { glyph: '/', name: 'Mining Pick', use: 'shatter keystones (X + direction)' },
  crampons: { glyph: '}', name: 'Crampons', use: 'cross sheet ice' },
  rope: { glyph: '&', name: 'Climbing Rope', use: 'cross the chasm' },
  lantern: { glyph: '(', name: 'Storm Lantern', use: 'see in pitch dark' },
  salt: { glyph: '%', name: 'Ward Salt', use: 'walk through curse mist' },
  bell: { glyph: '!', name: 'Pass Bell', use: 'ring (B): stun every foe in sight' },
};

const QUESTS = [
  { kind: 'relic', verb: 'Recover', target: 'the Sunken Relic', glyph: '*' },
  { kind: 'curse', verb: 'Break', target: 'the Cairn Curse', glyph: 'O' },
  { kind: 'beast', verb: 'Drive out', target: 'the Pass Beast', glyph: 'B' },
];

const FOES = [
  { glyph: 'g', name: 'scree goblin', hp: 3, dmg: 1 },
  { glyph: 'k', name: 'ice kobold', hp: 4, dmg: 1 },
  { glyph: 'w', name: 'pass wolf', hp: 5, dmg: 2 },
  { glyph: 's', name: 'mist shade', hp: 4, dmg: 2 },
];

function blankGrid(fill) {
  return Array.from({ length: H }, () => Array(W).fill(fill));
}

function carveRegion(rng, index) {
  const grid = blankGrid('#');
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) grid[y][x] = '.';
  // Rock spurs make lanes; keystone pillars hold the ceiling up.
  for (let i = 0; i < 26; i++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 3);
    grid[y][x] = '#';
  }
  // Biome dressing per region, walkable: pines, scree, snow, shards.
  const dressing = ['^', ',', '*', ',', ' ', ',', '^', '*', '+'][index];
  for (let i = 0; i < 46; i++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 3);
    if (grid[y][x] === '.') grid[y][x] = dressing === ' ' ? '.' : dressing;
  }
  grid[Math.floor(H / 2)].fill('.');
  const pillars = [];
  for (let i = 0; i < 5; i++) {
    const x = rng.int(4, W - 5), y = rng.int(3, H - 4);
    if (grid[y][x] === '.') { grid[y][x] = 'I'; pillars.push({ x, y }); }
  }
  const gate = GATES[index];
  if (gate) {
    const gx = Math.floor(W / 2);
    for (let y = 1; y < H - 1; y++) if (grid[y][gx] !== 'I') grid[y][gx] = gate.glyph;
    grid[Math.floor(H / 2)][gx] = gate.glyph;
  }
  grid[Math.floor(H / 2)][1] = '<';
  grid[Math.floor(H / 2)][W - 2] = '>';
  return { grid, pillars };
}

export function buildPass(seedText) {
  const rng = makeRng(seedText);
  const quest = { ...rng.pick(QUESTS), region: rng.int(6, 8), done: false };
  const regions = REGION_NAMES.map((name, index) => {
    const { grid, pillars } = carveRegion(rng, index);
    const foes = [];
    const foeCount = index === 0 ? 1 : rng.int(2, 4);
    for (let i = 0; i < foeCount; i++) {
      const base = FOES[Math.min(FOES.length - 1, Math.floor(index / 3) + rng.int(0, 1))];
      foes.push({
        ...base, id: `${index}-${i}`,
        x: rng.int(8, W - 4), y: rng.int(2, H - 3),
        maxHp: base.hp, intent: null,
      });
    }
    return { name, index, grid, pillars, foes, items: [], visited: false, changed: false };
  });
  // Gear placement: pick early, each gate key one or two regions before its gate.
  const drops = [
    [0, 'pick'], [1, 'crampons'], [2, 'rope'], [3, 'lantern'],
    [4, 'salt'], [5, 'bell'],
  ];
  for (const [region, gear] of drops) {
    regions[region].items.push({ gear, x: 5 + region, y: 3 + (region % 5) });
  }
  // The quest target waits in its region; the clue always tells the truth.
  const targetRegion = regions[quest.region];
  if (quest.kind === 'beast') {
    targetRegion.foes.push({
      glyph: 'B', name: 'the Pass Beast', hp: 14, maxHp: 14, dmg: 3,
      id: 'beast', x: W - 6, y: Math.floor(H / 2), intent: null, quest: true,
    });
  } else {
    targetRegion.items.push({ quest: true, gear: null, x: W - 5, y: Math.floor(H / 2) });
  }
  const gateGear = GATES[quest.region] ? GEAR[GATES[quest.region].gear].name : 'your pick';
  quest.clue = `True clue: ${quest.target} waits in region ${quest.region + 1}, ${REGION_NAMES[quest.region]}. Bring ${gateGear}.`;
  return { seed: seedText, quest, regions };
}

// The way back is not the way up: avalanche, meltwater and bolder foes.
export function changePassOnReturn(pass) {
  for (const region of pass.regions) {
    if (region.changed) continue;
    region.changed = true;
    const rng = makeRng(pass.seed + ':return:' + region.index);
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (region.grid[y][x] === '.' && rng.chance(0.09)) region.grid[y][x] = '%';
        else if (region.grid[y][x] === '.' && y > H - 6 && rng.chance(0.12)) region.grid[y][x] = '~';
      }
    }
    region.grid[Math.floor(H / 2)][1] = '<';
    region.grid[Math.floor(H / 2)][W - 2] = '>';
    for (const foe of region.foes) { foe.hp += 2; foe.maxHp += 2; foe.bold = true; }
  }
}
