#include "PluginProcessor.h"
#include <cstring>
#include "PluginEditor.h"
#include "SongFiles.h"

SemitoneProcessor::SemitoneProcessor()
    : AudioProcessor (juce::JUCEApplicationBase::isStandaloneApp()
                          ? BusesProperties().withInput ("Input", juce::AudioChannelSet::stereo(), false).withOutput ("Output", juce::AudioChannelSet::stereo(), true)
                          : BusesProperties().withOutput ("Output", juce::AudioChannelSet::stereo(), true))
{
    events.reserve (4096); waiting.reserve (8192); soon.reserve (8192);
    for (int i = 0; i < 8; ++i)
    {
        macroVal[(size_t) i] = 0.5f; macroTouched[(size_t) i] = false;
        auto* p = new juce::AudioParameterFloat (juce::ParameterID { "macro" + juce::String (i + 1), 1 }, "Macro " + juce::String (i + 1), 0.0f, 1.0f, 0.5f);
        macroParams[(size_t) i] = p; addParameter (p);
        p->addListener (this);
    }
    synth.macroVals = macroVal.data(); synth.macroOn = macroTouched.data();
    // standalone app: come back to the song you were working on, even after a crash
    if (isStandalone())
    {
        host = std::make_unique<st::PartHost>();
        const auto f = st::files::appData().getChildFile ("Autosave.semitone");   // a second copy starts from the first one's song and saves to its own
        const auto text = f.existsAsFile() ? f.loadFileAsString() : juce::String();
        if (st::files::isSong (text))
        {
            projectJson = text; restored = "autosave";
            if (! st::files::secondCopy()) lastAutosaved = text;
        }
        else if (f.existsAsFile())
        {
            // 25 Nov: a cut-short autosave used to open as a starter song that then replaced it. It is kept, and the one before it opens
            // (or, if there is none, the state the app saved when it last closed: setStateInformation).
            restored = "damaged";
            if (f.getSize() > 0 && ! st::files::secondCopy())
                f.copyFileTo (f.getSiblingFile ("Autosave damaged " + juce::Time::getCurrentTime().formatted ("%Y-%m-%d %H%M%S") + ".semitone"));
            const auto before = st::files::previousFile().loadFileAsString();
            if (st::files::isSong (before)) { projectJson = before; restored = "previous"; }
        }
    }
}

// FL moved a macro: from now on its value drives that macro's controls in the engine
void SemitoneProcessor::parameterValueChanged (int index, float value)
{
    for (int i = 0; i < 8; ++i)
        if (macroParams[(size_t) i] != nullptr && macroParams[(size_t) i]->getParameterIndex() == index)
        {
            macroVal[(size_t) i] = value; macroTouched[(size_t) i] = true;
        }
}

// quitting mid-export: stop the export and wait for its thread before anything it uses goes away
SemitoneProcessor::~SemitoneProcessor()
{
    for (auto* p : macroParams) if (p != nullptr) p->removeListener (this);
    abortBounce = true;
    for (int i = 0; i < 500 && bounceRunning.load(); ++i) juce::Thread::sleep (10);
    if (bounceThread.joinable()) { if (bounceRunning.load()) bounceThread.detach(); else bounceThread.join(); }   // stuck in a plug-in: don't hang the app on it
    alive->store (false);
}

void SemitoneProcessor::runBounce (std::function<void()> job)
{
    if (bounceThread.joinable()) bounceThread.join();   // the one before, which has ended
    abortBounce = false;
    userCancel = false;
    bounceRunning = true;
    bounceThread = std::thread ([this, job] { job(); bounceRunning = false; });
}

void SemitoneProcessor::prepareToPlay (double sampleRate, int maxBlock)
{
    // an export is running on its own thread: changing the engine now would pull buffers out from under it, so do it when the export ends
    std::unique_lock<std::mutex> g (renderLock, std::try_to_lock);
    if (! g.owns_lock()) { pendingSr = sampleRate; pendingBlock = maxBlock; return; }
    const bool changed = sampleRate != sr;
    if (changed && takeRecorder.active()) takeRecorder.endEarly();   // the rest would be at another speed
    sr = sampleRate;
    blockNow = maxBlock;
    liveSynth.liveOnly = true;
    liveEv.reserve (512); liveOffs.reserve (128); noLive.clear();
    if (changed) liveSynth.setPatch (nullptr);
    liveSynth.prepare (sr);
    if (changed) { synth.setPatch (nullptr); listenWasLo = listenWasHi = -1; }   // -1: the Listen filters are worked out again for the new rate   // notes rendered for the old rate would play out of tune until the rebuild lands
    synth.prepare (sr);
    st::shelfHigh (kShelf, 1681.97, 4, sr); kHp.highpass (38.13, -6.0206, sr); kShelf.z1[0] = kShelf.z1[1] = kShelf.z2[0] = kShelf.z2[1] = 0; kHp.z1[0] = kHp.z1[1] = kHp.z2[0] = kHp.z2[1] = 0; kAcc = 0; kN = 0;
    synth.plugFx = [this] (int ch, float* l, float* r, int k) { if (host) host->processChannelFx (ch, l, r, k); };
    if (host) host->prepare (sr, maxBlock);
    if (changed) buildSynthPatch();   // the piano and plucked notes are rendered for one sample rate
}

bool SemitoneProcessor::isBusesLayoutSupported (const BusesLayout& layouts) const
{
    const auto out = layouts.getMainOutputChannelSet();
    return out == juce::AudioChannelSet::stereo() || out == juce::AudioChannelSet::mono() || out == juce::AudioChannelSet::disabled();
}

