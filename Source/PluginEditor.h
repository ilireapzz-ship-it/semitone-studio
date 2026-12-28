#pragma once
#include <juce_gui_extra/juce_gui_extra.h>
#include <juce_audio_devices/juce_audio_devices.h>
#include "PluginProcessor.h"
#include "SongFiles.h"

// The plugin window: the full Semitone interface in an embedded web view,
// connected to the native side with a few events (see web bridge in the HTML).
class SemitoneEditor : public juce::AudioProcessorEditor, private juce::Timer
{
public:
    explicit SemitoneEditor (SemitoneProcessor&);
    ~SemitoneEditor() override;
    void resized() override;
    void paint (juce::Graphics& g) override;

private:
    void timerCallback() override;
    // 28 Dec: notes you play reach the page within ~4 ms (the main timer runs 60 times a second)
    void pumpMidi();
    struct MidiPump : juce::Timer { std::function<void()> f; void timerCallback() override { if (f) f(); } } midiPump;
    int liveReadySent = -2;
    juce::WebBrowserComponent::Options makeOptions();
    std::optional<juce::WebBrowserComponent::Resource> getResource (const juce::String& url);
    void saveFile (const juce::String& name, const juce::String& base64);
    void sendInit (bool again);
    void setPref (const juce::var&);
    void packFile (const juce::var&);
    void comeForward();
    static juce::File packFolder (const juce::String& name);
    void dragFile (const juce::String& name, const juce::String& base64);
    void dragAudio (const juce::var& v);
    void sendMarkers (const juce::var& v);
    void scanLibrary();
    void sendHostList();
    void loopPut (const juce::var&);
    void loopGet (const juce::String& id);
    void loopSend (const juce::String& id, const juce::File& f, const juce::String& event);
    void clipFile();
    // 19 Dec: the loop finder lists your samples folder (names, lengths, stored tempo) and hands over a file when you use it
    static juce::Array<juce::File> loopFolders (const juce::String& src);   // src: splice, cloud (FL Cloud) or other
    void libList();
    void libPick (const juce::String& src);
    void libGet (const juce::var& v);
    void takeStart();
    void takeOpenInput (bool granted);
    int inputsOn (juce::DynamicObject& o);   // switches on inputs 1 + 2 (takes and outside synths)
    // 10 Dec: a part on an outside synth (st_ext, st_ext_list)
    void extList();
    void extApply (const juce::var& v);
    void extLatency();
    juce::var extLast;      // the last st_ext, applied again when a MIDI device comes or goes
    bool takePrint = false; // this take prints an outside synth
    void takeStop();
    void loadLibraryScan();
    void scanDone (const juce::String& json);
    void prepareMarkers();
    void startDrag (const juce::File& f);
    void dragDone (bool ok, const juce::String& why);
    static juce::File dragDir();
    void saveSong (const juce::var& v);
    void openSong();
    void openSongAt (const juce::File& f);
    void songOpened (const juce::File& f, const juce::String& json);
    void setTitle (const juce::String& t);
    void clipChunk (const juce::var& v);
    void toggleFullScreen();
    void showAudioSettings();
    void hideTitleOptions();
    void reveal();
    static juce::MemoryBlock decode (const juce::String& base64);

    SemitoneProcessor& proc;
    juce::WebBrowserComponent browser;
    std::unique_ptr<juce::FileChooser> chooser;
    std::vector<juce::uint32> incoming;
    std::array<float, 8> sentMacro { -1, -1, -1, -1, -1, -1, -1, -1 };   // FL macro values last sent to the page
    bool pageReady = false, autosaveSaid = false;   // the page has asked for its song; it has been told the autosave can't be written
    int loadsSeen = 0;                              // SemitoneProcessor::stateLoads when the page last got its song
    st::files::Chunks chunks;                       // loops and packs arriving in pieces
    int lastHostLatency = 0;
    std::atomic<bool> bouncing { false }, converting { false };
    void startBounce (const juce::var&);
    void convertAudio();
    juce::File takeFile;
    int takeInput = 0;   // which input the next take records: st::TakeRecorder::Input
    bool lastPlaying = false;
    int ticks = 0;
    bool openedBig = false;
    juce::String windowWas;      // the app window's size, place and maximised or not, as last saved
    bool spaceWasDown = false;   // Space edge, for plug-in windows in front   // the standalone window opens maximised once
    float meterWas = 0;
    bool shown = false;    // the page has drawn: until then the window shows a loading screen
    juce::Rectangle<int> sizeBeforeFull;
    std::shared_ptr<st::Clip> building;   // the clip arriving in chunks
    juce::String buildingId;
    juce::int64 buildingAt = 0;
    // the app plays any MIDI keyboard you plug in, as FL does (midiKeyboardsOn); declared last, so it stops first
    void midiKeyboardsOn();
    juce::StringArray midiSeen, midiSaid;   // inputs connected at the last look; the ones switched on, as last told to the page
    bool midiTell = false;                  // the page has just loaded: tell it the list even when it is empty
    juce::MidiDeviceListConnection midiWatch;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (SemitoneEditor)
};
