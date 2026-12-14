# User test: Tomás, cinematic / orchestral composer (14 Dec)

Branch `worktree-agent-aaf14717806f22b68`. Before I changed any tracked file, the branch was fast-forwarded to b8ab443 ("Move sections by dragging them in the song row"), as the coordinator asked.
I drove the page with Playwright at 1440×900, with a pretend desktop app (`st_init` with `plugin:false`). Page scripts were only used to read state, except where noted below.

## Who I was and the song

- **Me:** Tomás, I write trailer and film cues. I read notation and know modes, voice leading and borrowed chords. I wanted a cue that goes from brooding to triumphant.
- **Song:** "Rise of the Pale Tide". Cinematic style (tags Cinematic + Dark + Triumphant + Strings), D minor (aeolian), 92 BPM, 4/4, about 1:52.
- **Sections:** Intro (4 bars) › Build (8) › Lift (4) › Climax (8) › Breath (8) › Final climax (8, **in F minor**, a key change up a minor 3rd) › Coda (2). I started from File › New song, deleted Verse 2, Pre-chorus 2 and Chorus 2, and renamed every section.
- **Parts (8):** Melody on "Prophet-style poly brass" (the nearest thing to brass), Chords on String ensemble, Pad (I picked Choir, which gave String ensemble as a stand-in), Piano right hand and Piano left hand (piano in two hands), Bass on Drone, Drums on the acoustic kit (there is no taiko or timpani kit), plus an unnamed "New part" texture.
- **Transitions:** riser into Build; impact into Lift; riser, impact and reverse cymbal into Climax; a down-sweep into Breath; riser, kick-out, impact, reverse cymbal and silence into Final climax; a filter sweep into Coda.
- **Automation:** Chords volume and Pad brightness "Build" over Build to the next chorus (so they keep climbing through Lift); Bass swell in Lift; a master fade and a slowing tempo in Coda; echo and reverb moves on the melody.
- **Mix:** a new bus (Bus 6) for Chords + the texture part, with a plate reverb; plate return sends; saturator on the master; Polish and the limiter at −1 dBTP from the master card.
- **Orchestral side:** Song › Arrange for orchestra made a 7-section cue for full orchestra; MusicXML export checked by reading what it writes.
- **Saved file:** `C:/Users/Jamie/Documents/Semitone Studio/Songs/User test - Tomás (14 Dec).semitone`, with a copy in `docs/reviews/songs/`. Reopened through `st_song_opened`: every saved key comes back the same (`projectData()` matches the file exactly), and the Final climax is still in F minor.

## What worked well

- The new-song recipe sentence is quick, and when I added Cinematic to a song that already had a genre, it asked me which one to keep.
- The Transitions lane talks like a composer: risers, impacts, reverse cymbals, "Drop", "Silence", each with one plain line. The block on the timeline shows the icons.
- Automation shapes (Build, Swell, Fade, Sweep, Steps) with "this section" and "to next chorus" are exactly the trailer workflow: one click and the strings climb over 12 bars. The Tempo lane exists (rare in songwriting tools).
- The master card: Polish, limiter with true peak, loudness target. The bus list shows what each bus is for ("glue + de-ess", "glue · keys as one instrument").
- The Orchestral side is impressive: articulations, dynamics p to ff per section, tempo shapes, ensembles, a "twist" per section (sudden key change by a 3rd, a hush, a stab), and MusicXML export.
- Learn › Learn the maths › "What key is it in?" is clear and correct (key signature rule, relative minor with the raised 7th, cadences), and the "Name the key of each section" quiz explains each answer well ("G♯ keeps appearing: the raised 7th of A minor").
- Chord ideas spells the minor-key palette correctly (A7 as V7 from harmonic minor, ♭VI, ♭VII), and its "Borrowed" tag is a good nudge.

## Friction log

