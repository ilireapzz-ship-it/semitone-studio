#pragma once
#include "TakeRecorder.h"
#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_audio_utils/juce_audio_utils.h>
#include "Sequencer.h"
#include "ClipPlayer.h"
#include "Synth.h"
#include "Spectrum.h"
#include "PluginHost.h"
#include <map>
#include <set>
#include <array>
#include <bitset>
#include <mutex>
#include <thread>

// The plugin: plays the song from the Semitone interface as MIDI, in time with the host.
// Each part leaves on its own MIDI channel so the DAW can route it to any instrument (Omnisphere etc).
class SemitoneProcessor : public juce::AudioProcessor, private juce::AudioProcessorParameter::Listener
{
public:
    SemitoneProcessor();
    ~SemitoneProcessor() override;

    void prepareToPlay (double sampleRate, int) override;
    void releaseResources() override {}
    bool isBusesLayoutSupported (const BusesLayout& layouts) const override;
    void processBlock (juce::AudioBuffer<float>&, juce::MidiBuffer&) override;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }

    const juce::String getName() const override { return "Semitone Studio"; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return true; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override { return 3.0; } // note releases and the room

    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return {}; }
    void changeProgramName (int, const juce::String&) override {}

    void getStateInformation (juce::MemoryBlock&) override;
    void setStateInformation (const void*, int) override;

    // ---- called from the editor (message thread) ----
    void setTimelineFromVar (const juce::var& v);
    void setProjectState (const juce::String& json) { const juce::ScopedLock sl (stateLock); projectJson = json; }
    void refreshHostStates();   // desktop app, while closing: the plug-ins' sounds as they are this moment, into the saved song
    juce::String getProjectState() const { const juce::ScopedLock sl (stateLock); return projectJson; }
    // desktop app: the crash-safe copy of the song. False if it couldn't be written (tried again half a minute later, or at once when closing).
    bool writeAutosave (bool closing = false);
    // where the song that opened came from: "autosave", "previous" (the one before it), "project" (a DAW project, or the app's own saved state),
    // "damaged" (it was cut short and there is no other), or nothing for a first start
    juce::String restoredFrom() const { const juce::ScopedLock sl (stateLock); return restored; }
    int stateLoads() const { return loads.load(); }   // how many times a different song has been put in from outside (a DAW preset or project)
    // once: play the song through and stop at `end` (same beats as startBeat) instead of looping
    void setStandaloneTransport (bool play, double startBeat, double bpm, bool once = false, double end = 0);
    bool isStandalone() const { return wrapperType == wrapperType_Standalone; }
    void setMasterOut (float v) { masterOut = juce::jlimit (0.0f, 2.0f, v); }
    float takePeakL() { return peakL.exchange (0); }
    float takePeakR() { return peakR.exchange (0); }
    // the master's K-weighted loudness (BS.1770 weighting, summed over both sides) for the last ~100 ms; -1 = nothing new
    float takeLoudness() { return kMs.exchange (-1); }
    bool takeSpectrum (float* db) { return spectrum.bands (sr > 0 ? sr : 44100.0, db); }   // 21 Dec: the top-bar visualiser (Spectrum.h)
    float takeChannelPeak (int ch) { return synth.takeChannelPeak (ch); }
    bool takeCompMeter (int ch, float& gr, float& in, float& out) { return synth.takeCompMeter (ch, gr, in, out); }
    // ---- Semitone's own sounds inside the DAW (message thread) ----
    // soundMode: 0 = Semitone's sounds + MIDI, 1 = Semitone's sounds only, 2 = MIDI only,
    // 3 = the built-in engine alone (ignores rendered sections, no MIDI out)
    void setSoundMode (int m) { soundMode = juce::jlimit (0, 3, m); }
    int getSoundMode() const { return soundMode.load(); }
    void setStandaloneTempo (double bpm) { if (bpm > 0) stBpm = bpm; }
    void setListen (float lo, float hi) { listenLo = lo; listenHi = hi; }
    bool isBouncing() const { return bouncingNow.load(); }
    void runBounce (std::function<void()> job);   // on its own thread, which this waits for when the app closes
    // 5 Dec: what one export renders. The page asks once per file (a stem is one file).
    struct BounceJob
    {
        double from = 0, to = 0, bpm = 120;            // beats of the song, and the tempo at the start
        std::vector<std::pair<double, double>> tempo;  // [beat, bpm] tempo marks, in order
        st::ChMask solo = 0;                           // channels heard, one bit each, bit 16 = the transitions; 0 = everything
        bool dry = false;                              // without the master effects, Polish and whole-song plug-ins
        int bits = 24;                                 // 16 or 24
        double rate = 0;                               // sample rate of the file; 0 = the sound card's
        double tail = -1;                              // seconds after `to`, exactly (files that must line up); -1 = until it's quiet, up to 12 s
        bool norm = false;                             // turn the file up to just under full level
        bool pre = false;                              // before the master: no master gain, room or fader (a part rendered onto an audio track)
    };
    void cancelBounce() { userCancel = true; }         // any thread: stop the export running now; its file is deleted
    bool bounceCancelled() const { return userCancel.load(); }
    float lastBouncePeak() const { return bouncePeak.load(); }   // the loudest sample of the last export, before turning up (0 = silent)
    bool notesPending() const { return builds.load() > 0; }   // a new sound is still being made (piano and plucked notes)
    int missingClips() const;                                 // sections the song needs that the page hasn't sent yet (message thread)
    bool bounce (const juce::File& file, const BounceJob& job, std::function<void (float)> progress);
    // layout: [{id, at}] — returns the clip ids this plugin still needs rendered
    juce::StringArray setAudioLayout (const juce::var& items);
    void addClip (const juce::String& id, std::shared_ptr<st::Clip> clip);
    void releaseRetired();
    std::shared_ptr<const st::Clip> findClip (const juce::String& id) const { auto f = clips.find (id); return f == clips.end() ? nullptr : f->second; }
    double getSampleRateNow() const { return sr; }
    juce::String songFile; // the .semitone file this song was last opened from or saved to (message thread)

    // ---- read by the editor's timer ----
    std::atomic<bool> uiPlaying { false };
    std::atomic<double> uiPpq { 0.0 }, uiBpm { 120.0 };
    std::atomic<bool> uiHostHasTransport { false };

    // MIDI played into the plugin (your keyboard, via the DAW), handed to the interface for
    // play-along, ear training and live recording. Audio thread writes, message thread reads.
    int popIncomingMidi (std::vector<juce::uint32>& dest);
    // 28 Dec: the keys you play sound here at once (no trip through the page). kind 1: the built-in sound of part `ch`, 2: the plug-in on `ch`, 0: the page plays them
    void setLive (int ch, int kind);
    std::atomic<int> liveReady { -1 };   // the channel whose sound is ready to play live (every key rendered), for the page

