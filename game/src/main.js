// When the Mountain Calls - one loop: cross nine regions, settle the
// seed's quest, and come back through a pass your own collapses changed.
import { buildPass, changePassOnReturn, GEAR } from './world.js';
import { foeAt, tileBlocked, shatterKeystone, playerStrike, foeTurn, ringBell, shoveFoe, brace, throwSalt } from './combat.js';
import { renderMap, renderPanel, renderChoice, renderEnd, renderThenNow } from './render.js';

const params = new URLSearchParams(location.search);
const seed = params.get('seed') || 'MOUNTAIN-7';
const shot = params.get('shot');

function newGame(seedText) {
  const pass = buildPass(seedText);
  const game = {
    pass, regionIndex: 0, turn: 0, kills: 0,
    player: { x: 2, y: 9, hp: 16, maxHp: 16 },
    gear: new Set(), returning: false, dead: null, won: false, aim: null, saltCharges: 2, braced: false, momentum: 0, shoveAim: false,
    log: 'The mountain calls. Cross the pass, settle the quest, and come back alive.',
  };
  pass.regions[0].visited = true;
  pass.regions[0].firstSeen = pass.regions[0].grid.map((r) => [...r]);
  return game;
}

let game = newGame(seed);

function draw() {
  document.getElementById('panel').innerHTML = renderPanel(game);
  document.getElementById('map').innerHTML = renderMap(game);
  document.getElementById('choice').innerHTML = renderChoice(game);
  document.getElementById('thenow').innerHTML = renderThenNow(game);
  document.getElementById('log').textContent = game.log;
  const end = document.getElementById('end');
  if (game.dead || game.won) {
    end.innerHTML = renderEnd(game);
    end.style.display = 'block';
  } else {
    end.style.display = 'none';
  }
}

function enterRegion(index, fromWest) {
  game.regionIndex = index;
  const region = game.pass.regions[index];
  region.visited = true;
  if (!region.firstSeen) region.firstSeen = region.grid.map((r) => [...r]);
  game.player.x = fromWest ? 2 : 31;
  game.player.y = 9;
  game.log = `Region ${index + 1}/9 - ${region.name}.${game.returning ? ' Avalanche and meltwater have changed it.' : ''}`;
}

function pickup() {
  const region = game.pass.regions[game.regionIndex];
  const item = region.items.find((i) => !i.taken && i.x === game.player.x && i.y === game.player.y);
  if (!item) return;
  item.taken = true;
  if (item.quest) {
    game.pass.quest.done = true;
    game.returning = true;
    changePassOnReturn(game.pass);
    game.log = `${game.pass.quest.target} is yours. Turn back - avalanche, meltwater and your own rubble wait on the road home.`;
  } else {
    game.gear.add(item.gear);
    game.log = `Picked up ${GEAR[item.gear].name}: ${GEAR[item.gear].use}.`;
  }
}

function takeTurn() {
  game.turn++;
  foeTurn(game);
  draw();
}

function move(dx, dy) {
  if (game.dead || game.won) return;
  if (game.aim) {
    game.aim = null;
    if (shatterKeystone(game, dx, dy)) takeTurn(); else draw();
    return;
  }
  if (game.shoveAim) {
    game.shoveAim = false;
    if (shoveFoe(game, dx, dy)) takeTurn(); else draw();
    return;
  }
  const region = game.pass.regions[game.regionIndex];
  const nx = game.player.x + dx, ny = game.player.y + dy;
  const foe = foeAt(region, nx, ny);
  if (foe) { playerStrike(game, foe); takeTurn(); return; }
  const blocked = tileBlocked(game, region, nx, ny);
  if (blocked) { game.log = `Blocked by ${blocked}.`; draw(); return; }
  game.player.x = nx;
  game.player.y = ny;
  const tile = region.grid[ny][nx];
  if (tile === '>' && game.regionIndex < 8) enterRegion(game.regionIndex + 1, true);
  else if (tile === '<' && game.regionIndex > 0) enterRegion(game.regionIndex - 1, false);
  else if (tile === '<' && game.regionIndex === 0 && game.pass.quest.done) {
    game.won = true;
    game.log = 'Home, with the quest settled.';
  }
  pickup();
  takeTurn();
}

const DIRS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
};