void SemitoneProcessor::processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi)
{
    juce::ScopedNoDenormals noDenormals;
    // 10 Dec: an outside synth on a part comes back on the audio input; PartHost takes it before the buffer is cleared
    if (host)
    {
        const bool in = isStandalone() && ! bouncingNow.load() && getTotalNumInputChannels() > 0 && buffer.getNumChannels() > 0;
        host->setInput (in ? buffer.getReadPointer (0) : nullptr, in && getTotalNumInputChannels() > 1 && buffer.getNumChannels() > 1 ? buffer.getReadPointer (1) : nullptr, buffer.getNumSamples());
    }
    if (takeRecorder.active() && getTotalNumInputChannels() > 0 && buffer.getNumChannels() > 0)
        takeRecorder.push (buffer.getReadPointer (0), getTotalNumInputChannels() > 1 && buffer.getNumChannels() > 1 ? buffer.getReadPointer (1) : nullptr, buffer.getNumSamples());
    buffer.clear();
    // pass notes you play to the interface (it uses them for play-along and live recording)
    liveEv.clear(); liveOffs.clear();
    const int lch = liveCh.load(), lk0 = soundMode.load() == 2 ? 0 : liveKind.load(), lkind = lk0 == 1 && liveReady.load() != lch ? 0 : lk0;   // the built-in sound plays only once every key is ready; until then the page plays it
    if (lch != liveChWas || lkind != liveKindWas)
    {
        // the keys go somewhere else now: let go of the ones still held where they were
        if (liveKindWas == 1) liveSynth.silence();
        else if (liveKindWas == 2 && st::partCh (liveChWas))
            for (int k = 0; k < 128; ++k) if (liveDown[0].test ((size_t) k)) liveOffs.push_back ({ 0, (unsigned char) (0x80 | st::nibOf (liveChWas)), (unsigned char) k, 0, st::hiOf (liveChWas) });
        liveDown[0].reset(); liveChWas = lch; liveKindWas = lkind;
    }
    for (const auto meta : midi)
    {
        const auto m = meta.getMessage();
        if (m.isNoteOnOrOff() || m.isController() || m.isPitchWheel())   // notes, and knobs/wheels/pedals for automation recording
        {
            const auto* d = m.getRawData();
            // 10 Dec: a synth that echoes back the notes Semitone sends it (the JN-80 over USB) would record them twice, or loop
            if (host && host->extEcho (d[0], m.getRawDataSize() > 1 ? d[1] : 0, m.getRawDataSize() > 2 ? d[2] : 0)) continue;
            if (lkind > 0 && st::partCh (lch) && (m.isNoteOnOrOff() || m.isPitchWheel()) && m.getRawDataSize() >= 3)
            {
                const int type = d[0] & 0xF0;
                liveEv.push_back ({ juce::jlimit (0, juce::jmax (0, buffer.getNumSamples() - 1), meta.samplePosition), (unsigned char) (type | st::nibOf (lch)), d[1], d[2], st::hiOf (lch) });
                if (type == 0x90 && d[2] > 0) liveDown[0].set ((size_t) (d[1] & 127)); else if (type == 0x80 || type == 0x90) liveDown[0].reset ((size_t) (d[1] & 127));
            }
            const auto packed = (juce::uint32) d[0] | ((juce::uint32) d[1] << 8) | ((juce::uint32) (m.getRawDataSize() > 2 ? d[2] : 0) << 16);
            const auto w = inFifo.write (1);
            if (w.blockSize1 > 0) inBuf[(size_t) w.startIndex1] = packed;
            else if (w.blockSize2 > 0) inBuf[(size_t) w.startIndex2] = packed;
        }
    }
    midi.clear();        // incoming MIDI is not passed through
    const int n = buffer.getNumSamples();

    bool playing = false; double ppq = 0.0, bpm = 120.0; bool hostTransport = false; int64_t samplesNow = 0;

    if (auto* ph = getPlayHead())
    {
        if (auto pos = ph->getPosition())
        {
            if (auto b = pos->getBpm()) bpm = *b;
            if (auto p = pos->getPpqPosition()) { ppq = *p; hostTransport = true; }
            playing = pos->getIsPlaying();
        }
    }

    if (isStandalone() || ! hostTransport)
    {
        // our own transport (standalone app, or a host that gives no position)
        const double req = stStartRequest.exchange (-1.0);
        if (req >= 0.0)
        {
            stPpq = req; stSamples = (int64_t) std::llround (req * 60.0 / juce::jmax (1.0, stBpm.load()) * sr);
            // 10 Dec: printing an outside synth: where in the take's file the song started (this block's input is already in it)
            if (takeRecorder.active()) takePlayAt = juce::jmax (0.0, (double) takeRecorder.pushed() - (double) n);
        }
        playing = stPlaying.load();
        bpm = stBpm.load();
        ppq = stPpq;
        samplesNow = stSamples;
        if (playing) { stPpq += n * (bpm / 60.0) / sr; stSamples += n; }
        hostTransport = false;
    }
    const double once = isStandalone() ? sequencer.onceAt() : 0;   // the beat where the song ends when it isn't looped; 0 = loop

    events.clear();
    sequencer.process (playing, ppq, bpm, sr, n, events);
    const int mode = soundMode.load();
    const bool midiOn = mode == 0 || mode == 2;
    const st::ChMask muted = midiMute.load() | (host ? host->extMask() : (st::ChMask) 0);   // 10 Dec: a part on an outside synth goes only to that synth
    // 25 Nov: switching to Semitone's sounds only (or muting a channel) mid-song held back the note-offs too, so the DAW's instruments hung
    for (int ch = 0; ch < 16; ++ch)
        if (outDown[(size_t) ch].any() && (! midiOn || ((muted >> ch) & 1)))
        {
            for (int k = 0; k < 128; ++k)
                if (outDown[(size_t) ch].test ((size_t) k)) midi.addEvent (juce::MidiMessage (0x80 | ch, k, 0), 0);
            outDown[(size_t) ch].reset();
            midi.addEvent (juce::MidiMessage (0xE0 | ch, 0, 64), 0);
        }
    if (midiOn)
        for (const auto& e : events)
            if (e.hi == 0   // 27 Dec: parts on channels 25-40 live only inside the app; MIDI has 16 channels
                && ! ((muted >> (e.status & 15)) & 1)
                && ! ((e.status & 0xF0) == 0xB0 && e.d1 >= 85 && e.d1 <= 88))   // a drum hit's own pan, pitch and length are for the built-in kit only
            {
                midi.addEvent (juce::MidiMessage (e.status, e.d1, e.d2), e.offset);
                const int type = e.status & 0xF0;
                if (type == 0x90 && e.d2 > 0) outDown[(size_t) (e.status & 15)].set ((size_t) (e.d1 & 127));
                else if (type == 0x80 || type == 0x90) outDown[(size_t) (e.status & 15)].reset ((size_t) (e.d1 & 127));
            }

    // 28 Dec: keys you play into a part on one of your plug-ins go straight to it (they never go out as MIDI)
    events.insert (events.end(), liveOffs.begin(), liveOffs.end());   // the keys you held on a plug-in before they moved elsewhere
    if (liveKindWas == 2) events.insert (events.end(), liveEv.begin(), liveEv.end());

    // Semitone's own instruments, rendered by the interface, played on the DAW's timeline
    // (the standalone app plays its sound in the interface itself)
    // In the app the page plays too, on its own clock. With a plug-in on a part the engine plays everything instead,
    // so drums and plug-ins share this one clock and land on the same sample.
    const bool viaEngine = host && isStandalone() && engineAll.load() && mode != 2 && buffer.getNumChannels() > 1;
    if (! viaEngine) synth.plugFxMask = 0;
    double hostBeat = -1;
    if (host) host->setTransport (bpm, ppq, playing && ! (once > 0 && ppq >= once), samplesNow);   // past the end of a song played once, synced plug-ins stop
    if (host)
    {
        const double loop = tlLength.load();
        if (playing && loop > 0)
        {
            if (once > 0) hostBeat = juce::jmin (ppq, once - 1.0e-6);   // its lanes hold their last value while the song rings out
            else { hostBeat = std::fmod (ppq, loop); if (hostBeat < 0) hostBeat += loop; }
            hostBeat += tlOffset.load();
        }
    }
    int engineWait = 0;
    if (viaEngine)
    {
        // Your plug-ins first, then the engine mixes them in on their strips. The engine's own notes wait for the slowest plug-in.
        host->process (events, n, nullptr, nullptr, hostBeat, true);
        for (int ch : st::partChans()) synth.setExternal (ch, host->partLeft (ch), host->partRight (ch));
        synth.plugFxMask = host->builtInFxMask();   // your effects on Semitone's own parts
        engineWait = host->slowestPart();
    }
    const bool engineOn = mode != 2 && (! isStandalone() || engineAll.load()) && buffer.getNumChannels() > 0;
    if (engineOn)
    {
        float* L = buffer.getWritePointer (0);
        float* R = buffer.getNumChannels() > 1 ? buffer.getWritePointer (1) : L;
        const double len = tlLength.load(), off = tlOffset.load();
        // rendered sections and takes are audio: played at another tempo they change pitch, so then the engine takes over
        const double songTempo = songBpm.load();
        const bool tempoMatches = isStandalone() || songTempo <= 0 || std::abs (bpm - songTempo) < .5;
        // in the app, clips hold only your samples, so they play alongside the engine and wait for slow plug-ins with it
        // an export of some parts alone leaves out the rendered clips (your samples and loops): the page renders those stems itself
        if (mode != 3 && tempoMatches && synth.soloMask == 0) clipPlayer.process (playing, ppq - engineWait * (bpm / 60.0) / sr, bpm, sr, n, len, off, L, R, once > 0);
        // the native engine fills in wherever no rendered section covers the playhead
        bool covered = false;
        if (mode != 3 && len > 0 && tempoMatches)
        {
            double pos = std::fmod (ppq, len);
            if (pos < 0) pos += len;
            covered = ! isStandalone() && clipPlayer.covers (pos + off);
        }
        double beat = -1;
        if (playing && len > 0)
        {
            double pos = ppq;
            if (once <= 0) { pos = std::fmod (ppq, len); if (pos < 0) pos += len; }
            beat = pos + off;
        }
        synth.songEnd = once > 0 ? once + off : -1;
        synth.takeLevel = tempoMatches ? takeGain.load() : 0.0f;
        if (engineWait > 0 || ! waiting.empty())
        {
            for (const auto& e : events) if (waiting.size() < 8192) waiting.push_back ({ sampleClock + e.offset + engineWait, e });
            soon.clear();
            // keep arrival order: a note-off and the next note-on on the same sample must reach the synth in that order
            size_t keep = 0;
            for (size_t i = 0; i < waiting.size(); ++i)
            {
                if (waiting[i].at < sampleClock + n) { auto e = waiting[i].e; e.offset = (int) juce::jmax ((juce::int64) 0, waiting[i].at - sampleClock); soon.push_back (e); }
                else waiting[keep++] = waiting[i];
            }
            waiting.erase (waiting.begin() + (std::ptrdiff_t) keep, waiting.end());
            const double held = beat - engineWait * (bpm / 60.0 / sr);
            synth.process (soon, n, L, R, covered ? 0.0f : 1.0f, beat < 0 ? -1 : juce::jmax (-1.0, held), bpm / 60.0 / sr);
        }
        else synth.process (events, n, L, R, covered ? 0.0f : 1.0f, beat, bpm / 60.0 / sr);
        sampleClock += n;
    }
    else if (engineWas) { synth.silence(); waiting.clear(); }   // 25 Nov: notes left held here came back as a drone when the engine was next used
    engineWas = engineOn;
    // 28 Dec: the keys you play, in the part's own built-in sound, as soon as they arrive
    // it runs while a key sounds and for 8 s after (the room rings on), and costs nothing otherwise
    if (liveKindWas == 1 && ! liveEv.empty()) liveTail = (juce::int64) (sr * 8);
    if (liveSynth.activeVoices() > 0) liveTail = juce::jmax (liveTail, (juce::int64) (sr * 8));
    if (mode != 2 && buffer.getNumChannels() > 0 && liveTail > 0)
    {
        liveSynth.process (liveKindWas == 1 ? liveEv : noLive, n, buffer.getWritePointer (0), buffer.getNumChannels() > 1 ? buffer.getWritePointer (1) : buffer.getWritePointer (0));
        if (liveSynth.activeVoices() == 0) liveTail -= n;
    }

    // your own plug-ins on Semitone's parts (desktop app)
    if (host && buffer.getNumChannels() > 0)
    {
        if (! viaEngine) host->process (events, n, buffer.getWritePointer (0), buffer.getNumChannels() > 1 ? buffer.getWritePointer (1) : nullptr, hostBeat);
        if (! (bouncingNow.load() && bounceDry)) host->processMaster (buffer.getWritePointer (0), buffer.getNumChannels() > 1 ? buffer.getWritePointer (1) : nullptr, n);
        if (! bouncingNow.load()) host->processAudition (buffer.getWritePointer (0), buffer.getNumChannels() > 1 ? buffer.getWritePointer (1) : nullptr, n);
    }

    // the master fader, on everything that leaves Semitone, and the master meter
    if (mode != 2)
    {
        const float to = masterOut.load();
        for (int c = 0; c < buffer.getNumChannels(); ++c) buffer.applyGainRamp (c, 0, n, masterWas, to);
        masterWas = to;
        if (buffer.getNumChannels() > 0)
        {
            const float pl = buffer.getMagnitude (0, 0, n), pr = buffer.getNumChannels() > 1 ? buffer.getMagnitude (1, 0, n) : pl;
            peakL.store (juce::jmax (peakL.load(), pl)); peakR.store (juce::jmax (peakR.load(), pr));
            if (! bouncingNow.load()) spectrum.push (buffer.getReadPointer (0), buffer.getNumChannels() > 1 ? buffer.getReadPointer (1) : nullptr, n);   // the top-bar visualiser
            // loudness for the master card: K-weighted mean square, both sides summed, published every ~100 ms
            for (int c = 0; c < juce::jmin (2, buffer.getNumChannels()); ++c)
            {
                const float* x = buffer.getReadPointer (c);
                for (int i = 0; i < n; ++i) { const float y = kHp.run (kShelf.run (x[i], c), c); kAcc += (double) y * y; }
            }
            kN += n;
            if (kN >= (int) (sr * .1)) { kMs.store ((float) (kAcc / kN)); kAcc = 0; kN = 0; }
        }
    }

    if (listenHi.load() > 0 && ! bouncingNow.load() && buffer.getNumChannels() > 1)
    {
        if (listenLo.load() != listenWasLo || listenHi.load() != listenWasHi)
        {
            listenWasLo = listenLo; listenWasHi = listenHi;
            listenHp.highpass (listenWasLo, .7, sr); listenLp.lowpass (listenWasHi, .7, sr);
        }
        auto* L = buffer.getWritePointer (0); auto* R = buffer.getWritePointer (1);
        for (int i = 0; i < n; ++i) { L[i] = listenLp.run (listenHp.run (L[i], 0), 0); R[i] = listenLp.run (listenHp.run (R[i], 1), 1); }
    }

    uiPlaying = playing; uiPpq = ppq; uiBpm = bpm; uiHostHasTransport = hostTransport;
}

