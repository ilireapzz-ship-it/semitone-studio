# User test: "Dee", a beat-maker from FL Studio (14 Dec 2026)

## Who I was and the song I made

I played Dee: a beat-maker who lives in FL Studio. Dee thinks in patterns, 808s, sidechain and the step sequencer, uses keyboard shortcuts a lot, and knows little music theory. Dee came to Semitone to write better chords and toplines.

I drove the page in Playwright as the desktop app, using the fake bridge from the tests. I clicked the real buttons, menus, popovers, drags and shortcuts, took screenshots and looked at them. I couldn't hear anything, so anything I say about sound comes from what the page reports: meters, loudness numbers, notes and lanes.

- **Title:** Dark Hours (the file is called "User test - Dee (14 Dec)")
- **Genre and mood:** dark late-night R&B with trap drums. Tags: Late-night R&B + Mike Dean + Dark + Modern; feel: dark. C♯ minor, 140 BPM, 4/4.
- **Sections (in the order Dee wanted):** Intro · Hook · Verse 1 · Hook · Bridge · Hook · Outro (48 bars). I started from "+ bridge", deleted both pre-choruses, dragged Chorus 1 in front of Verse 1, deleted Verse 2, and renamed each chorus to "Hook".
- **Parts (6):**
  - Melody on the Prophet-style poly-mod bell
  - Chords on the Prophet-style analog pad
  - Arpeggio
  - Pad
  - Bass on Soft sine (the nearest thing to an 808; see Missing features)
  - Drums on the 808 kit with the Trap half-time groove. The Hook and Verse beats are 2 bars with hi-hat rolls (×3, ×4, ×2) and a flam on the snare. The Verse hats were painted in by dragging along the row (that's new, see What I built).
- **Chords:**
  - Verse 1: Chord ideas › "Dark and dramatic" dragged in (C♯m B A G♯, repeated).
  - Hook: G♯m7 changed to G♯7 ("A real pull back home").
- **Lyrics:** four lines each for the Hook and Verse 1 (written by me for Dee).
- **Transitions:**
  - Into Hook 1: Riser + Impact + Kick out
  - Into Hook 2: Riser + Snare roll + Kick out
  - Into the Bridge: Filter sweep + Downlifter
  - Into Hook 3: Silence + Impact
  - Into the Outro: Downlifter
- **Automation:**
  - A filter sweep (Master › Brightness, shape Sweep) over the Intro
  - A Pad volume dip (Drop) in the Bridge
  - A Bass Drive build in the first Hook
  - Low cut (Breathe) on Chords in Verse 1
  - Plus the lanes Smart mix had already made: Echo send throws, Bass pump, and so on
- **Mix:**
  - Sidechain: Bass and Pad dip on the kick (60%, 200 ms).
  - Bass: Warm bass chain (warmth + EQ), and its compressor turned on (Fast).
  - Drums: compressor on (Punch).
  - Pad: Smart-start EQ.
  - Buses: Music / Drums / Vocals, plus the Plate and Echo returns (set up automatically).
  - Master: Polish "Radio", Limiter −1 dBTP, For "Competitive pop" (−8 LUFS). While playing, the master card read −6.9 LUFS, peak −2.1.
- **Saved file:** `C:/Users/Jamie/Documents/Semitone Studio/Songs/User test - Dee (14 Dec).semitone`, with a copy in `docs/reviews/songs/`. I reopened it in a fresh page: `projectData()` came back exactly the same.

## What worked well

- **The new-song page:** "A song like … produced like … that feels … in … at … shaped …" is fast and clear. The tempo slider goes from 50 to 200, so getting to 140 was easy.
- **Restructuring was quick and felt like a DAW:**
  - Right-click a section gives Delete / Duplicate / Rename / Insert.
  - Dragging a section block moved it, with a good undo label ("Moved Chorus 1 after Intro").
- **Chord ideas is the best part of the Teacher for Dee.**
  - Chords are grouped by feeling ("Home: dark and settled", "Builds tension"), so no theory is needed.
  - Dragging a progression onto the blocks filled the section.
  - Picking a block marks the "★ Good here" chords and says why.
- **The step grid:**
  - The trap kit and the "Trap half-time" groove are already there.
  - The 1 / 2 / 4 bar buttons, the per-step Roll ×2/×3/×4, Flam and Nudge menu, and the hint line under the grid all work well.
- **The transitions popover:** Riser, Reverse cymbal, Drop, Impact, Filter sweep, Downlifter, Snare roll, Silence, Kick out, each with one plain line. It's exactly what a producer wants.
- **Automation:**
  - "What should change over time?" plus Shapes (Build, Sweep, Drop, Pump…) over "this section" is much faster than drawing lanes in FL.
  - The Session panel explains what each lane does.
- **Sidechain** is offered from the Bass strip's ⋯ menu ("Sidechain to Kick") and from the Drums strip.
- **The master card** shows a loudness target and a verdict ("0.1 dB over: lower the master").
- **The Words pane:** syllables against notes, stress against beat, and lyrics drawn under the notes in the piano roll.
- **Review:** "The one thing to fix first" plus "Change the producer, change the advice" is a nice idea.
- **The Key trainer for producers** has exactly the right drills: "Bass or 808 only", "Acapella or vocal chop", "Key labels and Camelot", "Pitch a sample to the song". (Finding it was the problem; see below.)
- **Saving and reopening is exact.**

## Friction log

Each item says what I tried, what happened, what I expected, and how bad it was.

1. **Searching for "trap" in the style picker.**
   - Happened: "trap isn't in the library yet". The style descriptions mention "trap drums" 49 times, but there's no Trap / Hip-hop genre, and no 808 or Hip-hop instrument tag.
   - Expected: a Trap genre, or at least "trap" finding the styles that use trap drums.
   - How bad: annoying.
2. **Picking Late-night R&B + Mike Dean + Dark + Modern.**
   - Happened: the sentence then said "A song like **Modern**" (the last tag picked, not the genre), and the key stayed A **major** with feel "nostalgic → euphoric", although I'd picked Dark.
   - Expected: the genre named, and Dark to lean minor and dark.
   - How bad: annoying.
3. **The tempo popover.** The "Using Late-night R&B + …" pill sits on top of the popover's title. Minor.
4. **The song is called "Demo song".**
   - Happened: on first launch, Start the song kept the name "Demo song", the top bar still said "Demo song" after opening and saving a file, and Save offered "Demo song" as the name.
   - How bad: annoying. **Fixed** (see What I built).
5. **Finding an 808 bass sound.**
   - Happened: typing "808" in the bass sound search gives "Nothing by that name". There is no 808 or sub bass patch; "Soft sine" is the nearest. The suggested sounds were Minimoog and Trilian plug-ins, which aren't installed here.
   - Expected: an 808 (a sine with a pitch drop, glide and drive).
   - How bad: annoying for this genre.
6. **The band changes on every new song.** Each run of a new song from the same recipe gave a different band (one gave a fingered bass guitar for dark trap). Minor.
7. **Painting hi-hats by dragging along the row.**
   - Happened: nothing changed. Only single clicks worked, and a click cycles hit → accent → off, where FL toggles on/off.
   - Expected: FL's Channel Rack drag-paint.
   - How bad: annoying, because it's Dee's core move. **Built** (see What I built).
8. **Clicking a lit step expecting "off".** It went from accent to hit. Different from FL, but the hint line explains it. Minor.
9. **Arming a chord in Chord ideas.**
   - Happened: after I armed G♯7 and clicked bar 4, the arm let go, so clicking bar 8 did nothing.
   - Expected: it to stay armed until Esc, like FL's brush.
   - How bad: minor.
10. **Searching Ctrl+K for producer words.**
    - Happened: "sidechain", "limiter", "riser", "filter", "hi-hat", "808", "key trainer" and "trap" all found nothing, though most of those things exist. "sample" only found loops.
    - How bad: annoying. **Built** (see What I built).
11. **Finding the Key trainer.**
    - Happened: it's not in the Learn menu or Ctrl+K. It's the bottom third of Learn › Learn the maths, under "Pitch is exponential" and its formulas. A producer who doesn't know theory bounces off that page.
    - How bad: annoying. **Built** (a Learn menu item and Ctrl+K words).
12. **The Key trainer's first drills.**
    - Happened: "Same or different?" and "Which is higher?" come first. The producer drills (808, samples, Camelot) come later in the set. After a wrong answer it said "You were sure", but it never asked how sure I was.
    - How bad: minor.
13. **"Hook strength: 73/100".**
    - Happened: it explains the score (25% of bars come back, 12-semitone range, lift over the verse), but offers no "try this to make it stick more".
    - Expected: one or two moves, such as repeating the title line, a rhythm hook, or a higher last note.
    - How bad: annoying. It's Dee's main question for the Teacher.
14. **The coach after I deleted the pre-choruses.**
    - Happened: the coach keeps suggesting "Write a pre-chorus between Verse 1 and Hook" after I'd deleted them on purpose. "Not now" exists, but it came back the next time I opened the song.
    - How bad: minor.
15. **The Review's "one thing to fix first".**
    - Happened: it was "Chords auto-pan, Chords low end rise on top of the vocal". Those are lanes Smart mix wrote itself, and the song has no vocal track (the lead is a bell). "Keep the demo" said "the sound **bassgtr**", an internal name.
    - How bad: annoying.
16. **Rhymes.** "Rhyme scheme ABCD – nothing rhymes yet", though "I / side" and "cold / go" are the slant rhymes this genre lives on. Minor.
17. **Lyrics with more syllables than notes.**
    - Happened: 18 syllables had no note, and there's no visible "fit the melody to my words" next to it.
    - How bad: minor. (Fill in / Rewrite the melody might do it, but it isn't offered here.)
18. **Typing into the wrong box.** The Words pane has an input per line ("Type a line, then Enter"). The first big textarea on screen is "Describe a change…", and I typed my lyrics into it first. Minor.
19. **Note names.** Song doctor's "Crowded parts" says "the top chord note is A♭4" in a C♯-minor song (that should be G♯4). Minor.
20. **The compressor's power button.**
    - Happened: on a fresh compressor (amount 0), the window opens "⏻ Bypassed". Clicking ⏻ wrote an undo step "Bass compressor **on**", but it stayed Bypassed. Then dragging Amount still left the strip saying "Comp off", because the button had actually set it to *off*.
    - How bad: blocker for compressing at all. **Fixed** (see What I built).
21. **"Listen & set" in the compressor** needs the song playing for about 4 seconds. That's fine, but there's no sign it's listening if the part doesn't play in the selected section. Minor.
22. **Transitions change by themselves.** Turning transitions on and off at one join changed the automatic picks at *other* joins: "Reverse cymbal + Drop" moved from Hook 2 to Hook 3. That's surprising. Minor.
23. **Versions fill up with tick-boxes.**
    - Happened: every transition tick-box ("Add Riser into Hook") made an automatic version, a whole copy of the song. Ten ticks gave ten versions, and the song file grew from about 300 KB to **964 KB**. Older, meaningful versions (like "Filled Verse 1 with Dark and dramatic") get pushed out at the cap of 20.
    - How bad: annoying.
24. **Mixer strip names at 1440×900** are cut to "C..", "B..", "Dr..". I couldn't tell the strips apart without hovering. FL always shows the insert names. Annoying.
25. **FL's window shortcuts** do nothing: F5 playlist, F6 channel rack, F7 piano roll, F8 browser, F9 mixer. Annoying for a fast FL user.
26. **Automation "Add a lane"** didn't understand "filter", "cutoff", "lowpass", "distortion", "saturation" or "duck", only "brighter" and "drive". Minor. **Fixed** (added those words).
27. **Polish** only has Off / Gentle / Radio. A trap master would want something harder ("Club / loud") to reach the −8 LUFS target that "For" offers. Minor.

## Bugs (steps to reproduce)

1. **Compressor stuck bypassed (fixed).** Mixer › click a strip's "Comp off" chip › click "⏻ Bypassed". History says "… compressor on", but the window still says Bypassed and the strip says "Comp off". Dragging Amount afterwards still leaves it off.
   - Cause: the power button flipped `on` to false when the amount was 0.
2. **"Demo song" name sticks (fixed).**
   - First launch of the app (demo on the start page) › Start the song › top bar "Demo song" › Ctrl+S offers "Demo song".
   - Also: Home › Open a file… (st_song_opened) leaves `#topSong` at the old name, because renderProjectBar didn't update it.
3. **Auto-versions from transition ticks bloat the song (not fixed).** Click a transition block › tick Riser, Impact, Kick out. Each tick runs `verAuto`, because the label "Add Riser into Hook" matches `/Add /`. It makes a full version each time (about 45 KB), and they push out real versions at 20.
4. **Note spelled flat in a sharp key (not fixed).** Song doctor in C♯ minor: "top chord note is A♭4" (pcName / spellList not used there).
5. **Internal name in Review (not fixed).** Review › Keep the demo: "the sound bassgtr".
6. **Transition auto-picks reshuffle (not fixed).** Changing one join's moves changes the automatic picks at other joins.
7. **Existing test failures, not mine.** `undo.test.js` fails "⌘Z in a text box undoes typing only" on a clean copy of HEAD. `compressor.test.js` fails on a clean copy of HEAD too: "dragging the Comp bar up adds more (0.4 → 0.4)", then a TypeError. The Comp bar became a chip in the mixer redesign, and the test still drags `.pcb-bar`.

## Missing features

- **An 808 bass instrument:** a sine with a fast pitch drop, glide between overlapping notes, and drive. It's found by "808" / "sub".
  - The engine already supports sine oscillators and `scoop`.
  - A *negative* scoop (pitch falling from above) works in the page but not in `Synth.h` (`p.scoop > 0`).
- **A Trap / Hip-hop genre tag** and an "808" instrument tag. "Trap" should at least find the styles with trap drums.
- **FL's window shortcuts:** F5 timeline, F6 step grid, F7 piano roll, F9 mixer.
- **Mixer strip names** that stay readable (or a tooltip and number with the name on hover, as FL does).
- **"Make the hook stick"** actions from Hook strength.
- **Near-rhyme (slant rhyme) detection** in Words.
- A **"rename every chorus"** option. Renaming one chorus to "Hook" left the others as Chorus 2 and Chorus 3, so I had to rename them one at a time.

## What I built

All of it is in `web/semitone-studio.html` and tested in `tests/web/producer-flow.test.js` (new). The last run passed every check, ending with `[]`.

1. **Paint drum steps by dragging, like FL's Channel Rack** (`initStepPaint`, `SPAINT`, a new module before routing + boot).
   - **For you:** in the step grid, hold the left button and drag sideways along a row, and every step you pass turns on. Steps that were already on keep their strength. While stopped, each step plays as you paint it.
   - Hold the right button and drag, and every step you pass turns off, with no step menu.
   - Each drag is one undo step: "Painted 6 Closed hat steps" / "Erased 7 Rim / perc steps".
   - These still work as before: a single click, right-click for Roll / Flam / Nudge, and dragging a lit step up or down to set its strength.
   - At first I made "start on a lit step = erase". In my own song that erased hats I meant to paint, so I switched to FL's rule.
2. **The compressor's power button really turns it on** (`pcToggle`). It's used by the strip ⏻, the window's ⏻ and A/B, and the B key.
   - **For you:** pressing ⏻ (or B) on a compressor that has never been set now turns it on at Semitone's smart amount (for example 55 on a bass). Pressing it again bypasses it and keeps the amount.
   - The undo label, the window and the strip now agree.
3. **Producer words in Ctrl+K, the Learn menu and Add a lane.**
   - **For you:**
     - **Learn › Key trainer: find a sample's key** opens Learn the maths scrolled straight to the Key trainer.
     - **Ctrl+K** now finds: sidechain (opens the drums' sidechain card), limiter / LUFS / mastering (shows the master card with Limiter, Polish and For), riser / impact / kick out (opens the transition choices for the selected section), filter sweep / cutoff (opens Add a lane for the Master with Brightness lit), hi-hat roll / flam (opens the step grid with a tip), 808 / sub (opens the bass sound picker), channel rack / step sequencer (the step grid), and saturation / EQ / compressor (the mixer).
     - **Add a lane** now understands filter, cutoff, lowpass, sweep, highpass, distortion, saturation, stereo, duck and pump.
   - None of these change the song or add an undo step (the test checks that).
4. **(Small fix) The song's real name in the top bar.**
   - Start the song from the first-launch page renames "Demo song" to "Untitled song" and clears the demo flag.
   - `renderProjectBar` now updates `#topSong`, so opening and saving show the file's name.
   - An opened file clears `S.demo`.

Notes I'd have added to CLAUDE.md (left out, as asked):
- Step grid drag-paint is `initStepPaint`. Left-drag paints on, right-drag erases (a painting right-drag swallows the step menu, `SPAINT.ate`). The vertical velocity drag in `initVel` still owns up and down.
- A compressor's power is `pcToggle(ch)`: turning on with amount 0 takes `pcSmart(ch).amt`.
- Producer-vocabulary actions in ACTS (hidden, search only): `actSidechain`, `actMasterCard`, `actTransInto`, `actFilterSweep`, `actHatRolls`, `actBassSound`. Learn › Key trainer is `actKeyTrainer`. AUT_WORDS has filter, cutoff, lowpass, sweep, highpass, distortion, saturation, duck and pump.
- `renderProjectBar` sets `#topSong`.

## My top 5 suggested improvements (ranked)

1. **An 808 bass sound and a Trap / Hip-hop genre tag.** Dee's genre had trap drums but no 808 and no "trap" anywhere you can search. It needs a negative `scoop` (or a pitch envelope) in `Synth.h` too.
2. **FL muscle memory:** F5 / F6 / F7 / F9 to switch timeline, step grid, piano roll and mixer, and readable mixer strip names at 1440×900.
3. **Make the hook stick:** turn Hook strength into two or three concrete "Try" moves (repeat the title line, a rhythm motif, a lift on the last line), each one undo step.
4. **Stop automatic versions for small edits:** transition ticks, and any "Add X into Y". Or fold several quick edits into one version, so the song file stays small and the real milestones survive.
5. **Coach / Review respect what you did:** don't push a pre-chorus you deleted, don't name the app's own Smart-mix lanes as your top problem, don't talk about "the vocal" when there is none, spell notes in the key, and hide internal ids ("bassgtr").

## Tests run and results

- `node --check` on the page's last `<script>`: OK.
- `tests/web/producer-flow.test.js` (new): every check passed, ending with `[]`. It covers paint, erase, right-click menu, velocity drag, compressor power, 13 Ctrl+K searches, the Learn menu, each action going to the real control without changing the song, and the song name after start / save / open.
- Existing tests for the areas I changed:
  - **Passed:** drum-roll, drum-fl, drums, beat-master, drum-knobs, mix-tidy, menus, tools, settings, automation, song-files, save-file, demo-song, home-menus, home-songs, new-song-reset, new-song-recipe, header, track-tools.
  - **undo.test.js** has one failure, "⌘Z in a text box undoes typing only". It fails the same way on a clean copy of HEAD, so it isn't caused by these changes.
  - **compressor.test.js** fails exactly as it does on a clean copy of HEAD (the old `.pcb-bar` drag). That's not caused by these changes.
  - **automation.test.js** failed once ("four quick arrow presses … one undo step") while my own browser sessions ran beside it. It passed when run alone, and it passes on HEAD.
- **Not verified:**
  - I heard no sound, so anything about sound comes from what the page reports.
  - Right-drag erase was tested in headless Chromium on Windows. On a Mac, the step menu opens on press and is closed as the paint starts; I didn't try that on a Mac.
  - No C++ was changed.
- **Tools that helped:** Playwright with the fake `__JUCE__` bridge from the tests, a small helper that reopens the saved song through Home › Open a file… for each step, and `git show HEAD:` copies of the page to check failures against a clean copy.