document.addEventListener('keydown', (event) => {
  const key = event.key;
  if ((game.dead || game.won) && (key === 'r' || key === 'R')) { game = newGame(seed); draw(); return; }
  if ((game.dead || game.won) && (key === 'n' || key === 'N')) {
    game = newGame('MOUNTAIN-' + Math.floor(Math.random() * 9999));
    draw();
    return;
  }
  if (key === 'Escape') { game.aim = null; draw(); return; }
  if (key === 'x' || key === 'X') {
    if (!game.gear.has('pick')) { game.log = 'You need the Mining Pick to shatter a keystone. It lies in region 1.'; draw(); return; }
    game.aim = { dx: 1, dy: 0 };
    game.log = 'Aim: press a direction to strike the keystone pillar I beside you.';
    draw();
    return;
  }
  if (key === 'B') { if (ringBell(game)) takeTurn(); else draw(); return; }
  if (key === 'v' || key === 'V') { game.shoveAim = true; game.log = 'Shove: press a direction toward the foe beside you.'; draw(); return; }
  if (key === '.') { brace(game); takeTurn(); return; }
  if (key === 't' || key === 'T') { if (throwSalt(game)) takeTurn(); else draw(); return; }
  const dir = DIRS[key] || DIRS[key.toLowerCase()];
  if (dir) { event.preventDefault(); move(dir[0], dir[1]); }
});

// Staged screenshot states: real renders of this same code, set by URL.
function stageShot(name) {
  if (name === 'cover') {
    game.regionIndex = 2;
    game.pass.regions.forEach((r, i) => { r.visited = i <= 2; });
    game.gear = new Set(['pick', 'crampons', 'rope', 'salt']);
    game.player = { x: 13, y: 9, hp: 13, maxHp: 16 };
    game.turn = 87; game.kills = 4;
    const region = game.pass.regions[2];
    region.grid[9][14] = 'I';
    region.grid[9][15] = '.'; region.grid[9][16] = '.'; region.grid[9][17] = '.';
    region.foes = [
      { glyph: 'k', name: 'ice kobold', hp: 4, maxHp: 4, dmg: 1, x: 16, y: 9, intent: null },
      { glyph: 'k', name: 'ice kobold', hp: 3, maxHp: 4, dmg: 1, x: 17, y: 9, intent: null },
      { glyph: 'w', name: 'pass wolf', hp: 5, maxHp: 5, dmg: 2, x: 13, y: 11, intent: { x: 13, y: 10 } },
    ];
    game.aim = { dx: 1, dy: 0 };
    game.log = 'Two kobolds under one ceiling, a wolf declaring 2. Five priced answers - pick one.';
  } else if (name === 'gate') {
    game.regionIndex = 3;
    game.pass.regions.forEach((r, i) => { r.visited = i <= 3; });
    game.gear = new Set(['pick', 'crampons']);
    game.player = { x: 14, y: 9, hp: 12, maxHp: 16 };
    game.turn = 121; game.kills = 6;
    game.log = 'The chasm cuts region 4 in two. Without the Climbing Rope from region 3, the pass ends here.';
  } else if (name === 'return') {
    game.pass.regions[1].firstSeen = game.pass.regions[1].grid.map((r) => [...r]);
    game.pass.quest.done = true;
    game.returning = true;
    changePassOnReturn(game.pass);
    game.regionIndex = 1;
    game.pass.regions.forEach((r) => { r.visited = true; });
    game.gear = new Set(['pick', 'crampons', 'rope', 'lantern', 'salt', 'bell']);
    game.player = { x: 24, y: 9, hp: 8, maxHp: 16 };
    game.turn = 264; game.kills = 11;
    game.log = 'Returning: avalanche rubble and meltwater have rewritten region 2. Your own collapses block the old lanes.';
  } else if (name === 'end') {
    game.regionIndex = 6;
    game.pass.regions.forEach((r, i) => { r.visited = i <= 6; });
    game.gear = new Set(['pick', 'crampons', 'rope', 'lantern', 'salt']);
    game.player = { x: 18, y: 9, hp: 0, maxHp: 16 };
    game.turn = 198; game.kills = 9;
    game.dead = 'a pass wolf';
    game.log = 'The declared blow lands. Death ends the run.';
  }
}

if (shot) stageShot(shot);
draw();