void SemitoneProcessor::setTimelineFromVar (const juce::var& v)
{
    // { length: beats, notes: [start, dur, channel, key, velocity, start, dur, ...] }
    auto tl = std::make_shared<st::Timeline>();
    tl->length = (double) v.getProperty ("length", 0.0);
    songBpm = (double) v.getProperty ("bpm", 0.0);
    engineAll = (bool) v.getProperty ("engineAll", false);
    if (host)
        if (auto* sig = v.getProperty ("sig", juce::var()).getArray())
            if (sig->size() >= 2) host->setMeter ((int) (*sig)[0], (int) (*sig)[1]);
    if (auto* arr = v.getProperty ("notes", juce::var()).getArray())
    {
        const int count = arr->size() / 5;
        tl->notes.reserve ((size_t) count);
        for (int i = 0; i < count; ++i)
        {
            st::Note nt;
            nt.start = (double) (*arr)[i * 5];
            nt.end = nt.start + (double) (*arr)[i * 5 + 1];
            nt.ch = (int) (*arr)[i * 5 + 2];
            if (! st::partCh (nt.ch)) continue;
            nt.key = juce::jlimit (0, 127, (int) (*arr)[i * 5 + 3]);
            nt.vel = juce::jlimit (1, 127, (int) (*arr)[i * 5 + 4]);
            tl->notes.push_back (nt);
        }
    }
    tl->bendRange = (int) v.getProperty ("bendRange", 0);
    tlLength = tl->length;
    tlOffset = (double) v.getProperty ("offset", 0.0);
    if (auto* ev = v.getProperty ("ev", juce::var()).getArray())
    {
        const int count = ev->size() / 4;
        tl->ctls.reserve ((size_t) count);
        for (int i = 0; i < count; ++i)
        {
            st::Ctl c;
            c.at = (double) (*ev)[i * 4];
            const int raw = (int) (*ev)[i * 4 + 1];   // a status byte, or for a part on channel 25-40: channel * 256 + the message type (0x80-0xE0)
            if (raw > 0xFF) { const int ch = raw >> 8; if (! st::partCh (ch)) continue; c.status = (unsigned char) ((raw & 0xF0) | st::nibOf (ch)); c.hi = st::hiOf (ch); }
            else c.status = (unsigned char) juce::jlimit (0x80, 0xEF, raw);
            c.d1 = (unsigned char) juce::jlimit (0, 127, (int) (*ev)[i * 4 + 2]);
            c.d2 = (unsigned char) juce::jlimit (0, 127, (int) (*ev)[i * 4 + 3]);
            tl->ctls.push_back (c);
        }
    }
    tl->sort();
    sequencer.setTimeline (tl);
    setSynthSound (v.getProperty ("sound", juce::var()), *tl);
    const juce::ScopedLock sl (stateLock);
    timelineJson = juce::JSON::toString (v, true);
}

// ---- the native engine's patch: the page sends the settings of every part (nativeSoundInfo in the HTML) ----
static float num (const juce::var& o, const char* key, float fallback)
{
    const auto v = o.getProperty (key, juce::var());
    return v.isVoid() ? fallback : (float) (double) v;
}

static st::Wave waveFrom (const juce::String& t)
{
    if (t == "sine") return st::Wave::sine;
    if (t == "triangle" || t == "tri") return st::Wave::triangle;
    if (t == "square") return st::Wave::square;
    if (t == "pulse") return st::Wave::pulse;
    return st::Wave::saw;
}

template <size_t N>
static void numsInto (const juce::var& o, const char* key, std::array<float, N>& dest)
{
    if (auto* a = o.getProperty (key, juce::var()).getArray())
        for (size_t i = 0; i < N && (int) i < a->size(); ++i) dest[i] = (float) (double) (*a)[(int) i];
}

static st::PartPatch partFrom (const juce::var& o)
{
    st::PartPatch p;
    p.ch = (int) o.getProperty ("ch", 0); if (! st::partCh (p.ch)) p.ch = 0;
    p.vol = num (o, "vol", .2f); p.velRef = juce::jmax (1.0f, num (o, "velRef", 92)); p.level = num (o, "level", 1); p.pan = num (o, "pan", 0);
    const auto kind = o.getProperty ("kind", "voice").toString();
    if (kind == "fm") p.kind = st::Kind::fm;
    else if (kind == "piano" || kind == "pluck")
    {
        p.kind = st::Kind::buffer;
        p.bufRelease = num (o, "rel", .22f); p.holdMin = num (o, "holdMin", 0); p.holdMax = num (o, "holdMax", 0);
        p.velCutoff = kind == "piano";
        const auto id = o.getProperty ("instr", "").toString();
        p.instr = kind == "piano" ? 0 : 1 + (int) (id == "steel" ? st::Pluck::steel : id == "harp" ? st::Pluck::harp : id == "pizz" ? st::Pluck::pizz : id == "bassgtr" ? st::Pluck::bassgtr : id == "upright" ? st::Pluck::upright : st::Pluck::nylon);
    }
    else if (kind == "juno" || kind == "pro" || kind == "prophet")
    {
        p.kind = kind == "juno" ? st::Kind::juno : st::Kind::prophet;
        p.saw = num (o, "saw", 0); p.pulse = num (o, "pulse", 0); p.pw = num (o, "pw", .5f); p.pwm = num (o, "pwm", 0); p.sub = num (o, "sub", 0); p.noise = num (o, "noise", 0);
        p.cut = num (o, "cut", 1000); p.res = num (o, "res", .1f); p.env = num (o, "env", 1); p.kt = num (o, "kt", .5f); p.drift = num (o, "drift", .3f); p.gain = num (o, "gain", 1); p.scoop = num (o, "scoop", 0);
        p.det = num (o, "det", 0); p.pm = num (o, "pm", 0);
        const auto chorus = o.getProperty ("chorus", "").toString();
        p.chorus = chorus == "I" ? 1 : chorus == "II" ? 2 : chorus == "I+II" ? 3 : 0;
        p.bMul = num (o, "bRatio", 1) * std::pow (2.0f, num (o, "bOct", 0));
        p.hpHz = p.kind == st::Kind::juno ? ((bool) o.getProperty ("mono", false) ? 30.0f : 90.0f) : 40.0f;
        numsInto (o, "fe", p.fe); numsInto (o, "ae", p.ae); numsInto (o, "lfo", p.lfo);
        if (auto* a = o.getProperty ("a", juce::var()).getArray()) if (a->size() >= 2)
        { p.aWave = waveFrom ((*a)[0].toString()); p.aGain = (float) (double) (*a)[1]; if (a->size() > 2) p.aPw = (float) (double) (*a)[2]; }
        if (auto* b = o.getProperty ("b", juce::var()).getArray()) if (b->size() >= 2)
        { p.bWave = waveFrom ((*b)[0].toString()); p.bGain = (float) (double) (*b)[1]; if (b->size() > 2) p.bPw = (float) (double) (*b)[2]; }
    }
    else
    {
        p.kind = st::Kind::voice;
        p.wave = waveFrom (o.getProperty ("type", "triangle").toString());
        p.attack = num (o, "attack", .01f); p.release = num (o, "release", .3f); p.cutoff = num (o, "cutoff", 4000); p.decay = num (o, "decay", 0);
        p.unison = num (o, "unison", 0); p.fenv = num (o, "fenv", 0); p.vib = num (o, "vib", 0); p.vibRate = num (o, "vibRate", 5.6f);
        if (auto* ls = o.getProperty ("layers", juce::var()).getArray())
            for (const auto& l : *ls)
                if (auto* a = l.getArray(); a != nullptr && a->size() >= 3 && p.numLayers < (int) p.layers.size())
                    p.layers[(size_t) p.numLayers++] = { (float) (double) (*a)[0], (float) (double) (*a)[2], waveFrom ((*a)[1].toString()) };
    }
    p.stereo = (bool) o.getProperty ("stereo", false);
    return p;
}