1. **Tried:** File › New song from the first-launch demo, then Start the song. **Happened:** the title stayed "Demo song", the demo banner stayed up, and Save offered "Demo song" as the name. **Expected:** an untitled song of my own. **How bad:** high (you'd save over a song called "Demo song"). *Fixed.*
2. **Tried:** picking the length and the purpose ("3 minutes", "a film or TV sync") on the new-song page. **Happened:** the page didn't show the picks until I touched something else. **Expected:** they show at once. **How bad:** low. *Fixed.*
3. **Tried:** a key change for the final climax only. **Happened:** the only ways were "Lift the chorus" (+1 or +2 on the last chorus) or a reference song. There was no way to say "this section is in F minor". **Expected:** right-click a section › key change. **How bad:** high for film and trailer work, where key changes by a 3rd are the bread and butter. *Built (see below).*
4. **Tried:** Choir on the Pad from the sound picker suggestions. **Happened:** the sound became the literal text "i:strings (stand-in)", shown raw under the track name. Trailer percussion did the same with a kit. **Expected:** the stand-in sound (String ensemble), named properly. **How bad:** medium. *Fixed, and songs saved with the old text are repaired when they open.*
5. **Tried:** Arrange for orchestra on a song with a key change. **Happened:** the cue ignored it: every section was in D minor, and the MusicXML had one key signature. **Expected:** the cue and the score follow the song's key changes. **How bad:** high for anyone who reads the score. *Fixed* (the score now switches to 4 flats at bar 33 and back to 1 flat at bar 41).
6. **Tried:** reading chord names in the Orchestral lessons. **Happened:** "Dm" showed as "DM" (the label is upper-cased by its style), which reads as D major. **How bad:** medium (wrong information for a reader). *Fixed.*
7. **Tried:** a twist key change in the Orchestral side, exported MusicXML. **Happened:** the score kept the home key signature and spelled the new key's notes in the old key. **How bad:** high. *Fixed* (same change as 5).
8. **Tried:** naming my bus "Strings". **Happened:** double-clicking the bus name does nothing; I found no rename for a bus. **Expected:** double-click or right-click › Rename, as in FL. **How bad:** medium.
9. **Tried:** adding a second bus (one for strings, one for brass). **Happened:** "8 buses and returns is the most". The song already had 7 (Vocals, Music, Pads, Keys, Drums, two returns) without my asking, so I only got one of my own. **Expected:** room for a few more, or the automatic buses only when used. **How bad:** medium.
10. **Tried:** a hall reverb. **Happened:** the only reverb in the insert list is "Plate reverb". **Expected:** a hall or chamber reverb for orchestral music. **How bad:** medium.
11. **Tried:** the strip ⋯ menu at 1440×900. **Happened:** the long menu opened partly above the top of the window. **How bad:** low-medium.
12. **Tried:** the Transitions popover for a section near the bottom of the timeline. **Happened:** it runs off the bottom; the Done button is cut off. **How bad:** low (Esc closes it).
13. **Tried:** Automation › Add a lane at 1440×900 in the Produce view. **Happened:** the Add a lane button sat below the dock's visible area (I had to scroll the pane). After I picked a section the dock switched back to the piano roll, so I had to reopen Automation each time. **How bad:** medium.
14. **Tried:** a tempo fade in the Coda. **Happened:** fine, but the lane's values read as fractions in the page state, so I couldn't confirm the BPM from the lane itself (the ruler shows it). **How bad:** low.
15. **Tried:** a Cinematic song from the recipe. **Happened:** it was built as a pop song (verse, pre-chorus, chorus twice, bridge). "Shaped Ballad" in the recipe also gave the pop shape. **Expected:** a cue shape (intro, build, lift, climax, breath, final climax, tail), like the Orchestral templates already have. **How bad:** medium.
16. **Tried:** adding Cinematic as a tag. **Happened:** the old core tag (a synthwave style) stayed as the core until I removed it by hand. **How bad:** low.
17. **Tried:** renaming tracks. **Happened:** the Melody track playing brass is still called "Melody"; an added texture part is called "New part". **Expected:** rename any track. **How bad:** medium.
18. **Tried:** "Name the key of each section" quiz. **Happened:** the "Not quite" line for the verse appears under the Bridge row. **How bad:** low.

## Bugs (with steps)

1. *Fixed.* Demo stays the demo: first app launch › Start the song › File › New song… › Start the song. Title, banner and save name stay "Demo song".
2. *Fixed.* Opening a song file while the demo is showing kept the title "Demo song".
3. *Fixed.* Sound picker stand-ins: Pad › sound picker › Choir (suggestion with a stand-in) sets the sound id to "i:strings (stand-in)".
4. *Fixed.* Orchestral chord names in lessons are upper-cased ("DM" for D minor).
5. *Fixed.* Orchestral MusicXML ignores a section's key (twist or arrange): one key signature for the whole score, notes spelled in the home key.
6. *Fixed.* Orchestral "apply the twist again" after Arrange for orchestra would move a key-changed section's melody twice (it added the section's key to a melody that was already in it).
7. Not fixed. Strip ⋯ menu (`ctx-long`) opens at top −130px at 1440×900 on a mixer strip near the bottom.
8. Not fixed. Transitions popover overflows the bottom edge when opened from the lane.
9. Not fixed. Orchestral template "heroic" in B♭ major spells a chromatic note as F♯ where G♭ would be expected (seen earlier in the test).

