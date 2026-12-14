# Teacher: "Build it with me" (build-along) — plan and status

Jamie, 14 Dec 2026: "how come the teacher can't show how it builds a track one thing at a time? i'd like it to be able to do that
aswell and then player can choose to move things around if they want or change things and teacher should be able to adapt the
rest of the song to that and work WITH player". Jamie approved the plan below before it was built.

## The plan (approved)

**How you pick it.** The "I write it, with a teacher" start card has a second choice, "How do we work?":
*I write, you explain* (today's strict Teacher, still the default) or *Build it with me* (new). You can switch any time:
the card at the top of the Teacher panel, or File › Build it with me, or write it myself.

**The steps**, taken from your style's Style Brief card:
1. Tempo and mode (the card's tempo range and most common mode)
2. Song shape (one of the card's forms: Intro, Verse, Chorus…)
3. Chords: a named progression per kind of block (the verse and chorus get different ones). If you already wrote a melody in a
   block, the teacher picks chords that hold its notes instead.
4. Bass: follows the chords, in the style's way ("long root notes" and so on)
5. Drums: the style's groove
6. Melody over the chords
7. An extra part (pad or arpeggio, from the card's "filler")
8. Transitions between blocks
9. Mix: left/right places and a room

**After each step** the Teacher panel explains what it did and why, and offers: Hear it · Try another · Change it (opens the right
editor) · I'll write it (takes the teacher's version out and leaves that layer to you). Then: "Next: <step>".

**Who wrote what.** Each layer in each block is marked "teacher" or "you" (Who wrote what, in the panel). As soon as you edit
something the teacher wrote, it is yours, and the teacher never writes over yours.

**Adapting.** Every step reads the song as it is now: your chords, melody, blocks, beat. If you change something a teacher part was
built on (for example the chords under its bass), the panel says so and offers "Fit mine to your changes" or "Leave them".

**Undo.** Each teacher step is one labelled undo step ("Teacher builds the bass"), and the song's record names it.

**Against the old rules (noted; Jamie's request wins).** Plan 4.8 said the teacher never writes music in a Teacher song. The
strict way keeps that and stays the default. The frozen action registry (G1) gains three accept actions (`build.step`,
`build.clear`, `build.mode`), and the saved teacher settings gain `build`: registry revision 4. Every note that sounds is still
something the player accepted by pressing a step (I6).

## Where I got to (14 Dec, on the Windows PC)

Built, not yet committed before this file: everything below is in this commit.

- `web/semitone-studio.html`: module `/* TEACH:BEGIN B1 */ … /* TEACH:END B1 */` (after K2), plus small hooks in C1/C2:
  registry entries, `teachShape` keeps `build`, `bassGen`/`xGenSection` wraps let a build step through (`TEACH.bld`),
  `teachStart` takes `build:true`, the start card choice (`teachHowHTML`), section moves remap the bass keys, the panel shows the
  `build` slot first (and hides the strict flow's steps and What next? in build mode), and `teachModeTo` is shared by
  `brief.use-mode` and the tempo-and-mode step. CSS classes are `tbk-*` (`.tb` is already the app's toolbar button).
  CLAUDE.md has a one-paragraph summary.
- Each block the teacher lays out is as long as its section (an 8-bar intro is 8 bars, not 4 played twice), and teacher melody
  notes carry a stored loudness, so what plays is exactly what is saved.
- Tests: new `tests/web/teach-build.test.js` (start card, one undo step and record line per step, order, who wrote what, player
  edits stay theirs, refit, Leave them, moving a section, save and reopen, undo, melody-first song, I'll write it, switching,
  strict mode unchanged): **all pass**. `tests/web/_teach-harness.js`: G1 revision 4, `build` in TEACH_KEYS, payloads, and the
  sound-tracing check now counts a repeated block's notes as stored.
- Before the change all 26 `teach-*` and `style-brief*` tests passed. A full rerun with the change had started; only
  `teach-audible` had finished (passed) when work moved to the Mac.

## What's next (on the MacBook)

1. `git pull`, then rerun every `teach-*` and `style-brief*` test (`node tests/web/<name>.test.js`). Watch `teach-ownership`,
   `teach-determinism`, `teach-blank` and `teach-start`, which the registry and settings changes touch. Fix anything that fails.
2. Look at it in the real app: `tools/page-local.sh` (no build needed), reopen Semitone Studio, start a song with the teacher and
   pick Build it with me. Don't press Save over Jamie's songs while testing.
3. Ideas not built: refit for the player's own parts on request ("Rewrite my bass too"); a per-block "build just this block";
   a short spoken-style walkthrough that plays each layer alone, then together.