void SemitoneProcessor::setSynthSound (const juce::var& sound, const st::Timeline& tl)
{
    std::shared_ptr<st::SynthPatch> t;
    std::vector<std::set<int>> keys;
    if (sound.isObject())   // none for the orchestral view, and for projects saved before this engine existed
    {
        t = std::make_shared<st::SynthPatch>();
        if (auto* parts = sound.getProperty ("parts", juce::var()).getArray())
            for (const auto& o : *parts)
            {
                t->parts.push_back (partFrom (o));
                std::set<int> used;
                for (const auto& n : tl.notes) if (n.ch == t->parts.back().ch) used.insert (n.key);
                keys.push_back (std::move (used));
            }
        const auto d = sound.getProperty ("drums", juce::var());
        if (d.isObject())
        {
            t->drumCh = juce::jlimit (0, 15, (int) d.getProperty ("ch", 9));
            t->drumExt = (bool) d.getProperty ("ext", false);
            t->drumLevel = num (d, "level", 1); t->drumPan = num (d, "pan", 0);
            const auto k = d.getProperty ("kit", juce::var());
            t->kit.lp = num (k, "lp", 16000); t->kit.clap = num (k, "clap", .22f);
            numsInto (k, "kick", t->kit.kick); numsInto (k, "snare", t->kit.snare); numsInto (k, "hat", t->kit.hat);
            numsInto (k, "open", t->kit.open); numsInto (k, "rim", t->kit.rim); numsInto (k, "crash", t->kit.crash); numsInto (k, "tom", t->kit.tom);
        }
        t->bendRange = (float) juce::jlimit (1, 48, tl.bendRange > 0 ? tl.bendRange : 12);
        if (auto* ducks = sound.getProperty ("duck", juce::var()).getArray())
            for (const auto& o : *ducks)
            {
                st::Duck k;
                k.ch = (int) o.getProperty ("ch", 0); if (! st::partCh (k.ch)) continue;
                k.depth = num (o, "depth", .6f); k.release = num (o, "rel", .2f);
                if (auto* b = o.getProperty ("beats", juce::var()).getArray())
                    for (const auto& x : *b) k.beats.push_back ((double) x);
                t->ducks.push_back (std::move (k));
            }
        if (auto* lanes = sound.getProperty ("lanes", juce::var()).getArray())
            for (const auto& o : *lanes)
            {
                st::Lane k;
                k.ch = (int) o.getProperty ("ch", -1); k.pan = (bool) o.getProperty ("pan", false);
                if (auto* p = o.getProperty ("pts", juce::var()).getArray())
                    for (int i = 0; i + 1 < p->size(); i += 2) k.pts.push_back ({ (double) (*p)[i], (float) (double) (*p)[i + 1] });
                t->lanes.push_back (std::move (k));
            }
        if (auto* fx = sound.getProperty ("fx", juce::var()).getArray())
        {
            t->fxList = std::make_shared<std::vector<st::FxDesc>>();
            for (const auto& o : *fx)
            {
                st::FxDesc d;
                d.ch = (int) o.getProperty ("ch", 0); d.slot = (int) o.getProperty ("slot", 0);
                d.type = o.getProperty ("type", "").toString().toStdString(); d.style = o.getProperty ("style", "").toString().toStdString();
                if (auto* obj = o.getProperty ("p", juce::var()).getDynamicObject())
                    for (const auto& kv : obj->getProperties()) if (kv.value.isDouble() || kv.value.isInt() || kv.value.isInt64()) d.p[kv.name.toString().toStdString()] = (float) (double) kv.value;
                t->fxList->push_back (std::move (d));
            }
        }
        if (auto* list = sound.getProperty ("trans", juce::var()).getArray())
        {
            t->trans = std::make_shared<std::vector<st::TransEv>>();
            for (const auto& o : *list)
            {
                st::TransEv e;
                const auto k = o.getProperty ("k", "").toString();
                e.kind = k == "riser" ? st::TransEv::riser : k == "impact" ? st::TransEv::impact : k == "sweep" ? st::TransEv::sweep : k == "snare" ? st::TransEv::snare : st::TransEv::noise;
                e.at = (double) o.getProperty ("at", 0.0); e.dur = num (o, "dur", 1); e.f0 = num (o, "f0", 1000); e.f1 = num (o, "f1", 1000); e.g0 = num (o, "g0", .1f); e.g1 = num (o, "g1", .1f); e.q = num (o, "q", 1);
                const auto fl = o.getProperty ("filter", "bandpass").toString();
                e.filter = fl == "highpass" ? 1 : fl == "lowpass" ? 2 : 0;
                t->trans->push_back (e);
            }
            std::stable_sort (t->trans->begin(), t->trans->end(), [] (const st::TransEv& a, const st::TransEv& b) { return a.at < b.at; });
            t->transLevel = num (sound, "transLevel", 1);
            t->transPan = num (sound, "transPan", 0);
            { const int c = (int) num (sound, "transCh", -1); t->transCh = st::partCh (c) && c != 9 ? c : -1; }
            if (t->trans->empty()) t->trans.reset();
        }
        if (auto* list = sound.getProperty ("takes", juce::var()).getArray())
        {
            t->takes = std::make_shared<std::vector<st::TakeSeg>>();
            t->takeFiles.clear();
            for (const auto& o : *list)
            {
                st::TakeSeg g; g.beat = (double) o.getProperty ("beat", 0.0); g.end = g.beat + (double) o.getProperty ("beats", 0.0); g.start = (double) o.getProperty ("start", 0.0);
                g.ch = (int) o.getProperty ("ch", 15); if (! st::partCh (g.ch)) g.ch = 15;
                g.fi = std::max (0.0, (double) o.getProperty ("fi", 0.0)); g.fo = std::max (0.0, (double) o.getProperty ("fo", 0.0)); g.g = (float) juce::jlimit (0.0, 4.0, (double) o.getProperty ("g", 1.0));
                t->takes->push_back (g); t->takeFiles.push_back (o.getProperty ("file", "").toString().toStdString());
            }
            if (t->takes->empty()) t->takes.reset();
        }
        takeGain = num (sound, "takeLevel", 1);
        // audio tracks: [{ch, level, pan}]; mono: channels summed to mono
        if (auto* list = sound.getProperty ("takeCh", juce::var()).getArray())
            for (const auto& o : *list)
            {
                const int c = (int) o.getProperty ("ch", -1);
                if (! st::partCh (c)) continue;
                t->takeChLevel[(size_t) c] = num (o, "level", 1); t->takeChPan[(size_t) c] = num (o, "pan", 0);
            }
        t->monoMask = 0;
        if (auto* list = sound.getProperty ("mono", juce::var()).getArray())
            for (const auto& o : *list) { const int c = (int) o; if (st::partCh (c) || c == st::kMaster) t->monoMask |= st::chBit (c); }
        // routing: buses and returns (FX channels 17 and up), where each part goes and what it sends
        {
            const auto rt = sound.getProperty ("route", juce::var());
            if (auto* bl = rt.getProperty ("buses", juce::var()).getArray())
                for (const auto& o : *bl)
                {
                    if (t->rbus.size() >= (size_t) st::FxBank::buses) break;
                    st::SynthPatch::RouteBus b; b.level = num (o, "level", 1); b.pan = num (o, "pan", 0); b.mono = (int) o.getProperty ("mono", 0) != 0;
                    t->rbus.push_back (b);
                }
            const int nb = (int) t->rbus.size();
            if (auto* cl = rt.getProperty ("ch", juce::var()).getArray())
                for (const auto& o : *cl)
                {
                    const int c = (int) o.getProperty ("ch", -1);
                    if (! st::partCh (c)) continue;
                    const int out = (int) o.getProperty ("out", -1);
                    t->rOut[(size_t) c] = (int8_t) (out >= 0 && out < nb ? out : -1);
                    bool any = t->rOut[(size_t) c] >= 0;
                    if (auto* sl = o.getProperty ("sends", juce::var()).getArray())
                        for (const auto& x : *sl)
                        {
                            const int b = (int) x.getProperty ("b", -1);
                            if (b < 0 || b >= nb) continue;
                            t->rSend[(size_t) c][(size_t) b] = juce::jlimit (0.0f, 4.0f, num (x, "g", 0));
                            if ((int) x.getProperty ("pre", 0) != 0) t->rPre[(size_t) c] |= (uint8_t) (1u << b);
                            any = any || t->rSend[(size_t) c][(size_t) b] > 0;
                        }
                    if (any && nb > 0) t->routeMask |= st::chBit (c);
                }
        }
        std::vector<st::Lane> macroLanes;   // applied after every other lane, so FL's macro wins over the song's own line
        if (auto* macs = sound.getProperty ("macros", juce::var()).getArray())
            for (const auto& m : *macs)
            {
                const int mi = (int) m.getProperty ("i", -1);
                if (mi < 0 || mi > 7) continue;
                if (auto* ctl = m.getProperty ("ctl", juce::var()).getArray())
                    for (const auto& o : *ctl)
                    {
                        st::Lane k;
                        k.macro = mi; k.ch = (int) o.getProperty ("ch", -1); k.pan = (bool) o.getProperty ("pan", false);
                        const int slot = (int) o.getProperty ("slot", -1);
                        if (slot >= 0) { k.fxSlot = slot; k.fxName = o.getProperty ("k", "").toString().toStdString(); }
                        if (auto* tab = o.getProperty ("tab", juce::var()).getArray())
                            for (int j = 0; j < 17 && j < tab->size(); ++j) k.tab[(size_t) j] = (float) (double) (*tab)[j];
                        macroLanes.push_back (std::move (k));
                    }
            }
        if (auto* lanes = sound.getProperty ("fxLanes", juce::var()).getArray())
            for (const auto& o : *lanes)
            {
                st::Lane k;
                k.ch = (int) o.getProperty ("ch", -1); k.fxSlot = (int) o.getProperty ("slot", 0); k.fxName = o.getProperty ("k", "").toString().toStdString();
                if (auto* p = o.getProperty ("pts", juce::var()).getArray())
                    for (int i = 0; i + 1 < p->size(); i += 2) k.pts.push_back ({ (double) (*p)[i], (float) (double) (*p)[i + 1] });
                t->lanes.push_back (std::move (k));
            }
        for (auto& k : macroLanes) t->lanes.push_back (std::move (k));
        if (host)
        {
            auto list = std::make_shared<std::vector<st::Lane>>();
            if (auto* pl = sound.getProperty ("plugLanes", juce::var()).getArray())
                for (const auto& o : *pl)
                {
                    st::Lane k;
                    k.ch = (int) o.getProperty ("ch", 0); k.fxParam = (int) o.getProperty ("i", -1);
                    if (auto* p = o.getProperty ("pts", juce::var()).getArray())
                        for (int i = 0; i + 1 < p->size(); i += 2) k.pts.push_back ({ (double) (*p)[i], (float) (double) (*p)[i + 1] });
                    list->push_back (std::move (k));
                }
            host->setLanes (list);
        }
        st::ChMask mute = 0;
        if (auto* m = sound.getProperty ("midiMute", juce::var()).getArray())
            for (const auto& c : *m) if (st::partCh ((int) c)) mute |= st::chBit ((int) c);
        midiMute = mute;
        if (auto* e = sound.getProperty ("hostMix", juce::var()).getArray())
            for (const auto& o : *e)
            {
                const int ch = (int) o.getProperty ("ch", 0);
                if (! st::partCh (ch)) continue;
                t->extLevel[(size_t) ch] = num (o, "level", 1); t->extPan[(size_t) ch] = num (o, "pan", 0); t->hasExt = true;
            }
        const auto r = sound.getProperty ("room", juce::var());
        if (r.isObject())
        {
            t->roomMix = num (r, "mix", 0);
            // the page's room rings as (1 - x)^decay across its length: this is where that reaches -60 dB
            t->roomT60 = num (r, "len", 1) * (1 - std::pow (10.0f, -3 / juce::jmax (.1f, num (r, "decay", 3))));
        }
        const auto pl = sound.getProperty ("polish", juce::var());
        if (pl.isObject())
        {
            auto& q = t->polish;
            q.on = true; q.hp = num (pl, "hp", 28); q.thr = num (pl, "thr", -18); q.ratio = num (pl, "ratio", 2); q.att = num (pl, "att", .03f); q.rel = num (pl, "rel", .25f);
            q.shelfLo = num (pl, "shelfLo", 0); q.shelfHi = num (pl, "shelfHi", 0); q.make = num (pl, "make", 1); q.lim = num (pl, "lim", -2); q.drive = num (pl, "drive", .8f);
        }
    }
    {
        const juce::ScopedLock sl (synthLock);
        synthTemplate = t;
        synthKeys = std::move (keys);
    }
    buildSynthPatch();
}

