/**
 * A four-bar rock groove written for Kitlight in alphaTex, ending on a tom fill.
 * It is original to this app, so the app bundles no copyrighted song.
 */
export const DEMO_GROOVE_NAME = 'Kitlight demo groove';

export const DEMO_GROOVE_TEX = `
\\title "${DEMO_GROOVE_NAME}"
\\subtitle "Written for Kitlight"
\\tempo 92
\\track ("Drums" "dr")
\\instrument percussion
\\staff {score}
\\clef neutral
\\articulation defaults
\\ts (4 4)
:8
(kickhit crashmediumhit) hihatclosed (snarehit hihatclosed) hihatclosed (kickhit hihatclosed) (kickhit hihatclosed) (snarehit hihatclosed) hihatclosed |
(kickhit hihatclosed) hihatclosed (snarehit hihatclosed) hihatclosed (kickhit hihatclosed) (kickhit hihatclosed) (snarehit hihatclosed) hihatopen |
(kickhit hihatclosed) (kickhit hihatclosed) (snarehit hihatclosed) hihatclosed (kickhit hihatclosed) hihatclosed (snarehit hihatclosed) hihatclosed |
(kickhit hihatclosed) hihatclosed (snarehit hihatclosed) hihatclosed
:16 snarehit snarehit hightomhit hightomhit midtomhit midtomhit lowfloortomhit lowfloortomhit |
`;
