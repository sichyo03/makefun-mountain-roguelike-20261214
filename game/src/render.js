// Rendering: the map reads at a glance, the panel names seed, region,
// quest, clue and gear, and the choice bar states every fight's options.
import { W, H, GEAR, GATES } from './world.js';
import { foeAt, collapsePreview } from './combat.js';

const TILE_CLASS = {
  '#': 'rock', '.': 'floor', 'I': 'keystone', '%': 'rubble', '=': 'ice',
  ':': 'chasm', '~': 'mist', '<': 'door', '>': 'door', '*': 'quest', 'O': 'quest',
  '^': 'pine', ',': 'scree', '+': 'shrine', 'o': 'snow',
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
      let cls = glyph === '*' ? 'snow' : (TILE_CLASS[glyph] || 'floor');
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
  const cell = (i) => i === game.regionIndex ? '[@]' : i === game.pass.quest.region ? '[*]' : game.pass.regions[i].visited ? '[x]' : '[ ]';
  const route = [0, 3, 6].map((r) => `${cell(r)}${r + 1}-${cell(r + 1)}${r + 2}-${cell(r + 2)}${r + 3}`).join(' / ');
  const synergy = game.gear.has('pick') && game.gear.has('salt')
    ? 'SYNERGY pick+salt: shatter cancels declared blows' : 'SYNERGY: pick+salt cancels declared blows';
  const stormRegion = (Math.floor(game.turn / 20) % 9) + 1;
  const stormIn = 20 - (game.turn % 20);
  return [
    `<div class="seed">SEED ${esc(game.pass.seed)} &nbsp; REGION ${region.index + 1}/9 - ${esc(region.name)}${game.returning ? ' &nbsp; <b class="warn">RETURNING - pass changed</b>' : ''}</div>`,
    `<div class="quest">QUEST: ${quest.verb} ${quest.target} ${quest.done ? '- DONE, get home' : ''}</div>`,
    `<div class="clue">${esc(quest.clue)}</div>`,
    `<div>HP ${Math.max(0, game.player.hp)}/${game.player.maxHp} &nbsp; TURN ${game.turn} &nbsp; KILLS ${game.kills} &nbsp; ${gateLine}</div>`,
    `<div class="gearline">PACK ${game.gear.size}/6: ${esc(gearList)}${game.gear.has('salt') ? ` &nbsp; salt ${game.saltCharges ?? 2}/2 (T throws)` : ''}</div>`,
    `<div class="route">PASS MAP: ${route} (* = quest)</div>`,
    `<div class="route">${synergy} &nbsp; STORM hits region ${stormRegion} in ${stormIn} turns</div>`,
  ].join('\n');
}

// Priced forecast: every ordinary encounter, five answers with exact costs.
export function renderChoice(game) {
  if (game.dead || game.won) return '';
  const region = game.pass.regions[game.regionIndex];
  const foes = region.foes.filter((f) => f.hp > 0);
  const near = foes.find((f) => Math.abs(f.x - game.player.x) + Math.abs(f.y - game.player.y) <= 2);
  const declared = foes.filter((f) => f.intent);
  const gold = game.aim
    ? collapsePreview(region, game.player.x, game.player.y, game.aim.dx, game.aim.dy) : [];
  const underGold = gold.filter((c) => foeAt(region, c.x, c.y)).length;
  if (!near && !declared.length) {
    return '<div class="forecast"><b>Move</b> arrows/WASD &nbsp; <b>X+dir</b> shatter keystone I &nbsp; <b>V+dir</b> shove &nbsp; <b>.</b> brace &nbsp; <b>T</b> throw salt &nbsp; <b>B</b> bell &nbsp; <b>&gt;</b> next region, <b>&lt;</b> back. Death ends the run.</div>';
  }
  const foe = near || declared[0];
  const take = declared.reduce((sum, f) => sum + f.dmg, 0);
  const strikeDmg = 2 + (game.momentum || 0);
  const rows = [
    `<div class="fhead">FORECAST - ${foe.name} ${foe.hp}/${foe.maxHp} HP declares <b>${foe.dmg} dmg</b> on the red tile</div>`,
    `<div><b>1 STRIKE</b> deal ${strikeDmg}${foe.hp <= strikeDmg ? ' - it dies' : `, it lives at ${foe.hp - strikeDmg} HP`}; you may take ${take}</div>`,
    `<div><b>2 STEP OFF</b> red tile: take 0, foe re-marks you next turn</div>`,
    `<div><b>3 SHOVE</b> (V+dir) push 2 tiles, spoil its blow; rock/ice/chasm adds 2/1/kill</div>`,
    `<div><b>4 BRACE</b> (.) take ${Math.ceil(take / 2)} instead of ${take}, next strike +2</div>`,
    underGold
      ? `<div class="goldrow"><b>5 SHATTER</b> (X+dir) gold tiles fall: <b>${underGold} foe${underGold > 1 ? 's' : ''} crushed dead</b>, rubble % blocks your road home</div>`
      : `<div><b>5 SHATTER</b> (X+dir beside I) 4 gold tiles fall, crushes all under them, rubble % blocks your road home</div>`,
  ];
  return `<div class="forecast">${rows.join('\n')}</div>`;
}

// THEN/NOW: this region as first seen beside the changed return pass.
export function renderThenNow(game) {
  const region = game.pass.regions[game.regionIndex];
  if (!game.returning || !region.firstSeen) return '';
  const mini = (grid) => grid.filter((_, y) => y % 2 === 0)
    .map((row) => row.join('')).join('\n');
  return `<div class="thenow"><div><b>THEN</b> region ${region.index + 1} first seen<pre>${esc(mini(region.firstSeen))}</pre></div>` +
    `<div><b>NOW</b> avalanche + meltwater + your rubble<pre>${esc(mini(region.grid))}</pre></div></div>`;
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
