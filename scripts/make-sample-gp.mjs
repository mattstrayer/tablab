// Regenerates the Guitar Pro sample files the tests open, from alphaTex written for Kitlight,
// so no fixture is a copyrighted song:
//   demo-groove.gp       the app's demo groove (one drum track)
//   guitar-and-drums.gp  a guitar track first and the drum track second
//   ride-groove.gp       a ride groove that plays the ride's bow, bell and edge, with a repeat and a simile bar
//   ride-cymbal-2-groove.gp  the same kind of groove on Ride Cymbal 2 only: its middle, bell, edge and choke
//   two-drum-tracks.gp   two drum tracks that play the snare and kick at different times, and once together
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

// alphaTab's default kit plays Ride (edge) on key 51, the key of Ride (middle), the bow.
const RIDE_GROOVE_TEX = `
\\title "Kitlight ride sample"
\\tempo 100
\\track ("Drums" "dr")
\\instrument percussion
\\staff {score}
\\clef neutral
\\articulation defaults
\\ts (4 4)
\\ro :8 (kickhit rideedge) ridemiddle (snarehit ridemiddle) ridemiddle (kickhit ridemiddle) ridebell (snarehit ridemiddle) ridemiddle |
\\rc 2 (kickhit rideedge) ridemiddle (snarehit ridemiddle) ridemiddle (kickhit ridemiddle) (kickhit ridebell) (snarehit ridemiddle) rideedge |
\\simile simple r |
`;

// alphaTab's default kit plays all four Ride Cymbal 2 articulations on key 59.
const RIDE_CYMBAL_2_GROOVE_TEX = `
\\title "Kitlight Ride Cymbal 2 sample"
\\tempo 100
\\track ("Drums" "dr")
\\instrument percussion
\\staff {score}
\\clef neutral
\\articulation defaults
\\ts (4 4)
:8 (kickhit ridemiddle2) ridemiddle2 (snarehit ridemiddle2) ridemiddle2 (kickhit ridemiddle2) ridebell2 (snarehit ridemiddle2) rideedge2 |
(kickhit ridebell2) ridemiddle2 (snarehit ridemiddle2) ridemiddle2 (kickhit ridemiddle2) ridemiddle2 :4 (snarehit ridechoke2) |
`;

// The first track grooves in bar 1 and stops on a crash in bar 2, where the second plays a fill.
// The second plays the snare on beat 4 of bar 1 and the kick on beat 1 of bar 2 with the first.
const TWO_DRUM_TRACKS_TEX = `
\\title "Kitlight two drum tracks sample"
\\tempo 100
\\track ("Drums" "dr")
\\instrument percussion
\\staff {score}
\\clef neutral
\\articulation defaults
\\ts (4 4)
:8 (kickhit hihatclosed) hihatclosed (snarehit hihatclosed) hihatclosed (kickhit hihatclosed) hihatclosed (snarehit hihatclosed) hihatclosed |
:4 (kickhit crashmediumhit) r r r |
\\track ("Drums 2" "dr2")
\\instrument percussion
\\staff {score}
\\clef neutral
\\articulation defaults
:4 r r r :8 snarehit snarehit |
:4 kickhit :8 r snarehit :16 snarehit snarehit hightomhit hightomhit midtomhit midtomhit lowfloortomhit lowfloortomhit |
`;

function write(name, tex) {
  const bytes = new exporter.Gp7Exporter().export(importer.ScoreLoader.loadAlphaTex(tex));
  writeFileSync(new URL(`../tests/fixtures/${name}`, import.meta.url), bytes);
  console.log(`wrote ${bytes.length} bytes to tests/fixtures/${name}`);
}

write('demo-groove.gp', DEMO_GROOVE_TEX);
write('guitar-and-drums.gp', GUITAR_AND_DRUMS_TEX);
write('ride-groove.gp', RIDE_GROOVE_TEX);
write('ride-cymbal-2-groove.gp', RIDE_CYMBAL_2_GROOVE_TEX);
write('two-drum-tracks.gp', TWO_DRUM_TRACKS_TEX);