private:
    st::Sequencer sequencer;
    std::vector<st::Event> events;
    double sr = 44100.0;

    // standalone app: Semitone runs its own clock
    std::atomic<bool> stPlaying { false };
    std::atomic<double> stBpm { 120.0 };
    double stPpq = 0.0;
    int64_t stSamples = 0;      // the same place in samples, for hosted plug-ins
    bool engineWas = false;     // audio thread: the engine played the last block
    std::array<std::bitset<128>, 16> outDown;   // audio thread: notes sent out as MIDI and not ended yet
    std::atomic<double> stStartRequest { -1.0 };

    st::ClipPlayer clipPlayer;
    std::atomic<float> takeGain { 1 };
    std::atomic<double> songBpm { 0 };
    std::map<std::string, std::shared_ptr<st::TakeAudio>> takeCache;   // only touched on the patch-building job
    std::shared_ptr<std::vector<st::FxDesc>> lastFxList; std::shared_ptr<st::FxBank> lastFx; double lastFxRate = 0;   // the running effects, reused while unchanged
    std::atomic<st::ChMask> midiMute { 0 };   // channels that only exist for the built-in engine (section layers)
public:
    std::unique_ptr<st::PartHost> host;   // desktop app only
    st::TakeRecorder takeRecorder;   // standalone only: the audio input goes here, never to the speakers
    std::atomic<double> takePlayAt { -1.0 };   // frames into the take where the song last started playing (-1: it didn't); a print lines up by it