// Renders the piano and plucked notes the song needs (once each), away from the audio thread, then swaps the patch in.
void SemitoneProcessor::buildSynthPatch()
{
    const int gen = ++synthGen;
    const double rate = sr;
    ++builds;
    synthPool.addJob ([this, gen, rate]
    {
        struct Done { std::atomic<int>& n; ~Done() { --n; } } done { builds };
        std::shared_ptr<const st::SynthPatch> tmpl;
        std::vector<std::set<int>> keys;
        {
            const juce::ScopedLock sl (synthLock);
            tmpl = synthTemplate;
            keys = synthKeys;
        }
        // 28 Dec: the part you play live gets every key from C2 to C7, not only the ones the song uses
        const int liveWant = liveKind.load() == 1 ? liveCh.load() : -1;
        if (tmpl && liveWant >= 0)
            for (size_t i = 0; i < tmpl->parts.size() && i < keys.size(); ++i)
                if (tmpl->parts[i].ch == liveWant) for (int k = 36; k <= 96; ++k) keys[i].insert (k);
        std::shared_ptr<st::SynthPatch> built;
        if (tmpl != nullptr)
        {
            built = std::make_shared<st::SynthPatch> (*tmpl);
            built->buffers.resize (built->parts.size());
            if (built->takes)
            {
                auto segs = std::make_shared<std::vector<st::TakeSeg>> (*built->takes);
                for (size_t i = 0; i < segs->size() && i < built->takeFiles.size(); ++i)
                {
                    const auto& name = built->takeFiles[i];
                    auto& slot = takeCache[name];
                    if (slot == nullptr) slot = st::readTake (st::files::takesFolder().getChildFile (juce::String (name)).getFullPathName().toStdString());
                    (*segs)[i].audio = slot;
                }
                built->takes = segs;
            }
            if (built->fxList)
            {
                // Jamie, 11 Nov: moving any control while playing cut the sound in and out, because every change rebuilt every effect
                // (tails, compressor envelopes and filter memory gone). Now the running effects stay: unchanged ones as they are, changed
                // ones take their new settings in place on the audio thread (fxTune). Only adding, removing or moving an effect, or a
                // setting that can't change live, builds a new set.
                bool reuse = lastFx != nullptr && lastFxList != nullptr && lastFxRate == rate && lastFxList->size() == built->fxList->size(), changed = false;
                if (reuse)
                    for (size_t i = 0; i < built->fxList->size(); ++i)
                    {
                        const auto& was = (*lastFxList)[i]; const auto& now = (*built->fxList)[i];
                        if (st::sameFxDesc (was, now)) continue;
                        if (! st::fxRetunable (was, now, rate)) { reuse = false; break; }
                        changed = true;
                    }
                if (reuse) { built->fx = lastFx; built->fxTune = built->fxList; (void) changed; }   // always: a patch the audio thread skipped may have carried changes
                else built->fx = st::makeFxBank (*built->fxList, rate);
                lastFxList = built->fxList; lastFx = built->fx; lastFxRate = rate;
                for (auto& k : built->lanes)
                    if (k.fxSlot >= 0)
                        if (auto* f = built->fx->at (k.ch < 0 ? st::FxBank::master : k.ch, k.fxSlot)) k.fxParam = f->param (k.fxName);
                built->lanes.erase (std::remove_if (built->lanes.begin(), built->lanes.end(), [] (const st::Lane& k) { return k.fxSlot >= 0 && k.fxParam < 0; }), built->lanes.end());
            }
            for (size_t i = 0; i < built->parts.size(); ++i)
            {
                auto& nb = built->buffers[i];
                nb.fill (nullptr);
                const auto& p = built->parts[i];
                if (p.instr < 0 || i >= keys.size()) continue;
                for (int key : keys[i])
                {
                    if (synthGen.load() != gen) return;   // a newer song arrived: don't finish this one
                    const auto id = ((juce::int64) (int) rate << 16) | ((juce::int64) p.instr << 8) | key;
                    auto& slot = noteCache[id];
                    if (slot == nullptr)
                        slot = std::make_unique<st::NoteBuffer> (p.instr == 0 ? st::renderPianoNote (key, rate) : st::renderPluckNote (key, rate, (st::Pluck) (p.instr - 1)));
                    nb[(size_t) key] = slot.get();
                }
            }
        }
        // the audio thread may still hold the previous patch: keep it a little while
        const auto now = juce::Time::getMillisecondCounter();
        if (patchNow != nullptr) retiredPatches.push_back ({ patchNow, now });
        retiredPatches.erase (std::remove_if (retiredPatches.begin(), retiredPatches.end(), [now] (const auto& r) { return now - r.second > 5000; }), retiredPatches.end());
        patchNow = built;
        synth.setPatch (patchNow);
        liveSynth.setPatch (patchNow);
        liveReady = liveWant;
    });
}

