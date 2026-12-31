// Regenerates the Guitar Pro sample files the tests open, from alphaTex written for Kitlight,
// so no fixture is a copyrighted song:
//   demo-groove.gp       the app's demo groove (one drum track)
//   guitar-and-drums.gp  a guitar track first and the drum track second
import { writeFileSync } from 'node:fs';
import { importer, exporter } from '@coderline/alphatab';
import { DEMO_GROOVE_TEX } from '../src/demo/demoGroove.ts';

const GUITAR_AND_DRUMS_TEX = `
\\title "Kitlight guitar and drums sample"
\\tempo 100
\\track ("Guitar" "gt")
\\staff {score tabs}
\\tuning (e4 b3 g3 d3 a2 e2)
:4 0.6 3.6 5.6 3.6 | 0.6 3.6 5.6 3.6 |
\\track ("Drums" "dr")
\\instrument percussion
\\staff {score}
\\clef neutral
\\articulation defaults
\\ts (4 4)
:4 (kickhit hihatclosed) (snarehit hihatclosed) (kickhit hihatclosed) (snarehit hihatclosed) |
(kickhit hihatclosed) (snarehit hihatclosed) (kickhit hihatclosed) (snarehit hihatclosed) |
`;

function write(name, tex) {
  const bytes = new exporter.Gp7Exporter().export(importer.ScoreLoader.loadAlphaTex(tex));
  writeFileSync(new URL(`../tests/fixtures/${name}`, import.meta.url), bytes);
  console.log(`wrote ${bytes.length} bytes to tests/fixtures/${name}`);
}

write('demo-groove.gp', DEMO_GROOVE_TEX);
write('guitar-and-drums.gp', GUITAR_AND_DRUMS_TEX);
