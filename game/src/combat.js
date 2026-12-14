// Ordinary encounters: foes telegraph, keystones answer.
// The choice every fight asks: strike the foe, step off its marked tile,
// or shatter a keystone and drop the ceiling - winning now, and leaving
// rubble that blocks your own road home.
import { W, H } from './world.js';

export function foeAt(region, x, y) {
  return region.foes.find((f) => f.hp > 0 && f.x === x && f.y === y) || null;
}

export function tileBlocked(game, region, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return 'the mountain wall';
  const tile = region.grid[y][x];
  if (tile === '#') return 'rock';
  if (tile === 'I') return 'a keystone pillar';
  if (tile === '%') return 'rubble from a fallen ceiling';
  if (tile === '=' && !game.gear.has('crampons')) return 'sheet ice - you need Crampons';
  if (tile === ':' && !game.gear.has('rope')) return 'the chasm - you need a Climbing Rope';
  if (tile === '~' && !game.gear.has('salt') && region.index === 5) return 'curse mist - you need Ward Salt';
  return null;
}

// Preview the collapse: the four tiles beyond a struck keystone.
export function collapsePreview(region, px, py, dx, dy) {
  const cells = [];
  let x = px + dx, y = py + dy;
  if (region.grid[y]?.[x] !== 'I') return cells;
  for (let i = 0; i < 4; i++) {
    x += dx; y += dy;
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) break;
    cells.push({ x, y });
    if (region.grid[y][x] === '#') break;
  }
  return cells;
}

export function shatterKeystone(game, dx, dy) {
  const region = game.pass.regions[game.regionIndex];
  const px = game.player.x, py = game.player.y;
  const cells = collapsePreview(region, px, py, dx, dy);
  if (!cells.length) {
    game.log = 'No keystone that way. Stand beside a pillar I, press X, then a direction.';
    return false;
  }
  region.grid[py + dy][px + dx] = '%';
  let crushed = 0;
  for (const cell of cells) {
    const foe = foeAt(region, cell.x, cell.y);
    if (foe) { foe.hp = 0; crushed++; game.kills++; checkQuestKill(game, foe); }
    if (region.grid[cell.y][cell.x] === '.') region.grid[cell.y][cell.x] = '%';
  }
  let synergy = '';
  if (game.gear.has('salt')) {
    for (const foe of region.foes) if (foe.hp > 0) foe.intent = null;
    synergy = ' Pick+salt synergy: the salt dust cancels every declared blow.';
  }
  game.log = (crushed
    ? `The ceiling falls! ${crushed} foe${crushed > 1 ? 's' : ''} crushed - and rubble now blocks that lane on your way home.`
    : 'The ceiling falls. Rubble blocks that lane - remember it on the way home.') + synergy;
  return true;
}

export function checkQuestKill(game, foe) {
  if (foe.quest && !game.pass.quest.done) {
    game.pass.quest.done = true;
    game.returning = true;
    game.log = 'The Pass Beast breaks and flees the pass! Now turn back - the mountain has changed behind you.';
  }
}

// SHOVE: always available. Push an adjacent foe two tiles; hazards bite.
export function shoveFoe(game, dx, dy) {
  const region = game.pass.regions[game.regionIndex];
  const foe = foeAt(region, game.player.x + dx, game.player.y + dy);
  if (!foe) { game.log = 'Shove needs a foe beside you. Press V, then a direction.'; return false; }
  let moved = 0;
  for (let i = 0; i < 2; i++) {
    const nx = foe.x + dx, ny = foe.y + dy;
    const tile = region.grid[ny]?.[nx];
    if (tile === ':' ) { foe.hp = 0; game.kills++; checkQuestKill(game, foe);
      game.log = `You shove the ${foe.name} into the chasm. It does not climb back.`; return true; }
    if (tile === '#' || tile === 'I' || tile === '%' || foeAt(region, nx, ny)) {
      foe.hp -= 2; moved++;
      game.log = `You slam the ${foe.name} into the rock for 2 (${Math.max(0, foe.hp)}/${foe.maxHp} HP).`;
      if (foe.hp <= 0) { game.kills++; checkQuestKill(game, foe); }
      return true;
    }
    foe.x = nx; foe.y = ny; moved++;
    if (tile === '=') { foe.hp -= 1; game.log = `You shove the ${foe.name} skidding over sheet ice (-1 HP, ${Math.max(0, foe.hp)}/${foe.maxHp}).`; }
  }
  foe.intent = null;
  if (!game.log.includes('shove')) game.log = `You shove the ${foe.name} back ${moved} tiles. Its declared blow is spoiled.`;
  if (foe.hp <= 0) { game.kills++; checkQuestKill(game, foe); }
  return true;
}

