# Three people try Semitone Studio (14 Dec 2026)

Three simulated users each started a new song from scratch in Semitone Studio. Each one used the Teacher while writing, then produced, mixed and saved the song. Each one also fixed or built something they found missing, on their own branch. This report puts what they found together.

Who they were:

| | Who | Song | Branch / commit |
|---|---|---|---|
| **R** | **Rosa**, a beginner pop songwriter who knows no theory and has never used a DAW | "Paper lanterns", bittersweet indie-pop, G major, 98 BPM, 6 parts | `worktree-agent-a8b29b472192cbc1b` / c0573a8 |
| **T** | **Tomás**, a film and trailer composer who reads scores and knows harmony | "Rise of the Pale Tide", cinematic, D minor with a final climax in F minor, 92 BPM, 8 parts | `worktree-agent-aaf14717806f22b68` / d880a0c |
| **D** | **Dee**, a beat-maker who lives in FL Studio and knows little theory | "Dark Hours", dark R&B with trap drums, C♯ minor, 140 BPM, 6 parts | `worktree-agent-ae8f85b0933c2b2ff` / 1947a50 |

How they tested: each one drove the web page with Playwright, pretending to be the desktop app, and clicked the real buttons, menus and drags. You watched Rosa's run, in Edge. None of them could hear anything, so anything about sound comes from what the page reports. Nothing was tried in the real app or in FL Studio.

Each person's full notes are in `docs/reviews/beginner-pop-findings.md`, `cinematic-composer-findings.md` and `beat-producer-findings.md`, on their own branch.

## The songs (all in Documents/Semitone Studio/Songs)

- `User test - Rosa (14 Dec).semitone`: Rosa's song before her changes.
- `User test - Rosa (14 Dec) words fitted.semitone`: Rosa's finished song, where the melody now sings her words.
- `User test - Tomás (14 Dec).semitone`
- `User test - Dee (14 Dec).semitone`

Each one was reopened afterwards and came back exactly as saved. None of your own songs were touched. A copy of each is also on its branch in `docs/reviews/songs/`.

Every song has at least 5 parts, transitions into the big sections, automation lanes, and a mix. The mixes use EQ, compressors, reverb or echo, buses, Polish and the limiter. Dee's song also has sidechain and a loudness target.

## What all three liked

- **Chord ideas** was the best teacher for all three (**R T D**). Chords are grouped by feeling (home, away, tension, colour, surprise), with one plain line each, and progressions are named by mood. Dragging a progression onto a section just worked. Tomás checked the minor-key chords and found them correct.
- **Transitions** (**R T D**): a tick list of risers, impacts, drops and silence, each with one plain sentence. All three called it the best-explained part of production.
- **Add a lane, with shapes** (**R T D**): type "brighter", pick Build or Sweep, then "this section" or "to the next chorus". It's one click where FL takes many.
- **Moving sections** (**R T D**): right-click › Delete / Insert / Rename, and dragging a block, with clear undo labels. Each of them had their own song shape in about a minute.
- **The new-song sentence** is quick (**T D**). Saving and reopening was exact for all three.
- Rosa liked the Lyrics pane, Mix check's "Fix all", and the EQ's "I hear… muddy / harsh" (**R**). Tomás found Learn the maths › "What key is it in?" clear and correct (**T**). Dee liked the master card's loudness verdict and the Key trainer's producer drills (**D**).

## What they built (one branch each, not merged)

**Rosa (R)**
- **Fit the melody to the words** (Words pane and Song menu). Each lyric line becomes one phrase, one note per syllable, with strong syllables on the beat. The tune keeps its shape and it's one undo step. On her song, Chorus 1 went from 7 lyric warnings to none.
- **Rewrite the melody** now changes only the melody. Before, it rebuilt the whole song.
- **"Why it works"** on the Session card now explains each chord in plain words. Song doctor no longer calls ordinary chords "outside the key".
- **The Lyrics box keeps your cursor after Enter.** Before, the next line went to the app's shortcuts, and Space started playback.

**Tomás (T)**
- **Key change for one section.** Right-click a section › Key change…; it lists 9 choices, each with the reason you'd use it. Everything in that section moves together, in one undo step, and the block shows "→ Fm".
- **The orchestra and the printed score follow key changes.** Arrange for orchestra and the MusicXML score now change key signature per section.
- **Smaller fixes:**
  - The new song isn't called "Demo song".
  - The new-song page shows the length and purpose you pick straight away.
  - Picking Choir no longer leaves the text "i:strings (stand-in)" as the sound.
  - "Dm" no longer shows as "DM".

**Dee (D)**
- **Paint drum steps by dragging, as in FL.** Left-drag paints steps on, right-drag erases. Each drag is one undo step.
- **The compressor's power button works.** Before, it stayed bypassed on a new compressor.
- **Producer words in the search box (Ctrl+K), Learn and Add a lane:**
  - Ctrl+K finds sidechain, limiter, riser, filter sweep, hi-hat roll and 808.
  - Learn has a Key trainer item.
  - Add a lane understands filter, cutoff, distortion and duck.
- **The top bar shows the song's real name** after starting, saving and opening.

**Tests:**
- Each branch has a new test that passes, and I ran all three again myself. Each agent also re-ran 15 to 19 existing tests in the areas it changed, and those pass.
- Three older tests fail the same way on the unchanged code, so they were already failing:
  - `undo.test.js` ("⌘Z in a text box undoes typing only"; all three saw this)
  - `compressor.test.js` (it still drags an old Comp bar the mixer redesign removed)
  - `song-doctor.test.js` (the check about layering strings)
