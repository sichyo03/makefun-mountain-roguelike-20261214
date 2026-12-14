// Hand-in program: copy the game and its screenshots to /output and
// write the dossier the gate rebuilds byte for byte.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { buildDossier } from './vendor/makefun-game.ts';

const out = '/output';
mkdirSync(out, { recursive: true });
cpSync('game', out + '/game', { recursive: true });
cpSync('screenshots', out + '/screenshots', { recursive: true });
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
});
writeFileSync(out + '/dossier.json', dossier);
console.log('dossier written:', dossier.length, 'bytes');
