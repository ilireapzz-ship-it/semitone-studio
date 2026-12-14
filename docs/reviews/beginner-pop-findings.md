# User test: "Rosa", beginner pop songwriter (14 Dec)

Build tested: `timeline-tools-and-layout` at b8ab443 (10 Dec), web page with a fake app bridge (`st_init` with `plugin:false`), driven by Playwright in a visible Edge window at 1440x900.

## Who I was and the song I made

Rosa writes lyrics in a notebook and strums a few chords on guitar. She knows no theory, has never used a DAW, and words like "insert", "bus" or "automation" mean nothing to her. She came for the Teacher: why her chords fit, help with rhymes and syllables, and what to fix.

- **Title:** "Paper lanterns" (saved as *User test - Rosa (14 Dec)*)
- **Style (picked on the new-song page):** Four-chord pop + Nostalgic + Acoustic guitar + Phoebe Bridgers; feel "nostalgic", vibe "rainy window", about 3 minutes, just for me. G major, 98 BPM, 4/4.
- **Sections:** Intro, Verse 1, Pre-chorus 1, Chorus 1, Verse 2, Chorus 2, Bridge, Final chorus, Outro.
- **Chords** (from Ideas › Chord ideas): verse G C Cm G ("Bittersweet and nostalgic"), chorus Em C G D ("Sad and hopeful").
- **Parts (6 + transitions):** Melody, Counter melody, Chords (Steel guitar, plucked model), Pad (Add › Pad or strings bed), Bass, Drums, and the Transitions lane.
- **Words:** my own lyrics for Verse 1, Pre-chorus, Chorus, Verse 2, Bridge and the Final chorus. With the new button the melody now sings them one note per syllable (Verse 1 30/30, Pre-chorus 16/16, Chorus 55/55, Verse 2 27/27, Bridge 18/18, Final chorus 55/55).
- **Transitions:** Impact + Reverse cymbal into Chorus 1, Reverse cymbal into Chorus 2, Drop + Riser into the Final chorus, Downlifter into Verse 2, Filter sweep into the Bridge.
- **Automation:** a Brightness lane on the Pad that sweeps open through Pre-chorus 1.
- **Mix:** the Melody's own Plate reverb and Echo; Melody EQ (low cut at 80 Hz, two suggested bands kept, "make room in Chords"); Melody compressor on at 40 (Smooth); Mix check "Fix all 6"; master Polish (gentle) and Limiter -1 dBTP.
- **Saved files:**
  - `C:/Users/Jamie/Documents/Semitone Studio/Songs/User test - Rosa (14 Dec).semitone` (the song before my changes, with Semitone's generated melody)
  - `C:/Users/Jamie/Documents/Semitone Studio/Songs/User test - Rosa (14 Dec) words fitted.semitone` (the finished song: the melody now sings my words). It's a separate file so the first one was never overwritten.
  - Copies of both are in `docs/reviews/songs/`. Both reopened (`st_song_opened`) with the same sections, words, chords and melody.

## What worked well

- **Ideas › Chord ideas** is the best teacher in the app for Rosa. It groups chords as Feels like home / Moves away / Builds tension / Adds colour / Surprise, gives one plain line per chord ("Home's sad side: soft and wistful"), and offers ready-made progressions named by feeling ("Sad and hopeful"). Dragging a progression onto a section worked first time, and the "Only Final chorus" button is clear.
- **Section editing:** right-click a section, then Delete / Insert a section after / Rename. Each step has a plain toast with Undo. I had my song shape in under a minute.
- **The Lyrics pane:** "15 / 15 notes" per line, rhyme letters, click a word for rhymes, and plain warnings ("This line runs past a gap into the next phrase").
- **Transitions popup:** a tick list with one plain line each ("A swell that sucks into the downbeat") plus Hear it. This is the best-explained part of production.
- **Add a lane:** the search "brighter, bigger, faster, wider..." with "Brightness: Dark to bright" and a Sweep over "this section" gave a filter opening in the pre-chorus in one step, and the side card explains why.
- **EQ window:** the beginner parts (I hear... Muddy / Harsh / Thin, "No low cut [Add it]", "Chords can mask the melody [Fix in Chords]", Suggest bands + Keep all).
- **Mix check:** "Fix all 6", with a reason for each and one undo step.
- **Compressor summary sentence:** "rides each word first... leaves Final chorus big because it's your emotional peak".
- **Review the song:** names "the one thing to fix first".
- **Song doctor:** hook strength with reasons, plus the A&R check.
- **Undo saved me** when "Rewrite the melody" wiped the song (see Bugs). History labels are readable.
- **Save and reopen** brought back everything: sections, lyrics, chords, parts, transitions, lanes, compressor and EQ.

## Friction log

1. **Style search.** I tried "indie pop", "bittersweet" and "hopeful" and got "isn't in the library yet". "sad" found only "Cinematic sadcore". I expected Indie folk, Four-chord pop, Melancholy and Nostalgic, which all exist, and the start page's own feel list has "hopeful". Search only matches letters inside a tag name. *Annoying (first two minutes).*
2. **"What your tags do" panel.** I read it and got "rotate I, V, vi and IV", "soft plagal cadences", "comp strum", "Core", "Blends in 35%". I expected plain words ("the four chords most pop songs use, round and round"). *Annoying.*
3. **Start page length / "what it is for".** I picked them, but the sentence kept saying "about how long for what it is for". I expected the sentence to change. *Minor (bug below).*
4. **Four tags in the sentence.** With 4 tags picked it says only "A song like Phoebe Bridgers", and the other three vanish. *Minor.*
5. **Shape list.** It shows "Single idea", "Refrain song", "AABA" and "not in this era's songs" (I never picked an era). *Minor.*
6. **The new song is called "Demo song".** File › New song… then Start the song keeps the name "Demo song", so Save suggests "Demo song" and the A&R check complains the title "Demo song" isn't in the chorus. I expected "Untitled song". *Annoying.*
7. **Renaming the song.** Clicking the big title opens Song settings with a read-only "FILE Demo song · Not saved yet" and no rename box. *Minor.*
8. **Song settings is full of jargon:** Phrygian, Mixolydian, Locrian, relative E minor, Voice-led chords, Seventh chords, Push 3+3+2, Stabs, Leaps, Quirks, Metre. *Annoying.*
9. **"WHY IT WORKS" on the Session card** looks like a link but did nothing. It only said "C → G → D → Am → C. In G major (ionian)." I wanted the why. *Annoying: it's exactly what Rosa came for.* **Fixed (build 3).**
10. **Song › Theory** shows "4/4 simple quadruple", "Gaps 4+3 root position", "1st inversion", "a Markov chain" and the formula "P(next = j | now = i)". Learn › Learn the maths starts with 2^((n-69)/12), log2, "×7 mod 12" and bits. Nothing there tells a beginner in plain words why her chords fit. *Blocker for the "learn why chords fit" goal (only Chord ideas does it).*
11. **The Lyrics box loses the cursor.** It says "Type a line, then Enter". After Enter the cursor left the box, so my next line went into the app as shortcuts: Space started playback and letters moved the selection. I expected to keep typing lines. *Annoying, and scary.* **Fixed (build 1).**
12. **My words don't fit the melody.** Almost every chorus line "runs past a gap into the next phrase", and "5 syllables don't have a note yet". The app told me what was wrong but had no way to make the melody follow my words. *Blocker for a lyric-first writer.* **Built (build 2).**
13. **Song › Rewrite the melody (new take)** ignored my words (lines still didn't fit), and worse, it rebuilt the whole song (bug below). *Blocker.* **Fixed (build 2).**
14. **Lyrics are per section.** I typed the chorus again for the Final chorus, and Chorus 2 has no words. I expected "same words as Chorus 1". *Minor.*
15. **Rhymes.** "home / alone" isn't counted as a rhyme, the inner rhyme burn/turn isn't seen, and the rhymes for "keep" include "depot" and "weepy". The "Stress vs beat" dots are cryptic without the card. *Minor.*
16. **Review the song jargon:** "prosody", "voice leading", "Contrast & form", "Five layers 74% Theory 10% Style". *Minor.*
17. **Add › Pad** gave the toast "Pads bus added and wired", which is jargon, and the toast came back for a long time. *Minor.*
18. **Chords played Studio piano** even though I picked the Acoustic guitar tag. The sound name under "Chords" doesn't look clickable, and the names "plucked model", "FM", "Saw synth" and "Korg M1" mean little to Rosa. *Annoying.*
19. **The automation toolbar** says Write/Touch/Latch, Snap, Controller, Macro, "B S arm", "Filter sweep (low-pass) · slot 1 · Cutoff" and kHz. *Minor (the Add a lane search avoids it).*
20. **The mixer is very dense:** INSERTS, Comp, + plug-in, Width, Trim, Master bus, Polish, "Limiter -1 dBTP", Buses & returns, "Echo return 1/4 dotted". I only knew the vocal had reverb because "Plate reverb" contains the word reverb. *Annoying.*
21. **Every mixer strip says "A little quiet: +15 dB … +28 dB" while stopped.** Telling a beginner to boost by 20 dB is alarming. *Annoying.*
22. **Compressor "Listen & set"** jumped to the Intro, where the melody is silent. The window kept showing "Bypassed" with amount 0, and much later a toast "I didn't hear this part play" turned up (bug below). *Annoying.*
23. **The EQ graph** labels (SUB/BASS/MUD/BOX/SIBILANCE/AIR, Q, shelf, Bell, Hz) are scary, but the checks above them save it. *Minor.*
24. **Save naming.** File › Save sends the name "Demo song". After saving, the top title stayed "Demo song" until another redraw, and the window title showed the unsaved dot. *Minor.*
25. **Opening a song from the first screen** leaves you on the first screen (bug below). *Annoying.*
26. **Learn › Classroom has no "Back to song".** The only way back is the Write button at the top right. *Minor.*

## Bugs (with steps)

1. **Song › Rewrite the melody (new take) rebuilds the whole song.** Make a song, change its sections (add a Bridge, rename "Final chorus"), drag a progression from Chord ideas, then pick Song › Rewrite the melody (new take). The sections go back to the recipe's shape, the chords reset and the words sit on the wrong sections. History calls it "Changed the structure". (It ran `generate()`, the same as the old "New idea".) **Fixed:** see build 2.
2. **The Lyrics box loses focus after Enter.** View › Words, click "Type a line, then Enter", type a line, press Enter, then type again. The text goes to the app's shortcuts (Space plays). Cause: `wordsLater` redraws the pane a frame later and only spares inputs with `data-wl`. **Fixed:** see build 1.
3. **Song doctor says in-key chords "step outside the key".** Drag "Sad and hopeful" onto a chorus in G major, then open Song doctor › Why does this work? for that chorus. It says Em, C, G and D are outside the key. Cause: `docWhy` treats any chord whose code isn't a plain number as borrowed, and chords from Chord ideas are written as codes like `9:min`. **Fixed:** see build 3.
4. **The start page sentence doesn't redraw** after picking "how long" or "what it is for". `recipeSet` saves the choice but doesn't redraw the start page. *Not fixed.*
5. **File › New song keeps the demo's title.** File › New song…, Start the song, then File › Save: the name is "Demo song". *Not fixed.*
6. **Compressor Listen & set** listens to the selected section even when the part is silent there. Select the Intro (no melody), open the Melody compressor and press Listen & set. The window keeps showing Bypassed and 0, and the pill then needed two clicks. A late toast "I didn't hear this part play" follows. *Not fixed.*
7. **Opening a song while the first screen shows** (the `st_song_opened` answer) leaves the first screen up with the demo recipe (Neon synthwave, C minor), and Esc doesn't leave it. Pressing "Start the song" there would replace the song you just opened. I got in through the Kept for you card. *Not fixed.*
8. **After a save the header still says the old name** until the next redraw. *Not fixed.*

## Missing features

- **Make the melody follow my words.** **Built (build 2).**
- **A plain "why my chords fit" lesson in Learn.** The Classroom is maths-first. Chord ideas' plain lines would make a good first lesson.
- **"Same words as Chorus 1"** for later choruses.
- **A beginner view of the mixer:** "Reverb on the voice: a little / more" instead of inserts and returns.
- **Style search that matches the tags' words and feelings**, not only letters in their names.

## What I built

All in `web/semitone-studio.html`. The new code is one block just before `/* ---------- routing + boot ---------- */`, and the CSS is before `</style>`. Test: `tests/web/words-fit.test.js` (24 checks).

1. **The Lyrics box keeps the cursor.** After Enter the box is cleared and keeps focus, even when the pane redraws a frame later (`wordsRender` remembers an active `#wlNew` and puts the cursor back; the Enter handler clears the box first). The test types two lines with the keyboard and checks that both land, the cursor is still in the box, and nothing played.
2. **Fit the melody to the words** (new) and a **Rewrite the melody (new take)** that keeps the song (fixed).
   - **Fit the melody to the words:** a ✦ button under the lines in the Words pane, plus Song › Fit the melody to the words in `ACTS`. Each lyric line becomes one phrase, with one note per syllable. Strong syllables are moved onto beats while there is room, a weak first syllable becomes a pick-up, and there's a breath before the next line.
   - **Where the pitches come from:** the melody already there, nudged to a chord note on strong syllables and line ends, and kept to steps and small leaps in the melody's own range. That way the tune keeps its shape and Rosa doesn't have to know about notes.
   - **Shared choruses:** if another chorus shares the melody and sings the same number of syllables per line (or has no words), it shares the new tune, and the toast names it. If it sings different words, this section gets its own melody (`clipOwnMel`) so the other isn't broken.
   - **Undo:** one undo step, "Fit the melody to the words in Chorus 1". Undo brings the old melody back.
   - **Code:** `wfLines`, `wfShare`, `wfRhythm`, `wfPitchAt`, `wfChordTone`, `wordsFitCore`, `wordsFitGo`.
   - **Rewrite the melody (new take)** (`melTake`) now writes a new melody for every section on the same chords and sections (`fillWrite('melody','all',seed)`), then fits the words again wherever there are words. It's one undo step, "New take of the melody (same chords and sections)". The hidden `#newBtn` ("New idea") still regenerates the whole song for old code. Only the menu action changed.
   - **Results:**
     - In the test (pop demo, Chorus 1): 55 syllables got 55 notes, every line is its own phrase, and the Lyrics check found 0 issues. The chords didn't change, the other choruses share the tune, a chorus with different words keeps its own, Undo restores, and a new take keeps every section, chord and word.
     - On Rosa's song: Chorus 1 went from 7 phrase issues to 0, Verse 1 from 2 to 0, Pre-chorus from 2 to 0. The Bridge has 1 left (a stress note).
3. **Why it works, in plain words** (Session card), and the Song doctor fix.
   - **Session card:** "Why it works ▾" is now a button. It opens one line per chord in the section, with its job (home / near home / away / tension → next / surprise) and the plain line from Chord ideas. Then up to three sentences:
     - which chord is home, or which chord pulls back home;
     - that every chord comes from the key, or which one is borrowed and why it sounds like a twist;
     - how the section starts or ends.
   - **Other details:** a "Try other chords: Chord ideas" button. The key reads "In G major" (no "(ionian)"), and the Roman numerals only show with Show theory names. Open or closed is remembered (`ss_why`).
   - **Song doctor:** `docWhy` now asks `ciInfo`, so in-key chords say "is in the key (near home): home's sad side…" and only a borrowed chord says it steps outside.
   - **Code:** `whyPlain`, `whyCardHTML`, `whyModeWord`, `whyInit`.
   - **Result on Rosa's verse (G C Cm G):** "Cm comes from outside G major: bittersweet: the sad version of the away chord. That borrowed colour is what you hear as a twist."

## Top 5 suggested improvements (ranked)

1. **Keep the lyric-first path working end to end.** Fit the melody to the words (built) should also run after a chord change. Add "same words as Chorus 1", and count near rhymes.
2. **Never rewrite more than the action's name says.** "Rewrite the melody" rebuilt the song (fixed here). Check every "new idea / rewrite / fresh" action and give each one a clear scope.
3. **Teach in Chord ideas' voice everywhere.** Use it in Song › Theory, the Learn › Classroom start and the Song doctor: home / away / tension / colour / surprise first, maths and Roman numerals behind "Show theory names".
4. **A beginner layer for the mixer:** plain words for strips and inserts ("Reverb on the voice"). Drop the "+20 dB, a little quiet" advice while stopped, and make Listen & set play a section where the part sings.
5. **Fix the new-song basics:** the new song shouldn't be called "Demo song", the start page sentence should redraw, an opened song should leave the first screen, the header should update after Save, and style search should match the tags' words and feelings.

## Tests run and results

- `node --check` on the page's last `<script>`: passes.
- New: `tests/web/words-fit.test.js`: all 24 checks pass, last line `[]`.
- Existing tests near the changed areas:
- Pass with my changes (last line `[]` or "all passed"): emotion-vibe, length, menus, one-roll, redesign, screens, settings, song-files, songwriter-fixes, space, tools, chord-ideas, chord-drag, coach, blank-fill.
- Two failures that were already there (each fails the same way on an unmodified HEAD copy of the page from `git show HEAD:web/semitone-studio.html`; I didn't fix them):
  - song-doctor.test.js: "layering strings makes that section fuller and leaves the MIDI alone".
  - undo.test.js: "⌘Z in a text box undoes typing only".
  Both still end with `[]` (no page errors).

## Notes I would add to CLAUDE.md / tests/web/README.md

- **CLAUDE.md:** Lyric-first writing (14 Dec): `wordsFitGo(si)` / `wordsFitCore` fit a section's melody to its words: one note per syllable, a phrase per line, strong syllables on beats, and pitches from the melody already there. A shared mat is unrolled to the section's bars. A section whose words differ from another sharing its mat gets `clipOwnMel`. Song › Rewrite the melody (new take) is `melTake`: `fillWrite('melody','all')` plus a refit, never `generate`. The Session card's Why it works is `whyPlain`/`whyCardHTML` (`ciInfo` / `ciJob` / `ciDesc`); `docWhy` uses `ciInfo` too, since Chord ideas writes string codes.
- **tests/web/README.md:** On this Windows PC a headed Playwright Chromium won't start (`spawn UNKNOWN`). Use `chromium.launch({channel:'msedge', headless:false})` for a visible run. On the start page the menu bar isn't shown, so start a song before using File › New song. Menus render into `#ctxMenu`, which is `position:fixed`: find its items with `#ctxMenu:not([hidden])`, not `offsetParent`. The Session card is hidden until `#ssOpen` is clicked at 1440 wide.

## Not verified

- The sound of the fitted melody. I played a little in the browser but couldn't judge it by ear. Whether the new rhythm sounds natural is for Jamie's ears.
- Nothing in the real app or plug-in. This was the web page with a fake bridge. Fit and Why it works are page-only, so they need no C++ changes.
- Fit the melody with section layers, arp on the melody, or a lead part deleted (it calls `partRevive('lead')` but that wasn't tested).
- Before testing, my worktree was made from `main` (9 Nov). I fast-forwarded my own fresh branch to `timeline-tools-and-layout` (b8ab443) with `git merge --ff-only` so I'd test the intended build. There were no commits of mine at that point. A first pass on the 9 Nov build is not part of these findings.