// The second pass of an export: the rendered numbers (stereo float, interleaved, `frames` long) into the WAV,
// turned up and/or at another sample rate. `stop` says the export was cancelled.
static bool finishWav (const juce::File& raw, const juce::File& file, juce::int64 frames, float peak, double inRate, double outRate, int bits, bool norm,
                       const std::function<void (float)>& progress, const std::function<bool()>& stop)
{
    juce::FileInputStream in (raw);
    if (in.failedToOpen()) return false;
    std::unique_ptr<juce::FileOutputStream> os (file.createOutputStream());
    if (os == nullptr) return false;
    juce::WavAudioFormat wav;
    std::unique_ptr<juce::AudioFormatWriter> w (wav.createWriterFor (os.get(), outRate, 2, bits, {}, 0));
    if (w == nullptr) return false;
    os.release();   // the writer owns the stream now
    const float gain = norm && peak > 1.0e-6f ? juce::Decibels::decibelsToGain (-0.3f) / peak : 1.0f;
    const double ratio = inRate / outRate;   // input frames per output frame
    const bool resample = std::abs (ratio - 1.0) > 1.0e-9;
    const int chunk = 8192, outCap = (int) std::ceil (chunk / ratio) + 16;
    juce::AudioBuffer<float> ib (2, chunk + 16), ob (2, juce::jmax (outCap, chunk + 16));
    std::vector<float> inter ((size_t) chunk * 2);
    juce::LagrangeInterpolator li[2];
    // to a lower rate: an 8th-order low-pass (four Butterworth stages) under the new rate's top first, so nothing above it folds back down
    const bool down = resample && outRate < inRate;
    juce::IIRFilter aa[2][4];
    if (down)
    {
        const double qs[4] { 0.50980, 0.60134, 0.89998, 2.56292 };
        for (int k = 0; k < 4; ++k)
        {
            const auto c = juce::IIRCoefficients::makeLowPass (inRate, juce::jmin (outRate * 0.45, inRate * 0.45), qs[k]);
            aa[0][k].setCoefficients (c);
            aa[1][k].setCoefficients (c);
        }
    }
    auto filter = [&] (int from, int n)
    {
        if (! down || n <= 0) return;
        for (int c = 0; c < 2; ++c)
            for (int k = 0; k < 4; ++k) aa[c][k].processSamples (ib.getWritePointer (c, from), n);
    };
    // the interpolator answers two input samples late: drop that much at the start, and run on past the end to make it up
    juce::int64 drop = resample ? (juce::int64) std::llround (2.0 / ratio) : 0;
    const juce::int64 want = resample ? (juce::int64) std::llround ((double) frames / ratio) : frames;
    juce::int64 read = 0, done = 0;
    int have = 0;
    bool ok = true;
    while (ok && done < want)
    {
        if (stop()) return false;
        if (read < frames)
        {
            const int n = (int) juce::jmin ((juce::int64) (chunk - have), frames - read);
            if (n > 0)
            {
                const int bytes = n * 2 * (int) sizeof (float);
                if (in.read (inter.data(), bytes) != bytes) return false;
                float* l = ib.getWritePointer (0, have); float* r = ib.getWritePointer (1, have);
                for (int i = 0; i < n; ++i) { l[i] = inter[(size_t) (2 * i)]; r[i] = inter[(size_t) (2 * i + 1)]; }
                filter (have, n);
                have += n; read += n;
            }
        }
        else if (have < chunk)
        {
            const int z = chunk - have;   // past the end: silence, so the last samples come out
            juce::FloatVectorOperations::clear (ib.getWritePointer (0, have), z);
            juce::FloatVectorOperations::clear (ib.getWritePointer (1, have), z);
            filter (have, z);   // the filter's own ringing carries on into the silence
            have += z;
        }
        int outN = 0, used = 0;
        if (resample)
        {
            outN = (int) juce::jmin ((double) (outCap - 8), std::floor ((have - 6) / ratio));
            if (outN <= 0) continue;   // needs more input first
            used = li[0].process (ratio, ib.getReadPointer (0), ob.getWritePointer (0), outN);
            li[1].process (ratio, ib.getReadPointer (1), ob.getWritePointer (1), outN);
        }
        else
        {
            outN = used = have;
            for (int c = 0; c < 2; ++c) ob.copyFrom (c, 0, ib, c, 0, have);
        }
        const int start = (int) juce::jmin ((juce::int64) outN, drop);
        drop -= start;
        const int count = (int) juce::jmin ((juce::int64) (outN - start), want - done);
        if (count > 0)
        {
            if (gain != 1.0f) ob.applyGain (start, count, gain);
            ok = w->writeFromAudioSampleBuffer (ob, start, count);
            done += count;
        }
        for (int c = 0; c < 2; ++c) std::memmove (ib.getWritePointer (c), ib.getReadPointer (c) + used, (size_t) (have - used) * sizeof (float));
        have -= used;
        if (progress) progress (.9f + .1f * (float) ((double) done / (double) juce::jmax ((juce::int64) 1, want)));
    }
    w.reset();
    return ok && done >= want;
}

// Export audio with your plug-ins: runs the same mix as playback, as fast as the computer can, into a WAV.
// 5 Dec: any stretch of beats, some channels alone (stems), with or without the master chain, at a chosen bit depth and sample rate.
// A failed or cancelled export leaves no file behind.
bool SemitoneProcessor::bounce (const juce::File& file, const BounceJob& job, std::function<void (float)> progress)
{
    const double from = juce::jmax (0.0, job.from), to = job.to;
    bouncePeak = 0.0f;
    if (! host || to <= from || job.bpm <= 0) return false;
    file.getParentDirectory().createDirectory();
    const double outRate = job.rate >= 8000 ? job.rate : sr;
    const int bits = job.bits == 16 ? 16 : 24;
    // straight into the WAV, or first into a plain list of numbers beside it when it must be turned up or change sample rate
    const bool twoPass = job.norm || std::abs (outRate - sr) > .5;
    const auto raw = file.getSiblingFile (file.getFileNameWithoutExtension() + " (rendering).tmp");
    std::unique_ptr<juce::AudioFormatWriter> w;
    std::unique_ptr<juce::FileOutputStream> rawOut;
    if (twoPass)
    {
        raw.deleteFile();
        rawOut = raw.createOutputStream();
        if (rawOut == nullptr) return false;
    }
    else
    {
        auto* stream = file.createOutputStream().release();
        if (stream == nullptr) return false;
        juce::WavAudioFormat wav;
        w.reset (wav.createWriterFor (stream, sr, 2, bits, {}, 0));
        if (w == nullptr) { delete stream; file.deleteFile(); return false; }
    }
    auto stop = [this] { return abortBounce.load() || userCancel.load(); };
    // seconds from beat a to beat b, through the tempo marks
    auto secondsOf = [&job] (double a, double b)
    {
        double s = 0, at = a, bpm = job.bpm;
        size_t m = 0;
        while (m < job.tempo.size() && job.tempo[m].first <= a) bpm = job.tempo[m++].second;
        while (at < b)
        {
            const double next = m < job.tempo.size() ? juce::jmax (at, juce::jmin (b, job.tempo[m].first)) : b;
            s += (next - at) * 60.0 / juce::jmax (1.0, bpm);
            at = next;
            if (m < job.tempo.size() && job.tempo[m].first <= at) bpm = job.tempo[m++].second;
        }
        return s;
    };

    std::unique_lock<std::mutex> g (renderLock);
    pendingSr = 0;
    const int bs = juce::jmax (64, juce::jmin (512, blockNow));
    suspendProcessing (true);
    bouncingNow = true;
    bounceDry = job.dry;
    host->setOffline (true);
    juce::AudioBuffer<float> buf (2, bs);
    juce::MidiBuffer midi;
    setStandaloneTransport (false, 0, job.bpm);
    synth.soloMask = job.solo;
    synth.dryMaster = job.dry;
    synth.preMaster = job.pre;
    // whatever playback or the last file left ringing (the room, echoes, a plug-in's reverb) dies away first, unheard
    synth.silence();
    waiting.clear();
    for (int i = 0, quiet = 0; i < (int) (sr * 10) / bs; ++i)
    {
        buf.clear();
        processBlock (buf, midi);
        quiet = buf.getMagnitude (0, bs) < 1.0e-5f ? quiet + bs : 0;
        if (i >= 8 && quiet >= (int) (sr * .3)) break;
    }
    double startBpm = job.bpm;
    size_t mark = 0;
    while (mark < job.tempo.size() && job.tempo[mark].first <= from) startBpm = job.tempo[mark++].second;
    setStandaloneTransport (true, from, startBpm, true, to);
    int skip = host->latencySamples();
    const int late = skip;
    double at = from;
    bool ok = true;
    const bool fixedTail = job.tail >= 0;
    const juce::int64 want = fixedTail ? (juce::int64) std::llround ((secondsOf (from, to) + job.tail) * sr) : -1;   // frames, so stems line up
    // 25 Nov: until it has been quiet for a second and a half, up to 12 seconds (then a short fade). It was always 3, which cut long reverbs.
    int left = (int) (sr * 12) + late, quiet = 0;
    const int fade = fixedTail ? (int) juce::jmin (sr * .25, job.tail * sr) : (int) (sr * .25);
    juce::int64 written = 0;
    float peak = 0;
    std::vector<float> inter (twoPass ? (size_t) bs * 2 : 0);
    while (ok && ! stop() && (fixedTail ? written < want : (at < to || left > 0)))
    {
        const bool tail = at >= to;
        if (tail && ! fixedTail) left -= bs;
        while (mark < job.tempo.size() && job.tempo[mark].first <= at) { stBpm = job.tempo[mark].second; ++mark; }
        buf.clear();
        processBlock (buf, midi);
        at += bs * (stBpm.load() / 60.0) / sr;
        if (tail && ! fixedTail)
        {
            quiet = juce::jmax (buf.getMagnitude (0, 0, bs), buf.getMagnitude (1, 0, bs)) < 1.0e-4f ? quiet + bs : 0;
            if (quiet > (int) (sr * 1.5) + late) left = 0;
            else if (left < fade) buf.applyGainRamp (0, bs, juce::jlimit (0.0f, 1.0f, (float) (left + bs) / (float) fade), juce::jlimit (0.0f, 1.0f, (float) left / (float) fade));
        }
        const int drop = juce::jmin (skip, bs);
        skip -= drop;
        int count = bs - drop;
        if (fixedTail) count = (int) juce::jmin ((juce::int64) count, want - written);
        if (count > 0)
        {
            float* l = buf.getWritePointer (0) + drop;
            float* r = buf.getWritePointer (1) + drop;
            if (fixedTail && fade > 0)
                for (int i = 0; i < count; ++i)
                {
                    const juce::int64 k = want - (written + i);   // frames left, counting this one
                    if (k < fade) { const float gn = (float) k / (float) fade; l[i] *= gn; r[i] *= gn; }
                }
            for (int i = 0; i < count; ++i) peak = juce::jmax (peak, std::abs (l[i]), std::abs (r[i]));
            if (twoPass)
            {
                for (int i = 0; i < count; ++i) { inter[(size_t) (2 * i)] = l[i]; inter[(size_t) (2 * i + 1)] = r[i]; }
                ok = rawOut->write (inter.data(), (size_t) count * 2 * sizeof (float));
            }
            else
            {
                const float* ch[2] { l, r };
                ok = w->writeFromFloatArrays (ch, 2, count);
            }
            written += count;
        }
        if (progress)
        {
            const double f = fixedTail ? (double) written / (double) juce::jmax ((juce::int64) 1, want) : (at - from) / (to - from);
            if (fixedTail || at < to) progress ((float) juce::jlimit (0.0, 1.0, f) * (twoPass ? .9f : 1.0f));
        }
    }
    const bool cancelled = stop();
    bouncePeak = peak;
    w.reset();
    if (rawOut != nullptr) { rawOut->flush(); ok = ok && ! rawOut->getStatus().failed(); rawOut.reset(); }
    synth.soloMask = 0;
    synth.dryMaster = false;
    synth.preMaster = false;
    bounceDry = false;
    setStandaloneTransport (false, 0, job.bpm);
    host->setOffline (false);
    g.unlock();
    const double psr = pendingSr; const int pblock = pendingBlock;
    bouncingNow = false;
    // a device change that came during the export: plug-ins must be prepared on the message thread (from here it could lock the app up)
    if (psr > 0 && ! abortBounce.load())
        juce::MessageManager::callAsync ([this, here = alive, psr, pblock] { if (! here->load()) return; prepareToPlay (psr, pblock); suspendProcessing (false); });
    else suspendProcessing (false);
    if (ok && ! cancelled && twoPass) ok = finishWav (raw, file, written, peak, sr, outRate, bits, job.norm, progress, stop);
    raw.deleteFile();
    if (! ok || cancelled || stop()) { file.deleteFile(); return false; }
    return true;
}