private:
    std::atomic<int> soundMode { 0 };
    struct Waiting { juce::int64 at; st::Event e; };
    std::vector<Waiting> waiting;
    std::vector<st::Event> soon;
    juce::int64 sampleClock = 0;
    std::atomic<float> masterOut { 1 }, peakL { 0 }, peakR { 0 }, kMs { -1 };
    st::Biquad kShelf, kHp; double kAcc = 0; int kN = 0;
    st::Spectrum spectrum;
    float masterWas = 1;
    int blockNow = 512;
    std::atomic<float> listenLo { 0 }, listenHi { 0 };   // Listen on: what you hear, never what's exported
    float listenWasLo = 0, listenWasHi = 0;
    st::Biquad listenHp, listenLp;
    std::atomic<bool> bouncingNow { false }, abortBounce { false }, bounceRunning { false }, userCancel { false };
    std::atomic<float> bouncePeak { 0.0f };
    bool bounceDry = false;   // the export thread, while processing is suspended: leave out the whole-song plug-ins
    std::thread bounceThread;
    std::shared_ptr<std::atomic<bool>> alive = std::make_shared<std::atomic<bool>> (true);
    std::atomic<int> builds { 0 }, loads { 0 };
    juce::String lastAutosaved;             // message thread
    bool autosaveRotated = false;
    juce::uint32 autosaveFailedAt = 0;
    std::mutex renderLock;                 // held for a whole export; a device restart during it waits until the export ends
    double pendingSr = 0; int pendingBlock = 0;   // a prepareToPlay that arrived mid-export
    std::atomic<bool> engineAll { false };   // app only: the engine plays the whole song (a plug-in is on a part)
    std::atomic<double> tlLength { 0.0 }, tlOffset { 0.0 };
    std::map<juce::String, std::shared_ptr<st::Clip>> clips;   // message thread
    juce::var audioLayout;                                       // message thread
    std::vector<std::pair<std::shared_ptr<const st::Bank>, juce::uint32>> retired;
    std::shared_ptr<const st::Bank> bankNow;
    void rebuildBank();
    std::shared_ptr<st::Clip> loadCachedClip (const juce::String& id);

    // the native engine: plays whatever no rendered section covers
    st::Synth synth;
    st::Synth liveSynth;                 // the keys you press (see setLive)
    std::atomic<int> liveCh { -1 }, liveKind { 0 };
    std::vector<st::Event> liveEv, liveOffs, noLive;
    juce::int64 liveTail = 0;
    int liveChWas = -1, liveKindWas = 0;
    std::array<std::bitset<128>, 1> liveDown {};
    // "Macro 1-8": host parameters FL Studio can automate. Once FL moves one, its value drives that macro's controls (Automation → macros)
    std::array<juce::AudioParameterFloat*, 8> macroParams {};
    std::array<std::atomic<float>, 8> macroVal {};
    std::array<std::atomic<bool>, 8> macroTouched {};
    void parameterValueChanged (int index, float value) override;
    void parameterGestureChanged (int, bool) override {}
public:
    // for the interface: has FL taken this macro over, and its value
    bool macroIsHost (int i) const { return i >= 0 && i < 8 && macroTouched[(size_t) i].load(); }
    float macroValue (int i) const { return i >= 0 && i < 8 ? macroVal[(size_t) i].load() : 0.5f; }
private:
    void setSynthSound (const juce::var& sound, const st::Timeline& tl);
    void buildSynthPatch();
    juce::CriticalSection synthLock;                               // guards the next two
    std::shared_ptr<const st::SynthPatch> synthTemplate;
    std::vector<std::set<int>> synthKeys;                          // per part: the notes the song uses
    std::atomic<int> synthGen { 0 };
    std::map<juce::int64, std::unique_ptr<st::NoteBuffer>> noteCache;   // the build thread only; voices read it, so it only grows
    std::vector<std::pair<std::shared_ptr<const st::SynthPatch>, juce::uint32>> retiredPatches;   // the build thread only
    std::shared_ptr<const st::SynthPatch> patchNow;                // the build thread only

    juce::AbstractFifo inFifo { 1024 };
    std::array<juce::uint32, 1024> inBuf {};

    juce::CriticalSection stateLock;
    juce::String projectJson, timelineJson, restored;

    juce::ThreadPool synthPool { 1 };   // last, so it stops first

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (SemitoneProcessor)
};
