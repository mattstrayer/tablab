// Regenerates the Guitar Pro sample files the tests open, from alphaTex written for Kitlight,
// so no fixture is a copyrighted song:
//   demo-groove.gp       the app's demo groove (one drum track)
//   guitar-and-drums.gp  a guitar track first and the drum track second
//   ride-groove.gp       a ride groove that plays the ride's bow, bell and edge, with a repeat and a simile bar
//   ride-cymbal-2-groove.gp  the same kind of groove on Ride Cymbal 2 only: its middle, bell, edge and choke
//   two-drum-tracks.gp   two drum tracks that play the snare and kick at different times, and once together
//   big-kit.gp           a large kit: two kicks, six toms, two crashes, splash, china, both rides, cowbell and
//                        tambourine, with every stroke the kit tells apart and a bar of hand percussion
//   repeat-groove.gp     bars 2 and 3 inside repeat signs, then bars 4 and 5 repeated with bar 5 as
//                        the first ending and bar 6 as the second, so it plays bars 1 2 3 2 3 4 5 4 6
//   own-names-kit.gp     a kit whose snare, hi-hat, ride and crash go by other names than alphaTab's default
//                        kit gives them, playing each stroke the kit tells apart on those four
//   rudiments.gp         a snare played plain, with a flam, with a drag and as a roll, then a roll on a crash
//   shared-keys.gp       two strokes at once that alphaTab plays on one key: both maracas, the ride's bell with
//                        the bell tree, a crash with the reverse cymbal
//   accents.gp           accents on strokes other than a plain hit, and grace notes before strokes other than a
//                        plain drum hit
//   sections-and-tempo.gp  six bars at 92 BPM that name three sections, Intro, Verse and Chorus, and change the tempo
//                        to 120 BPM at the Verse and to 80 BPM at the Chorus
//   ride-groove-gp6.gpx  a Guitar Pro 6 file: a groove on its one ride that plays the middle, the edge and the bell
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