## Missing features

- **Orchestral sounds in Compose:** no real brass, choir, timpani, taiko or trailer-percussion kit. The Orchestral side has them, but the two sides are separate worlds: a cue there can't use my song's mix, transitions or automation, and the song can't use the orchestra.
- **Articulations and dynamics in Compose:** no staccato, legato, marcato or tremolo per note, no hairpins, no expression (CC1/CC11) lane by name. A trailer lives on swells, and here they are volume automation only.
- **Tempo:** a tempo lane exists, but no ritardando or fermata markings that the score export would show.
- **Notation:** the Orchestral MusicXML is concert pitch (no transposing instruments for horns, trumpets or clarinets) and has no hairpins or articulations from the Compose side.
- **Export to a DAW:** MIDI per part and stems exist, but no tempo map with ritardandos in the stems, and no per-section key signatures in the MIDI file.
- **Reverb:** a hall or chamber reverb; and more than eight buses and returns.
- **Teacher on film music:** see below.

## Is the Teacher's advice musically right for this cue?

- **Review the song** put "The chorus comes 2 times" first. That is a pop rule: a trailer cue has no chorus. The weights said Cinematic was only 10% of the judgment and "Song" 16% "3 minutes" (the cue is 1:52). Wrong priority for this genre.
- "Mix: moves leave room for the vocal" and "No lyrics yet" (twice) on an instrumental cue: not relevant. The bus setup also routes the melody (brass) to the **Vocals bus · glue + de-ess**. A de-esser on brass is wrong.
- "Harmony: every chord stays in the key" is said as praise; in film music, modal mixture is the point. It doesn't notice the ♭VI–♭VII–i motion or the mediant key change, which are the colour of the cue.
- Chord ideas: correct spellings, but numerals are mixed: "♭VI" in Chord ideas and "VI" for the same chord in the Theory card; "♭VII: modal lift" is listed under a "VII" heading. E♭ in D minor is tagged "Borrowed" but not named the Neapolitan (♭II), which is the name a composer would look for.
- **Learn the maths › What key is it in?** is accurate. Two small gaps: with one flat (B♭) there is no "second-to-last flat", so F major needs its own line; and the list of common key changes leaves out the chromatic-mediant jump (up or down a 3rd), the most common film key change.
- The Session card's "In D natural minor (aeolian)" for each section is right, and with my change it now names F minor for the Final climax.

## What I built

1. **Key change for a section** (Compose). Right-click a section block › "Key change for Final climax…", or Song › "Key change for this section…" (in `ACTS`). It lists 9 changes with the new key named and why you'd use it ("Up a minor 3rd to F minor · a chromatic-mediant jump, a film favourite"). Picking one gives the section its own copy if it shares music with others (so only that one moves), moves the chords by degree (through the mat's `kIv`, which `keyIv` already reads), and moves the melody, own bass and added pitched parts by the same interval, all in **one undo step** ("Final climax in F minor"). The block shows "→ Fm". It saves and reopens. Code: the module before `/* ---------- routing + boot ---------- */` (`KEYCH`, `secKeyIv`, `secKeyName`, `secKeyTag`, `secKeyAsk`, `secKeySet`), the section menu in `ctxFor`, the tag in `renderTimeline`, a `.sec .sec-key` CSS rule.
2. **The orchestra follows the song's key.** `arrangeSongForOrchestra` gives each section its own key (`keyShift`/`baseKeyShift`, from the section's key change or the lifted last chorus) and writes its chords relative to it. `buildMusicXML` writes a new key signature where a section's key changes and spells each section in its own key; this also fixes the Orchestral twists ("Sudden key change by a 3rd", "Jump up a semitone"). `applyWeirdSection` no longer moves such a section's melody twice. The lesson chord label keeps its case.
3. **Smaller fixes:** demo-to-new-song (`stKeep` handler; `st_song_opened` sets the title and clears `S.demo`), the recipe page shows length and purpose picks (`recipeSet` › `startShow`), stand-in sounds (`standInId` in the sound picker and `soundSketch`, and a repair in `applyProject` for songs saved with the old text).