void SemitoneProcessor::setStandaloneTransport (bool play, double startBeat, double bpm, bool once, double end)
{
    if (bpm > 0) stBpm = bpm;
    if (play) sequencer.setOnce (once && end > 0 && isStandalone() ? end : 0.0);
    if (play) { stStartRequest = juce::jmax (0.0, startBeat); sequencer.chaseOnNextBlock(); }
    stPlaying = play;
}

// 25 Nov (Jamie: "ensure plugin states are saved with the project"). The page asks each plug-in for its sound every few seconds and before a save;
// a knob turned just before closing would miss that. Only the text of each saved sound is swapped, so nothing else in the song can change.
void SemitoneProcessor::refreshHostStates()
{
    if (! isStandalone() || host == nullptr) return;
    const auto json = getProjectState();
    const auto v = juce::JSON::parse (json);
    const auto song = v.getProperty ("song", {}), map = v.getProperty ("hostMap", {});
    if (! song.isObject() || ! map.isObject()) return;
    std::string text = json.toStdString();
    bool changed = false;
    // "key":"old" -> "key":"new" once. Both sounds are base64, so there is nothing to escape; sounds inside saved versions are escaped text and can't match.
    auto swap = [&] (const juce::String& before, const juce::String& was, const juce::String& after, const juce::String& now)
    {
        if (was.isEmpty() || now.isEmpty() || was == now) return false;
        const auto find = (before + was + after).toStdString();
        const auto at = text.find (find);
        if (at == std::string::npos) return false;
        text.replace (at, find.size(), (before + now + after).toStdString());
        return changed = true;
    };
    const auto states = song.getProperty ("hostState", {});
    if (auto* parts = map.getProperty ("parts", {}).getDynamicObject())
        for (const auto& q : parts->getProperties())
        {
            const int ch = (int) q.value.getProperty ("ch", -1);
            if (host->loadedId (ch) != q.value.getProperty ("id", "").toString()) continue;
            swap ("\"" + q.name.toString() + "\":\"", states.getProperty (q.name, "").toString(), "\"", host->stateB64 (ch));
        }
    if (auto* fx = map.getProperty ("fx", {}).getArray())
        for (const auto& e : *fx)
        {
            const int t = (int) e.getProperty ("t", -1), slot = (int) e.getProperty ("slot", -1);
            const auto u = e.getProperty ("u", "").toString(), id = e.getProperty ("id", "").toString();
            if (u.isEmpty() || host->loadedFxId (t, slot) != id) continue;
            juce::String was;
            if (auto* byPart = song.getProperty ("hostFx", {}).getDynamicObject())
                for (const auto& k : byPart->getProperties())
                    if (auto* list = k.value.getArray())
                        for (const auto& x : *list) if (x.getProperty ("u", "").toString() == u) was = x.getProperty ("state", "").toString();
            const auto now = host->fxState (t, slot);
            if (! swap ("\"u\":\"" + u + "\",\"state\":\"", was, "\"", now)) swap ("\"state\":\"", was, "\",\"u\":\"" + u + "\"", now);
        }
    if (! changed) return;
    const auto out = juce::String::fromUTF8 (text.data(), (int) text.size());
    if (st::files::isSong (out)) setProjectState (out);   // the caller writes the autosave, changed or not
}

bool SemitoneProcessor::writeAutosave (bool closing)
{
    if (! isStandalone()) return true;
    const auto json = getProjectState();
    if (json.isEmpty() || json == lastAutosaved) return true;
    const auto now = juce::jmax ((juce::uint32) 1, juce::Time::getMillisecondCounter());
    if (! closing && autosaveFailedAt != 0 && now - autosaveFailedAt < 30000) return false;
    // 25 Nov: the song as it was when this session began is kept as the previous autosave
    if (! autosaveRotated)
    {
        const auto was = st::files::autosaveFile().loadFileAsString();
        autosaveRotated = ! st::files::isSong (was) || st::files::writeSafely (st::files::previousFile(), was);
    }
    if (! st::files::writeSafely (st::files::autosaveFile(), json)) { autosaveFailedAt = now; return false; }
    autosaveFailedAt = 0;
    lastAutosaved = json;
    return true;
}

void SemitoneProcessor::getStateInformation (juce::MemoryBlock& dest)
{
    // The whole Semitone song is saved inside the DAW project.
    juce::ValueTree t ("SemitoneState");
    { const juce::ScopedLock sl (stateLock); t.setProperty ("project", projectJson, nullptr); t.setProperty ("timeline", timelineJson, nullptr); t.setProperty ("songFile", songFile, nullptr); }
    t.setProperty ("soundMode", soundMode.load(), nullptr);
    t.setProperty ("audioLayout", juce::JSON::toString (audioLayout, true), nullptr);
    // 25 Nov: the host's Macro 1-8, and which of them it has taken over, so a project opens with them as they were
    juce::StringArray macros;
    for (int i = 0; i < 8; ++i) macros.add (juce::String (macroVal[(size_t) i].load(), 6) + (macroTouched[(size_t) i].load() ? "t" : ""));
    t.setProperty ("macros", macros.joinIntoString (" "), nullptr);
    t.setProperty ("version", 1, nullptr);
    juce::MemoryOutputStream mo (dest, false);
    t.writeToStream (mo);
}