// BRACE: halve the next declared blow, bank +2 on your next strike.
export function brace(game) {
  game.braced = true;
  game.momentum = 2;
  game.log = 'You brace: the next declared blow lands for half, your next strike hits +2.';
  return true;
}

// Ward Salt, thrown: cancels every declared blow in the region. 2 charges.
export function throwSalt(game) {
  if (!game.gear.has('salt')) { game.log = 'You have no Ward Salt yet. It lies in region 5.'; return false; }
  if ((game.saltCharges ?? 2) <= 0) { game.log = 'The salt pouch is empty.'; return false; }
  game.saltCharges = (game.saltCharges ?? 2) - 1;
  const region = game.pass.regions[game.regionIndex];
  let cancelled = 0;
  for (const foe of region.foes) if (foe.hp > 0 && foe.intent) { foe.intent = null; foe.stunned = 1; cancelled++; }
  game.log = `Ward Salt bursts white - ${cancelled} declared blow${cancelled === 1 ? '' : 's'} cancelled. Salt left: ${game.saltCharges}/2.`;
  return true;
}

export function playerStrike(game, foe) {
  const dmg = 2 + (game.momentum || 0);
  game.momentum = 0;
  foe.hp -= dmg;
  if (foe.hp <= 0) {
    game.kills++;
    game.log = `You fell the ${foe.name}.`;
    checkQuestKill(game, foe);
  } else {
    game.log = `You strike the ${foe.name} (${foe.hp}/${foe.maxHp} HP). It marks its next blow in red - step off, strike again, or drop a ceiling on it.`;
  }
}

// Foes declare their blow a turn early: the red tile is where it lands.
export function foeTurn(game) {
  const region = game.pass.regions[game.regionIndex];
  const p = game.player;
  for (const foe of region.foes) {
    if (foe.hp <= 0 || foe.stunned > 0) { if (foe.stunned > 0) foe.stunned--; foe.intent = null; continue; }
    if (foe.intent) {
      const { x, y } = foe.intent;
      foe.intent = null;
      if (p.x === x && p.y === y) {
        const dmg = game.braced ? Math.ceil(foe.dmg / 2) : foe.dmg;
        game.braced = false;
        p.hp -= dmg;
        game.log = `The ${foe.name} lands its declared blow for ${dmg}. HP ${Math.max(0, p.hp)}/${p.maxHp}.`;
        if (p.hp <= 0) game.dead = foe.name;
        continue;
      }
    }
    const dist = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y);
    if (dist === 1) {
      foe.intent = { x: p.x, y: p.y };
    } else if (dist <= 9) {
      const stepX = Math.sign(p.x - foe.x), stepY = Math.sign(p.y - foe.y);
      const tries = Math.abs(p.x - foe.x) > Math.abs(p.y - foe.y)
        ? [[stepX, 0], [0, stepY]] : [[0, stepY], [stepX, 0]];
      for (const [dx, dy] of tries) {
        const nx = foe.x + dx, ny = foe.y + dy;
        const tile = region.grid[ny]?.[nx];
        if ((tile === '.' || tile === '<' || tile === '>') && !foeAt(region, nx, ny)
          && !(nx === p.x && ny === p.y)) {
          foe.x = nx; foe.y = ny; break;
        }
      }
    }
  }
}

export function ringBell(game) {
  if (!game.gear.has('bell')) { game.log = 'You have no Pass Bell yet.'; return false; }
  const region = game.pass.regions[game.regionIndex];
  let stunned = 0;
  for (const foe of region.foes) if (foe.hp > 0) { foe.stunned = 2; foe.intent = null; stunned++; }
  game.log = stunned
    ? `The Pass Bell rings out - ${stunned} foe${stunned > 1 ? 's' : ''} stunned for 2 turns.`
    : 'The bell rings over an empty pass.';
  return true;
}