**Test:** `tests/web/section-key-change.test.js` (25 checks): menu item and choices, only the picked section changes, melody and chords move, the shared section keeps its notes, one undo step with the label, undo and redo, the "→" tag, save/reopen, Arrange for orchestra keyShift, MusicXML key signatures, orchestral chords equal song chords, no double shift on re-apply, the `ACTS` entry, stand-in ids and their repair, chord-name case, and the demo › New song › Start the song flow.

**Notes for CLAUDE.md (one line each, for whoever edits it):**
- Key change per section (14 Dec): `secKeySet(si,iv)` sets the mat's `kIv` + `S.secKey` and moves melody, `cv`, own bass and pitched extras by the interval (a shared section gets `matNewKey` first), one undo step; `secKeyAsk` is the menu (`KEYCH`), `secKeyTag` the "→ Fm" on the block, `secKeyName(si)` the plain key name.
- Orchestral sections may start with `keyShift`/`baseKeyShift` from the song (`arrangeSongForOrchestra`); `songMel` is already in that key, so `applyWeirdSection` adds only `keyShift-baseKeyShift`. `buildMusicXML` writes `<key>` per section (`SK`, `barSec`).
- `standInId(list)` turns a library stand-in ("i:strings (stand-in)") into a real sound id; `applyProject` repairs old songs that saved the text.

## Top 5 suggestions (ranked)

1. **Make Cinematic a cue, not a pop song:** a cue structure (intro, build, lift, climax, breath, final climax, tail), Review weights that drop "chorus twice", lyrics and vocal-room rules for instrumental styles, and no Vocals bus (de-esser) on a brass melody.
2. **Orchestral sounds in Compose:** brass, choir, timpani/taiko trailer kit as real sounds (the Orchestral side already has the instruments), so a song can be a cue without switching worlds.
3. **Swells and articulation per note:** an expression lane (CC1/CC11) by name, hairpins, and staccato/legato/marcato marks that reach MIDI export and the score.
4. **Mixer for orchestral work:** rename buses, more than eight buses and returns (or only create automatic buses when used), and a hall/chamber reverb.
5. **Teacher for film harmony:** reward modal mixture and mediant key changes instead of praising "every chord stays in the key", name the Neapolitan, use one numeral convention, and add the chromatic-mediant key change and the one-flat case to "What key is it in?".

## Tests run and results

- `node --check` on the last `<script>`: OK.
- New: `tests/web/section-key-change.test.js`: all 25 checks pass.
- Existing, in the areas I touched, all pass: demo-song, new-song-recipe, new-song-pause, home-menus, menus, section-reorder, section-drag, section-lengths, orchestral-drag, song-files, song-keys, sound-browser, real-sounds, header, key-lesson, borrowed, timeline-tools, timeline-session, automation.
- new-song-reset: failed once ("the top bar shows the new song key and tempo": "F dorian" shown, "F maj" wanted), then passed twice in a row on my copy, and passes on a clean copy of HEAD. It builds a random new song each run, so this looks flaky rather than caused by my change. Worth a look.
- undo: 1 failure, "⌘Z in a text box undoes typing only". It fails the same way on a clean copy of HEAD (`git show HEAD:web/semitone-studio.html`), so it was already failing before my change.
- Caught along the way: my first version named a helper `keyWord`, which already existed with another meaning and broke the Song settings key list (home-menus crashed). Renamed to `secKeyWord`, and the tests above were re-run after that.

## Not verified

- Sound: I listened to nothing (headless). The key change, transitions and automation were checked through the page state and the score, not by ear.
- The native engine and a real desktop app build (no compiler here). `st_song_opened`/`st_song_save` were exercised through the pretend bridge only.
- MusicXML opened in a notation program: I only read the XML (key signatures at bars 1, 33, 41; spellings like A♭ in F minor).