void SemitoneProcessor::setStateInformation (const void* data, int size)
{
    auto t = juce::ValueTree::readFromData (data, (size_t) size);
    if (! t.isValid()) return;
    juce::String tl;
    {
        const juce::ScopedLock sl (stateLock);
        // the standalone app's autosave is always newer than the state saved when it last quit
        if (! (isStandalone() && projectJson.isNotEmpty()))
        {
            const auto song = t.getProperty ("project").toString();
            if (song != projectJson) ++loads;      // an open window shows it (SemitoneEditor::timerCallback)
            projectJson = song;
            if (song.isNotEmpty()) restored = "project";
        }
        tl = t.getProperty ("timeline").toString();
        if (t.hasProperty ("songFile")) songFile = t.getProperty ("songFile").toString();
    }
    if (tl.isNotEmpty()) setTimelineFromVar (juce::JSON::parse (tl)); // plays even before the window is opened
    const auto macros = juce::StringArray::fromTokens (t.getProperty ("macros").toString(), " ", "");
    for (int i = 0; i < juce::jmin (8, macros.size()); ++i)
    {
        const bool on = macros[i].endsWithChar ('t');
        const float value = juce::jlimit (0.0f, 1.0f, macros[i].getFloatValue());
        if (auto* p = macroParams[(size_t) i]) static_cast<juce::AudioProcessorParameter*> (p)->setValueNotifyingHost (value);
        macroVal[(size_t) i] = value; macroTouched[(size_t) i] = on;
    }
    if (t.hasProperty ("soundMode")) setSoundMode ((int) t.getProperty ("soundMode"));
    if (t.hasProperty ("audioLayout")) setAudioLayout (juce::JSON::parse (t.getProperty ("audioLayout").toString())); // sound from the clip cache
}

// ---- Semitone's own sounds ----
// Clips are cached on disk by id (a hash of everything that shapes the section's sound),
// so a reopened DAW project plays at once, without opening the Semitone window.
static juce::File clipCacheDir()
{
    auto d = st::files::appData().getChildFile ("AudioCache");
    d.createDirectory();
    return d;
}

static juce::String safeId (const juce::String& id) { return id.retainCharacters ("0123456789abcdefABCDEF-_").substring (0, 40); }

std::shared_ptr<st::Clip> SemitoneProcessor::loadCachedClip (const juce::String& id)
{
    const auto f = clipCacheDir().getChildFile (safeId (id) + ".stclip");
    juce::FileInputStream in (f);
    if (! in.openedOk() || in.readInt() != 0x53544331) return nullptr; // "STC1"
    auto c = std::make_shared<st::Clip>();
    c->sr = in.readInt(); c->frames = in.readInt();
    const int nm = in.readInt();
    if (c->sr < 8000 || c->sr > 384000 || c->frames < 2 || c->frames > 384000 * 900 || nm < 0 || nm > 100000) return nullptr;
    for (int i = 0; i < nm; ++i) { c->mb.push_back (in.readDouble()); c->ms.push_back (in.readDouble()); }
    c->pcm.resize ((size_t) c->frames * 2);
    const auto bytes = (int) (c->pcm.size() * sizeof (int16_t));
    if (in.read (c->pcm.data(), bytes) != bytes) return nullptr;
    f.setLastAccessTime (juce::Time::getCurrentTime());
    return c;
}

static void saveCachedClip (const juce::String& id, const st::Clip& c)
{
    const auto f = clipCacheDir().getChildFile (safeId (id) + ".stclip");
    juce::TemporaryFile tmp (f);
    {
        juce::FileOutputStream out (tmp.getFile());
        if (! out.openedOk()) return;
        out.writeInt (0x53544331); out.writeInt (c.sr); out.writeInt (c.frames); out.writeInt ((int) c.mb.size());
        for (size_t i = 0; i < c.mb.size(); ++i) { out.writeDouble (c.mb[i]); out.writeDouble (c.ms[i]); }
        out.write (c.pcm.data(), c.pcm.size() * sizeof (int16_t));
        out.flush();
        if (out.getStatus().failed()) return;
    }
    tmp.overwriteTargetFileWithTemporary();
}

static void pruneClipCache()
{
    static bool done = false;
    if (done) return;
    done = true;
    const auto cutoff = juce::Time::getCurrentTime() - juce::RelativeTime::days (45);
    for (const auto& f : clipCacheDir().findChildFiles (juce::File::findFiles, false, "*.stclip"))
        if (f.getLastModificationTime() < cutoff && f.getLastAccessTime() < cutoff) f.deleteFile();
}

juce::StringArray SemitoneProcessor::setAudioLayout (const juce::var& items)
{
    pruneClipCache();
    audioLayout = items.isArray() ? items : juce::var (juce::Array<juce::var>());
    juce::StringArray need;
    if (auto* arr = audioLayout.getArray())
        for (const auto& it : *arr)
        {
            const auto id = it.getProperty ("id", "").toString();
            if (id.isEmpty() || clips.count (id) || need.contains (id)) continue;
            if (auto c = loadCachedClip (id)) clips[id] = c;
            else need.add (id);
        }
    rebuildBank();
    return need;
}

int SemitoneProcessor::missingClips() const
{
    int n = 0;
    if (auto* arr = audioLayout.getArray())
        for (const auto& it : *arr)
            if (clips.find (it.getProperty ("id", "").toString()) == clips.end()) ++n;
    return n;
}

void SemitoneProcessor::addClip (const juce::String& id, std::shared_ptr<st::Clip> clip)
{
    if (! clip || id.isEmpty()) return;
    saveCachedClip (id, *clip);
    clips[id] = std::move (clip);
    rebuildBank();
}

void SemitoneProcessor::rebuildBank()
{
    auto b = std::make_shared<st::Bank>();
    juce::StringArray used;
    if (auto* arr = audioLayout.getArray())
        for (const auto& it : *arr)
        {
            const auto id = it.getProperty ("id", "").toString();
            auto f = clips.find (id);
            if (f == clips.end()) continue;
            b->items.push_back ({ f->second, (double) it.getProperty ("at", 0.0) });
            used.add (id);
        }
    // forget clips the song no longer uses (they stay in the disk cache)
    for (auto it = clips.begin(); it != clips.end();)
        it = used.contains (it->first) ? std::next (it) : clips.erase (it);
    // the audio thread may still hold the previous bank: keep it alive a little while
    if (auto old = std::atomic_load (&bankNow)) retired.push_back ({ old, juce::Time::getMillisecondCounter() });
    std::shared_ptr<const st::Bank> cb = b;
    std::atomic_store (&bankNow, cb);
    clipPlayer.setBank (cb);
}

void SemitoneProcessor::releaseRetired()
{
    const auto now = juce::Time::getMillisecondCounter();
    retired.erase (std::remove_if (retired.begin(), retired.end(), [now] (const auto& r) { return now - r.second > 5000; }), retired.end());
}

void SemitoneProcessor::setLive (int ch, int kind)
{
    if (ch == liveCh.load() && kind == liveKind.load()) return;
    liveReady = -1;
    liveCh = ch; liveKind = kind;
    if (kind == 1) buildSynthPatch();   // its piano or plucked notes for every key (cached once each)
}

int SemitoneProcessor::popIncomingMidi (std::vector<juce::uint32>& dest)
{
    const auto r = inFifo.read (inFifo.getNumReady());
    for (int i = 0; i < r.blockSize1; ++i) dest.push_back (inBuf[(size_t) (r.startIndex1 + i)]);
    for (int i = 0; i < r.blockSize2; ++i) dest.push_back (inBuf[(size_t) (r.startIndex2 + i)]);
    return r.blockSize1 + r.blockSize2;
}

juce::AudioProcessorEditor* SemitoneProcessor::createEditor() { return new SemitoneEditor (*this); }

// 25 Nov: two copies of the app wrote over each other's unsaved song. The second asks the first to come forward, and leaves once it has.
// If it doesn't answer (it has hung) the second opens after all, with an autosave of its own. Test copies (SEMITONE_DATA) are left alone.
static void oneCopyOnly()
{
    if (juce::SystemStats::getEnvironmentVariable ("SEMITONE_DATA", {}).isNotEmpty()) return;
    static juce::InterProcessLock running ("SemitoneStudioApp");
    const auto ask = st::files::comeForwardFile();
    if (running.enter (0)) { ask.deleteFile(); return; }
   #if JUCE_WINDOWS
    {
        // let the first copy take the focus this one was given
        juce::DynamicLibrary user32 ("user32.dll");
        using Allow = int (__stdcall*) (unsigned long);
        if (auto fn = (Allow) user32.getFunction ("AllowSetForegroundWindow")) fn (0xffffffffUL);
    }
   #endif
    ask.replaceWithText ("1");
    if (ask.existsAsFile())
        for (int i = 0; i < 60; ++i)
        {
            juce::Thread::sleep (100);
            if (running.enter (0)) { ask.deleteFile(); return; }   // the first was only closing
            if (! ask.existsAsFile()) std::_Exit (0);              // it came forward
        }
    ask.deleteFile();
    st::files::secondCopy() = true;
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter()
{
    // the short-lived copy that opens one plug-in file during a scan: it does that and leaves, with no window
    const auto args = juce::JUCEApplicationBase::getCommandLineParameterArray();
    if (juce::JUCEApplicationBase::isStandaloneApp() && args.contains ("--scan-one"))
    {
       #if JUCE_MAC
        juce::Process::setDockIconVisible (false);
       #endif
        std::_Exit (st::PartHost::scanOne (args));
    }
    if (juce::JUCEApplicationBase::isStandaloneApp()) oneCopyOnly();
    return new SemitoneProcessor();
}
