// Rendering: the map reads at a glance, the panel names seed, region,
// quest, clue and gear, and the choice bar states every fight's options.
import { W, H, GEAR, GATES } from './world.js';
import { foeAt, collapsePreview } from './combat.js';

const TILE_CLASS = {
  '#': 'rock', '.': 'floor', 'I': 'keystone', '%': 'rubble', '=': 'ice',
  ':': 'chasm', '~': 'mist', '<': 'door', '>': 'door', '*': 'quest', 'O': 'quest',
};

function esc(ch) {
  return ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '&' ? '&amp;' : ch;
}

export function renderMap(game) {
  const region = game.pass.regions[game.regionIndex];
  const dark = region.index === 4 && !game.gear.has('lantern');
  const preview = game.aim
    ? collapsePreview(region, game.player.x, game.player.y, game.aim.dx, game.aim.dy)
    : [];
  const previewSet = new Set(preview.map((c) => c.x + ',' + c.y));
  const intentSet = new Set(
    region.foes.filter((f) => f.hp > 0 && f.intent).map((f) => f.intent.x + ',' + f.intent.y),
  );
  let html = '';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dist = Math.abs(x - game.player.x) + Math.abs(y - game.player.y);
      if (dark && dist > 3) { html += '<span class="dark"> </span>'; continue; }
      let glyph = region.grid[y][x];
      let cls = TILE_CLASS[glyph] || 'floor';
      const item = region.items.find((i) => i.x === x && i.y === y && !i.taken);
      if (item) {
        glyph = item.quest ? game.pass.quest.glyph : GEAR[item.gear].glyph;
        cls = item.quest ? 'quest' : 'gear';
      }
      const foe = foeAt(region, x, y);
      if (foe) { glyph = foe.glyph; cls = foe.quest ? 'beast' : 'foe'; }
      if (x === game.player.x && y === game.player.y) { glyph = '@'; cls = 'hero'; }
      if (previewSet.has(x + ',' + y)) cls += ' collapse';
      if (intentSet.has(x + ',' + y)) cls += ' intent';
      html += `<span class="${cls}">${esc(glyph)}</span>`;
    }
    html += '\n';
  }
  return html;
}

export function renderPanel(game) {
  const region = game.pass.regions[game.regionIndex];
  const quest = game.pass.quest;
  const gearList = [...game.gear].map((g) => `${GEAR[g].glyph} ${GEAR[g].name}`).join('  ') || 'bare hands';
  const gate = GATES[region.index];
  const gateLine = gate
    ? (game.gear.has(gate.gear)
      ? `${gate.label}: open (${GEAR[gate.gear].name})`
      : `${gate.label}: BLOCKED - find ${GEAR[gate.gear].name} first`)
    : 'open ground';
  const route = game.pass.regions.map((r, i) => {
    const mark = i === game.regionIndex ? '[@]' : r.visited ? '[x]' : '[ ]';
    return `${mark}${i + 1}`;
  }).join('-');
  return [
    `<div class="seed">SEED ${esc(game.pass.seed)} &nbsp; REGION ${region.index + 1}/9 - ${esc(region.name)}${game.returning ? ' &nbsp; <b class="warn">RETURNING - pass changed</b>' : ''}</div>`,
    `<div class="quest">QUEST: ${quest.verb} ${quest.target} ${quest.done ? '- DONE, get home' : ''}</div>`,
    `<div class="clue">${esc(quest.clue)}</div>`,
    `<div>HP ${Math.max(0, game.player.hp)}/${game.player.maxHp} &nbsp; TURN ${game.turn} &nbsp; KILLS ${game.kills} &nbsp; ${gateLine}</div>`,
    `<div class="gearline">GEAR: ${esc(gearList)}</div>`,
    `<div class="route">PASS: ${route}</div>`,
  ].join('\n');
}

export function renderChoice(game) {
  if (game.dead || game.won) return '';
  const region = game.pass.regions[game.regionIndex];
  const near = region.foes.find((f) => f.hp > 0
    && Math.abs(f.x - game.player.x) + Math.abs(f.y - game.player.y) <= 2);
  if (game.aim) {
    return 'AIM THE COLLAPSE: arrow key strikes that keystone - the 4 tiles beyond it fall. Esc cancels.';
  }
  if (near) {
    const marked = near.intent ? ' Its red tile is where its blow lands next turn.' : '';
    return `ENCOUNTER - ${near.name} ${near.hp}/${near.maxHp} HP.${marked} ` +
      'CHOICE: bump to strike (2 dmg) / step off the red tile to dodge / X + direction beside a pillar I to drop the ceiling on it (rubble blocks your road home).';
  }
  return 'Move: arrows / WASD / HJKL. X + direction: shatter a keystone I. B: ring the Pass Bell. > next region, < back. Death ends the run.';
}

export function renderEnd(game) {
  const quest = game.pass.quest;
  const title = game.won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU';
  const outcome = game.won
    ? `Outcome: ${quest.verb.toLowerCase()} ${quest.target} - done, and home alive.`
    : `Outcome: killed by ${game.dead} in region ${game.regionIndex + 1}, ${game.pass.regions[game.regionIndex].name}. Quest ${quest.done ? 'done but never brought home' : 'unfinished'}.`;
  return `<div class="endtitle">${title}</div>` +
    `<div>Seed ${esc(game.pass.seed)} - turns ${game.turn} - kills ${game.kills} - regions reached ${Math.max(...game.pass.regions.map((r) => r.visited ? r.index + 1 : 0))}/9</div>` +
    `<div>${esc(outcome)}</div>` +
    '<div>Press R for the same seed, N for a new seed. Death ends the run.</div>';
}
