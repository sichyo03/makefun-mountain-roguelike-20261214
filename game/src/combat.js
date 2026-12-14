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
  game.log = crushed
    ? `The ceiling falls! ${crushed} foe${crushed > 1 ? 's' : ''} crushed - and rubble now blocks that lane on your way home.`
    : 'The ceiling falls. Rubble blocks that lane - remember it on the way home.';
  return true;
}

export function checkQuestKill(game, foe) {
  if (foe.quest && !game.pass.quest.done) {
    game.pass.quest.done = true;
    game.returning = true;
    game.log = 'The Pass Beast breaks and flees the pass! Now turn back - the mountain has changed behind you.';
  }
}

export function playerStrike(game, foe) {
  foe.hp -= 2;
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
        p.hp -= foe.dmg;
        game.log = `The ${foe.name} lands its declared blow for ${foe.dmg}. HP ${Math.max(0, p.hp)}/${p.maxHp}.`;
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