const SECTIONS_AND_TEMPO_TEX = `
\\title "Kitlight sections and tempo sample"
\\tempo 92
\\track ("Drums" "dr")
\\instrument percussion
\\staff {score}
\\clef neutral
\\articulation defaults
\\ts (4 4)
\\section "Intro" :4 (kickhit hihatclosed) hihatclosed (snarehit hihatclosed) hihatclosed |
(kickhit hihatclosed) hihatclosed (snarehit hihatclosed) hihatclosed |
\\section "Verse" \\tempo 120 (kickhit hihatclosed) hihatclosed (snarehit hihatclosed) hihatclosed |
(kickhit hihatclosed) hihatclosed (snarehit hihatclosed) hihatclosed |
\\section "Chorus" \\tempo 80 (kickhit hihatclosed) hihatclosed (snarehit hihatclosed) hihatclosed |
(kickhit hihatclosed) hihatclosed (snarehit hihatclosed) hihatclosed |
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

const REPEAT_GROOVE_TEX = `
\\title "Kitlight repeat groove"
\\subtitle "Written for Kitlight"
\\tempo 120
\\track ("Drums" "dr")
\\instrument percussion
\\staff {score}
\\clef neutral
\\articulation defaults
\\ts (4 4)
:4 (kickhit crashmediumhit) snarehit kickhit snarehit |
\\ro (kickhit hihatclosed) (snarehit hihatclosed) (kickhit hihatclosed) (snarehit hihatclosed) |
\\rc 2 (kickhit hihatclosed) (snarehit hihatclosed) (kickhit hihatclosed) (snarehit hihatopen) |
\\ro (kickhit ridemiddle) (snarehit ridemiddle) (kickhit ridemiddle) (snarehit ridemiddle) |
\\ae (1) \\rc 2 (kickhit ridemiddle) (snarehit ridemiddle) (kickhit ridemiddle) (snarehit ridebell) |
\\ae (2) :8 snarehit snarehit hightomhit hightomhit midtomhit midtomhit lowfloortomhit (kickhit crashmediumhit) |
`;

// Bar by bar: hi-hat strokes over two kicks; the ride's strokes; Ride Cymbal 2's strokes with cowbell and
// tambourine; a roll down all six toms into splash and china; each crash and its choke; splash and
// china and their chokes; sounds the kit has no piece for; both kicks and both crashes together.
const BIG_KIT_TEX = `
\\title "Kitlight big kit sample"
\\subtitle "Written for Kitlight"
\\tempo 100
\\track ("Drums" "dr")
\\instrument percussion
\\staff {score}
\\clef neutral
\\articulation defaults
\\ts (4 4)
:8 (kickhit crashhighhit) (kickhit2 hihatclosed) (snarehit hihatclosed) (kickhit hihathalf) (kickhit2 hihatclosed) (kickhit hihatclosed) (snarerimshot hihatopen) pedalhihathit |
(kickhit ridemiddle) ridemiddle (snaresidestick ridebell) rideedge (kickhit ridemiddle) (kickhit2 ridemiddle) (snarehit ridebell) ridechoke |
(kickhit ridemiddle2) cowbellmediumhit (snarehit ridebell2) tambourinehit (kickhit rideedge2) cowbellmediumhit (electricsnarehit ridemiddle2) ridechoke2 |
:16 highfloortomhit highfloortomhit hightomhit hightomhit midtomhit midtomhit lowtomhit lowtomhit verylowtomhit verylowtomhit lowfloortomhit lowfloortomhit :8 (kickhit splashhit) (kickhit2 chinahit) |
:4 (kickhit crashmediumhit) crashmediumchoke (kickhit2 crashhighhit) crashhighchoke |
(kickhit splashhit) splashchoke (kickhit2 chinahit) chinachoke |
:8 cabasahit handclaphit trianglehit claveshit congahighhit congalowhit vibraslaphit woodblockhighhit |
:4 (kickhit kickhit2 crashhighhit crashmediumhit) r r r |
`;

// Eighth notes in bar 1: closed, half-open and open hi-hat over a rim shot and a cross-stick, then the
// ride's middle, bell, edge and choke. Bar 2: a crash and its choke, then a plain snare.
const OWN_NAMES_KIT_TEX = `
\\title "Kitlight own names kit sample"
\\subtitle "Written for Kitlight"
\\tempo 100
\\track ("Drums" "dr")
\\instrument percussion
\\staff {score}
\\clef neutral
\\articulation defaults
\\ts (4 4)
:8 (kickhit hihatclosed) hihathalf (snarerimshot hihatopen) snaresidestick (kickhit ridemiddle) ridebell rideedge ridechoke |
:4 crashhighhit crashhighchoke snarehit r |
`;

// What the file calls the elements of its kit, in place of the names of alphaTab's default kit.
const OWN_NAMES = new Map([
  ['Snare', 'Snare 14'],
  ['Charley', 'Hi-Hat 14'],
  ['Ride', 'Ride 22'],
  ['Crash High', 'Crash 18'],
]);

// Quarter notes: a plain hit, a flam (one grace note), a drag (two) and a roll; then a roll on the
// crash for half the bar.
const RUDIMENTS_TEX = `
\\title "Kitlight rudiments sample"
\\subtitle "Written for Kitlight"
\\tempo 100
\\track ("Drums" "dr")
\\instrument percussion
\\staff {score}
\\clef neutral
\\articulation defaults
\\ts (4 4)
:4 snarehit snarehit{gr} snarehit snarehit{gr} snarehit{gr} snarehit snarehit{tp 3} |
:2 crashhighhit{tp 3} r |
`;

// alphaTab's default kit plays both maracas on key 70, the bell tree on the ride bell's 53 and the
// reverse cymbal on the first crash's 49.
const SHARED_KEYS_TEX = `
\\title "Kitlight shared keys sample"
\\subtitle "Written for Kitlight"
\\tempo 100
\\track ("Drums" "dr")
\\instrument percussion
\\staff {score}
\\clef neutral
\\articulation defaults
\\ts (4 4)
:4 (leftmaracahit rightmaracahit) leftmaracahit (ridebell belltreehit) (crashhighhit reversecymbalhit) |
`;

// Bar 1, in eighth notes: an accented half-open hi-hat, then an unaccented one, and an accented rim shot,
// cross-stick, hi-hat pedal, crash choke and ghost note, with a plain crash before the choke. Bar 2, in
// quarter notes: an accented flam, drag and roll on the snare and an accented roll on the crash. Bar 3:
// one grace note before a rim shot and before a crash, two before an open hi-hat and one before a ride
// bell. Bar 4: one grace note before a roll and before an accented rim shot, then an accented crash with
// the kick.
const ACCENTS_TEX = `
\\title "Kitlight accents sample"
\\subtitle "Written for Kitlight"
\\tempo 100
\\track ("Drums" "dr")
\\instrument percussion
\\staff {score}
\\clef neutral
\\articulation defaults
\\ts (4 4)
:8 (kickhit hihathalf{ac}) hihathalf snarerimshot{ac} snaresidestick{ac} pedalhihathit{ac} crashhighhit crashhighchoke{hac} snarehit{g ac} |
:4 snarehit{gr} snarehit{ac} snarehit{gr} snarehit{gr} snarehit{ac} snarehit{ac tp 3} crashhighhit{ac tp 3} |
snarehit{gr} snarerimshot crashhighhit{gr} crashhighhit hihatopen{gr} hihatopen{gr} hihatopen ridebell{gr} ridebell |
snarehit{gr} snarehit{tp 3} snarehit{gr} snarerimshot{ac} (kickhit crashhighhit{ac}) r |
`;

// Guitar Pro 6 names a drum note by an element of its kit and the variation played on it.
const KICK = [0, 0];
const SNARE = [1, 0];
const RIDE_MIDDLE = [15, 0];
const RIDE_EDGE = [15, 1];
const RIDE_BELL = [15, 2];

// Eighth notes: the bell on the beats of bar 1 and off the beats of bar 2, with one stroke on the edge.
const GP6_RIDE_GROOVE = [
  [[KICK, RIDE_BELL], [RIDE_MIDDLE], [SNARE, RIDE_BELL], [RIDE_MIDDLE], [KICK, RIDE_BELL], [KICK, RIDE_MIDDLE], [SNARE, RIDE_BELL], [RIDE_MIDDLE]],
  [[KICK, RIDE_MIDDLE], [RIDE_BELL], [SNARE, RIDE_MIDDLE], [RIDE_BELL], [KICK, RIDE_MIDDLE], [RIDE_BELL], [SNARE, RIDE_EDGE], [RIDE_BELL]],
];

/** The score of a Guitar Pro 6 file with one drum track, written the way Guitar Pro 6 writes its own. */
function gp6Score(title, bars) {
  const beats = bars.flat();
  const notes = beats.flat();
  const list = (items, each) => items.map(each).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>
<GPIF>
<GPRevision>11686</GPRevision>
<Score>
<Title><![CDATA[${title}]]></Title>
<SubTitle><![CDATA[Written for Kitlight]]></SubTitle>
</Score>
<MasterTrack>
<Tracks>0</Tracks>
<Automations>
<Automation><Type>Tempo</Type><Linear>false</Linear><Bar>0</Bar><Position>0</Position><Visible>true</Visible><Value>100 2</Value></Automation>
</Automations>
</MasterTrack>
<Tracks>
<Track id="0">
<Name><![CDATA[Drums]]></Name>
<ShortName><![CDATA[drm.]]></ShortName>
<Instrument ref="drmkt" />
<GeneralMidi table="Percussion"><Program>0</Program><Port>0</Port><PrimaryChannel>9</PrimaryChannel><SecondaryChannel>9</SecondaryChannel><ForeOneChannelPerString>false</ForeOneChannelPerString></GeneralMidi>
</Track>
</Tracks>
<MasterBars>
${list(bars, (_, bar) => `<MasterBar><Key><AccidentalCount>0</AccidentalCount><Mode>Major</Mode></Key><Time>4/4</Time><Bars>${bar}</Bars></MasterBar>`)}
</MasterBars>
<Bars>
${list(bars, (_, bar) => `<Bar id="${bar}"><Clef>Neutral</Clef><Voices>${bar} -1 -1 -1</Voices></Bar>`)}
</Bars>
<Voices>
${list(bars, (bar, index) => `<Voice id="${index}"><Beats>${bar.map((beat) => beats.indexOf(beat)).join(' ')}</Beats></Voice>`)}
</Voices>
<Beats>
${list(beats, (beat, index) => `<Beat id="${index}"><Dynamic>MF</Dynamic><Rhythm ref="0" /><Notes>${beat.map((note) => notes.indexOf(note)).join(' ')}</Notes></Beat>`)}
</Beats>
<Notes>
${list(notes, ([element, variation], index) => `<Note id="${index}"><Properties><Property name="Element"><Element>${element}</Element></Property><Property name="Variation"><Variation>${variation}</Variation></Property></Properties></Note>`)}
</Notes>
<Rhythms>
<Rhythm id="0"><NoteValue>Eighth</NoteValue></Rhythm>
</Rhythms>
</GPIF>
`;
}

