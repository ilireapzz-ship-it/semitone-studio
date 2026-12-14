# Handoff: Windows PC → MacBook (14 Dec)

Jamie is moving this work to the MacBook. Work on **`teacher-stage-k`** (the Teacher branch); it holds everything below.

## On the Mac, first
1. `git fetch && git checkout teacher-stage-k && git pull`
2. `tools/build-mac.sh` builds and installs the app and plug-in (interface-only changes need just `tools/page-local.sh`).
3. Restart FL Studio to load a new plug-in build.

## Done on 14 Dec (all on `teacher-stage-k`, pushed)
- Three simulated users (Rosa beginner pop, Tomás film composer, Dee trap producer) made songs and reported:
  `docs/reviews/user-tests-14-dec.md` (combined) and the three `*-findings.md` beside it; their songs are in `docs/reviews/songs/`.
  **They used `timeline-tools-and-layout`, which has no Teacher**, so their "Teacher" findings are about the older coaching tools.
- Their fixes, merged: Fit the melody to the words (Words), Rewrite the melody only changes the melody, plain "Why it works",
  lyric box keeps the cursor, key change for one section (right-click a section), orchestra/score follow the key, Choir sound,
  drag-paint drum steps, compressor power button, producer words in search, "Start" on the first page makes the song yours (not "Demo song").
- ＋ Part › Empty › **Piano · two hands, empty**: Piano right hand + Piano left hand with no notes, allowed in a Teacher song (`pianoAdd(...,{blank:true})`, test `teach-piano-hands.test.js`).
- Rosa's CSS was moved out of the generated `#stThemes` block (embed_data.py would have dropped it).
- `timeline-tools-and-layout` has the same user-test work (without the Teacher and the empty piano); it is pushed too.

## Known test failures (already failing before 14 Dec)
`undo.test.js` (⌘Z in a text box), `compressor.test.js` (Comp bar drag), `song-doctor.test.js` (layering strings).

## In progress: Teacher "build it with me"
Jamie's request: the Teacher builds the song one layer at a time, showing each step; the player can keep, change or move things;
the Teacher adapts the rest of the song to the player's changes and works with them. Keep today's strict Teacher (writes nothing) as a choice.
**Built** on the PC (commit 4cc8282): plan and "where I got to / what's next" in `docs/teacher-build-along-plan.md`; `teach-build.test.js` passes.
**First on the Mac:** rerun every `teach-*` and `style-brief*` test (the PC run was stopped part-way), then build, install and show Jamie how to try it. It was never put in the PC app.

## Next ideas from the user tests
Run the three test users again on `teacher-stage-k` so they use the real Teacher (Style Brief, chord palette, teacher pop-ups).
Top asks: plainer words in the Teacher and the mixer; Coach/Review shouldn't treat every song as pop; style search by meaning ("trap", "hopeful");
opening a song leaves you on the first screen; each transition change stores a whole song copy in the file.