- `new-song-reset.test.js` failed once for Tomás, then passed; it may be flaky.

**Watch when merging:**
- Tomás and Dee both fixed the "Demo song" name, in slightly different ways. Take one.
- Tomás fixed the start-page sentence that Rosa reported.
- All three branches change `web/semitone-studio.html`, so expect a few small conflicts.
- Each branch lists the notes it would have added to CLAUDE.md. They are still to be added.

## Bugs still open

1. **Opening a song from the first screen leaves you on the first screen** (**R**). Pressing "Start the song" there would replace the song you just opened.
2. **Every transition tick makes a whole saved version of the song** (**D**). Ten ticks made ten versions, the file grew from about 300 KB to 964 KB, and real versions were pushed out.
3. **Compressor "Listen & set" listens to a section where the part is silent** (**R D**). It shows nothing, then a late "I didn't hear this part play".
4. **Changing one join's transitions reshuffles the automatic picks at other joins** (**D**).
5. **A note spelled A♭ in C♯ minor** (should be G♯) in Song doctor (**D**). Also, Review mentions the internal name "bassgtr" (**D**).
6. **Menus and pop-ups run off the window at 1440×900** (**T**). The mixer strip's ⋯ menu goes off the top, and the Transitions pop-up's Done button goes off the bottom.
7. **The header keeps the old name after Save until the next redraw** (**R**). Dee's branch fixes this.
8. **In the key quiz, a "Not quite" line appears under the wrong row** (**T**).

## Ranked improvements

Each one is tagged with who hit it. The ones all three hit come first.

1. **The Teacher should speak like Chord ideas everywhere** (**R T D**). Song › Theory and Learn › Learn the maths open with formulas, Markov chains and Roman numerals. Song settings is full of mode names. Rosa called this a blocker for learning why her chords fit. Lead with home / away / tension / colour / surprise, and put the theory names behind "Show theory names".
2. **Coach and Review should judge the song you're actually making** (**T D**, partly **R**). They kept asking for a pre-chorus Dee had deleted, and for "room for the vocal" in songs with no vocal. They gave Tomás's instrumental cue pop rules ("the chorus comes twice", "no lyrics yet"). They praised "every chord stays in the key" when borrowed chords were the point. They named the app's own Smart-mix lanes as the top problem. Each style should bring its own rules, and nothing should come back after you dismissed it.
3. **Style search should match feelings and genres, not just letters in names** (**R D**). "indie pop", "bittersweet", "hopeful" and "trap" all found nothing, though matching styles exist. Also, "Dark" didn't lean the song minor, and only one of four picked tags showed in the sentence.
4. **Mixer: plainer words and fewer alarms** (**R T D**).
   - Rosa didn't understand inserts, buses, returns or width.
   - Every strip says "a little quiet: +20 dB" while stopped.
   - Strip names are cut to "C..", "B.." at 1440×900.
   - Buses can't be renamed, and the 8-bus limit is mostly used up by buses made automatically.
5. **Sounds each genre needs** (**T D**).
   - Trap: an 808 bass (a sine that drops in pitch, with glide and drive) and a Trap / Hip-hop style. The engine needs a small change for the pitch drop.
   - Film: brass, choir and a timpani or taiko kit in the song view (today only the Orchestral side has them), and a hall reverb (plate is the only one).
6. **Lyrics-first writing, end to end** (**R D**). Rosa's Fit the melody to the words is the start. Still to do:
   - "Same words as Chorus 1" for later choruses.
   - Counting near rhymes (home/alone, cold/go).
   - Fitting the words again after a chord change.
   - Offering Fit wherever the Words pane says syllables have no note (Dee missed it).
7. **"Make the hook stick" moves** (**D**). Hook strength explains its score but gives nothing to try. Two or three one-click moves would help, such as repeating the title line, a rhythm motif, or a higher last note.
8. **A song should be a cue when the style is Cinematic** (**T**). Use a cue shape (intro, build, lift, climax, breath, final climax, tail) instead of verse and chorus. Don't send a brass melody to the Vocals bus with its de-esser.
9. **FL habits** (**D**): F5 / F6 / F7 / F9 to switch timeline, step grid, piano roll and mixer. A chord in Chord ideas should stay armed until Esc. Rename every chorus at once. Add a harder Polish setting for loud masters.
10. **Swells and articulation per note** (**T**). Add an expression lane, staccato, legato and accents, and hairpins. All of them should reach the MIDI export and the score.
11. **No action should change more than its name says** (**R**). Rewrite the melody rebuilding the whole song is fixed. The other "new idea / rewrite" actions should get the same check.
12. **Smaller things:**
    - Learn › Classroom has no "Back to song" (**R**).
    - Add a lane sits below the visible part of the panel, and the panel jumps back to the piano roll after you pick a section (**T**).
    - You can't rename tracks like "Melody" or "New part" (**T**).
    - The Key trainer starts with drills a producer doesn't need (**D**).

## What wasn't checked

- Nothing was listened to. Whether the fitted melodies, the key change and the mixes sound right is for your ears.
- Nothing was run in the real desktop app, the plug-in or FL Studio. No C++ was changed, and there is no compiler on this PC anyway.
- Right-drag erase in the step grid wasn't tried on a Mac.