// A Guitar Pro 6 file is a small file system of 4096-byte sectors: after an empty first sector, a
// sector that lists a file (the number 2, its name, its size and the sectors that hold it, ending
// in 0), then those sectors. Guitar Pro compresses the whole; readers take it uncompressed too.
function gpxContainer(fileName, content) {
  const sector = 4096;
  const dataSectors = Math.ceil(content.length / sector);
  const bytes = Buffer.alloc(4 + (2 + dataSectors) * sector);
  bytes.write('BCFS', 0, 'latin1');
  const entry = 4 + sector;
  bytes.writeInt32LE(2, entry);
  bytes.write(fileName, entry + 4, 'latin1');
  bytes.writeInt32LE(content.length, entry + 140);
  for (let index = 0; index < dataSectors; index++) bytes.writeInt32LE(2 + index, entry + 148 + 4 * index);
  content.copy(bytes, 4 + 2 * sector);
  return bytes;
}

function writeBytes(name, bytes) {
  writeFileSync(new URL(`../tests/fixtures/${name}`, import.meta.url), bytes);
  console.log(`wrote ${bytes.length} bytes to tests/fixtures/${name}`);
}

function write(name, tex, elementNames = new Map()) {
  const score = importer.ScoreLoader.loadAlphaTex(tex);
  for (const track of score.tracks) {
    for (const articulation of track.percussionArticulations) {
      articulation.elementType = elementNames.get(articulation.elementType) ?? articulation.elementType;
    }
  }
  writeBytes(name, new exporter.Gp7Exporter().export(score));
}

write('demo-groove.gp', DEMO_GROOVE_TEX);
write('guitar-and-drums.gp', GUITAR_AND_DRUMS_TEX);
write('ride-groove.gp', RIDE_GROOVE_TEX);
write('ride-cymbal-2-groove.gp', RIDE_CYMBAL_2_GROOVE_TEX);
write('two-drum-tracks.gp', TWO_DRUM_TRACKS_TEX);
write('big-kit.gp', BIG_KIT_TEX);
write('repeat-groove.gp', REPEAT_GROOVE_TEX);
write('own-names-kit.gp', OWN_NAMES_KIT_TEX, OWN_NAMES);
write('rudiments.gp', RUDIMENTS_TEX);
write('shared-keys.gp', SHARED_KEYS_TEX);
write('accents.gp', ACCENTS_TEX);
write('sections-and-tempo.gp', SECTIONS_AND_TEMPO_TEX);
writeBytes('ride-groove-gp6.gpx', gpxContainer('score.gpif', Buffer.from(gp6Score('Kitlight Guitar Pro 6 ride sample', GP6_RIDE_GROOVE), 'utf8')));
