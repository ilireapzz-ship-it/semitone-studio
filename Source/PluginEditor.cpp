#include "PluginEditor.h"
#include "BinaryData.h"
#include "MacDrag.h"
#include "SongFiles.h"
#include "FLMarkers.h"
#include "LibraryScan.h"
#if JucePlugin_Build_Standalone
 #include <juce_audio_plugin_client/Standalone/juce_StandaloneFilterWindow.h>
#endif

static juce::File loopFile (const juce::String& id)
{
    auto d = st::files::appData().getChildFile ("Loops"); d.createDirectory();
    return d.getChildFile (juce::File::createLegalFileName (id));
}

static juce::File prefsFile() { return st::files::appData().getChildFile ("settings.json"); }

// A short timing note for each start, kept on this computer, so a slow start can be looked into.
// JUCE's message to the page takes far too long over a whole song, because it re-copies the text for every quote mark and
// backslash, and the app stands still meanwhile. Base64 has neither, so a big song goes across in a moment.
static juce::String forPage (const juce::String& text) { return juce::Base64::toBase64 (text); }

static void bootMark (const juce::String& what)
{
    static const auto f = st::files::appData().getChildFile ("startup-log.txt");
    static const auto t0 = juce::Time::getMillisecondCounterHiRes();
    static const bool fresh = f.replaceWithText ({});
    juce::ignoreUnused (fresh);
    f.appendText (juce::String (juce::Time::currentTimeMillis()) + " +" + juce::String ((int) (juce::Time::getMillisecondCounterHiRes() - t0)) + " " + what + "\n");
}

#if JUCE_WINDOWS
// 5 Dec: JUCE 8.0.4 doesn't let us answer WebView2's permission requests, so Hum a melody and Check level made WebView2
// show its own box, "juce.backend wants to use your microphones" (juce.backend is Semitone's own page). WebView2 reads
// extra browser switches from this environment variable when the web view is made: the switch below answers Allow for
// our page. It is set only while the web view is being made and put back straight after (the plug-in shares FL Studio's
// environment), and anything already in it (a debugging port) is kept. The app and the plug-in both set it, because
// WebView2 refuses to start two copies with different switches on the same data folder.
namespace
{
    struct WebViewArgs
    {
        bool set = false, had = false;
        std::wstring was;
        using GetFn = unsigned long (__stdcall*) (const wchar_t*, wchar_t*, unsigned long);
        using SetFn = int (__stdcall*) (const wchar_t*, const wchar_t*);
        static constexpr const wchar_t* key = L"WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS";

        static juce::DynamicLibrary& kernel() { static juce::DynamicLibrary k ("kernel32.dll"); return k; }

        void on()
        {
            if (set) return;
            auto get = (GetFn) kernel().getFunction ("GetEnvironmentVariableW");
            auto put = (SetFn) kernel().getFunction ("SetEnvironmentVariableW");
            if (get == nullptr || put == nullptr) return;
            std::vector<wchar_t> buf (8192, 0);
            const auto n = get (key, buf.data(), (unsigned long) buf.size());
            if (n >= buf.size()) return;                      // too long to keep safely: leave it alone
            had = n > 0;
            was = had ? std::wstring (buf.data(), (size_t) n) : std::wstring();
            const std::wstring flag = L"--use-fake-ui-for-media-stream";
            if (was.find (flag) != std::wstring::npos) return;
            const auto now = was.empty() ? flag : was + L" " + flag;
            set = put (key, now.c_str()) != 0;
        }

        void off()
        {
            if (! set) return;
            set = false;
            if (auto put = (SetFn) kernel().getFunction ("SetEnvironmentVariableW"))
                put (key, had ? was.c_str() : nullptr);
        }
    };
    WebViewArgs& webViewArgs() { static WebViewArgs a; return a; }
}
#endif

SemitoneEditor::SemitoneEditor (SemitoneProcessor& p)
    : AudioProcessorEditor (p), proc (p), browser (makeOptions())
{
   #if JUCE_WINDOWS
    webViewArgs().off();
   #endif
    bootMark ("editor made");
    if (proc.isStandalone())
    {
        // A maximise / windowed button beside minimise and close (Jamie, 20 Dec). It has to be asked for here: the app's window exists but this
        // editor and its web view are not in it yet, so JUCE can rebuild the native window safely. Later the web page would be lost (a white window).
        for (int i = 0; i < juce::TopLevelWindow::getNumTopLevelWindows(); ++i)
            if (auto* w = dynamic_cast<juce::DocumentWindow*> (juce::TopLevelWindow::getTopLevelWindow (i)))
                { w->setTitleBarButtonsRequired (juce::DocumentWindow::allButtons, false); break; }
    }
    addAndMakeVisible (browser);
    setResizable (true, true);
    setResizeLimits (720, 480, 4096, 3000);
    // fit the window on smaller laptop screens (the host adds its own title bar)
    int w = 1280, h = 820;
    if (auto* d = juce::Desktop::getInstance().getDisplays().getPrimaryDisplay())
    {
        w = juce::jmin (w, d->userArea.getWidth() - 40);
        h = juce::jmin (h, d->userArea.getHeight() - 140);
    }
    setSize (juce::jmax (720, w), juce::jmax (480, h));
    if (proc.host)
    {
        juce::Component::SafePointer<SemitoneEditor> self (this);
        proc.host->onList = [self] { if (self != nullptr) self->sendHostList(); };
        proc.host->onLog = [] (const juce::String& s) { bootMark ("plug-in channels: " + s); };
        proc.host->onLoaded = [self] (int ch, bool ok, juce::String info)
        {
            if (self == nullptr) return;
            bootMark ("plug-in open: " + info);
            auto* o = new juce::DynamicObject(); o->setProperty ("ch", ch); o->setProperty ("ok", ok); o->setProperty ("info", info);
            self->browser.emitEventIfBrowserIsVisible ("st_host_loaded", juce::var (o));
        };
        proc.host->onBridge = [self] (bool ok, juce::String info)
        {
            if (self == nullptr) return;
            auto* o = new juce::DynamicObject(); o->setProperty ("on", ok); o->setProperty ("info", info);
            self->browser.emitEventIfBrowserIsVisible ("st_bridge_state", juce::var (o));
        };
        proc.host->onFxLoaded = [self] (int t, int slot, bool ok, juce::String info, bool dry)
        {
            if (self == nullptr) return;
            auto* o = new juce::DynamicObject(); o->setProperty ("t", t); o->setProperty ("slot", slot); o->setProperty ("ok", ok); o->setProperty ("info", info);
            if (dry) { o->setProperty ("dry", true); o->setProperty ("why", "it has no audio input and output Semitone can use"); }
            self->browser.emitEventIfBrowserIsVisible ("st_host_fx_loaded", juce::var (o));
        };
        proc.host->onBad = [self] (int at, int slot, juce::String name)
        {
            if (self == nullptr) return;
            bootMark ("plug-in gave out something that isn't sound: " + name);
            auto* o = new juce::DynamicObject();
            if (slot < 0) o->setProperty ("ch", at); else { o->setProperty ("t", at); o->setProperty ("slot", slot); }
            o->setProperty ("name", name);
            self->browser.emitEventIfBrowserIsVisible ("st_host_bad", juce::var (o));
        };
    }
    browser.goToURL (juce::WebBrowserComponent::getResourceProviderRoot());
    incoming.reserve (1024);
    prepareMarkers();
    if (proc.isStandalone())
    {
        juce::Component::SafePointer<SemitoneEditor> self (this);
        // a synth plugged in (or pulled out) while a part plays on it: its port opens again (or the part says so)
        midiWatch = juce::MidiDeviceListConnection::make ([self] { if (self != nullptr) { self->midiKeyboardsOn(); if (self->extLast.isObject()) self->extApply (self->extLast); } });
    }
    startTimerHz (60);
    midiPump.f = [this] { pumpMidi(); };
    midiPump.startTimer (4);
}

// A loop's audio stays beside the app, so the app and the plug-in window both find it. Chunks of base64, like the section clips.
// 25 Nov: built beside the old file and swapped in when whole, so a crash or a full disk can't leave a cut-off loop.
void SemitoneEditor::loopPut (const juce::var& v)
{
    const auto id = v.getProperty ("id", "").toString();
    if (id.isEmpty()) return;
    const int i = (int) v.getProperty ("i", 0), n = (int) v.getProperty ("n", 1);
    // 11 Nov: the page sends standard base64; MemoryBlock::fromBase64Encoding only reads JUCE's own format, so nothing was ever written
    juce::MemoryOutputStream mo;
    const bool decoded = juce::Base64::convertFromBase64 (mo, v.getProperty ("b64", "").toString());
    bool done = false;
    if (! chunks.add (loopFile (id), i, n, mo.getData(), mo.getDataSize(), decoded, done) && i >= n - 1)
    {
        auto* o = new juce::DynamicObject(); o->setProperty ("id", id);
        browser.emitEventIfBrowserIsVisible ("st_loop_failed", juce::var (o));
    }
}

juce::File SemitoneEditor::packFolder (const juce::String& name)
{
    return juce::File::getSpecialLocation (juce::File::userDocumentsDirectory).getChildFile ("Semitone Studio").getChildFile ("Exports").getChildFile (juce::File::createLegalFileName (name));
}

// the pitch pack folder, a file at a time, in chunks of base64
void SemitoneEditor::packFile (const juce::var& v)
{
    const auto f = packFolder (v.getProperty ("folder", "Pitch pack").toString()).getChildFile (v.getProperty ("name", "file").toString());
    f.getParentDirectory().createDirectory();
    // 11 Nov: standard base64 from the page (fromBase64Encoding read none of it: the pack folder stayed empty)
    juce::MemoryOutputStream mo;
    const bool decoded = juce::Base64::convertFromBase64 (mo, v.getProperty ("b64", "").toString());
    bool done = false;
    chunks.add (f, (int) v.getProperty ("i", 0), (int) v.getProperty ("n", 1), mo.getData(), mo.getDataSize(), decoded, done);   // st_pack_done counts what really landed
}

// App settings, shared by the app and the plug-in window.
void SemitoneEditor::setPref (const juce::var& v)
{
    const auto f = prefsFile();
    juce::String text;
    for (int i = 0; i < 4; ++i)
    {
        text = f.loadFileAsString();
        if (text.isNotEmpty() || ! f.existsAsFile() || f.getSize() == 0) break;
        juce::Thread::sleep (15);
    }
    // 25 Nov: a file that couldn't be read just then (the other window is writing it) used to be replaced by this one setting
    if (text.isEmpty() && f.existsAsFile() && f.getSize() > 0) return;
    auto now = juce::JSON::parse (text);
    if (now.getDynamicObject() == nullptr)
    {
        if (text.isNotEmpty()) f.copyFileTo (f.getSiblingFile ("settings damaged.json"));
        now = juce::var (new juce::DynamicObject());
    }
    now.getDynamicObject()->setProperty (v.getProperty ("key", "").toString(), v.getProperty ("value", {}));
    st::files::writeSafely (f, juce::JSON::toString (now));
}

void SemitoneEditor::comeForward()
{
    if (auto* top = getTopLevelComponent())
    {
        if (auto* peer = top->getPeer()) if (peer->isMinimised()) peer->setMinimised (false);
        top->toFront (true);
    }
}

void SemitoneEditor::loopSend (const juce::String& id, const juce::File& f, const juce::String& event)
{
    juce::MemoryBlock mb; if (! f.loadFileAsData (mb)) return;
    constexpr size_t chunk = 384 * 1024;
    const int n = (int) ((mb.getSize() + chunk - 1) / chunk);
    for (int i = 0; i < n; ++i)
    {
        const size_t at = (size_t) i * chunk, len = juce::jmin (chunk, mb.getSize() - at);
        auto* o = new juce::DynamicObject();
        o->setProperty ("id", id); o->setProperty ("name", f.getFileName()); o->setProperty ("i", i); o->setProperty ("n", n);
        o->setProperty ("b64", juce::Base64::toBase64 (static_cast<const char*> (mb.getData()) + at, len));
        browser.emitEventIfBrowserIsVisible (event, juce::var (o));
    }
}

void SemitoneEditor::loopGet (const juce::String& id) { const auto f = loopFile (id); if (f.existsAsFile()) loopSend (id, f, "st_loop_data"); }

// The loop library's folders, one set per tab: the one you picked, else where Splice and FL Cloud keep what you download. Nothing in them is ever changed.
juce::Array<juce::File> SemitoneEditor::loopFolders (const juce::String& src)
{
    const auto key = src == "cloud" ? "loopFolderCloud" : src == "other" ? "loopFolderOther" : "loopFolder";
    const auto picked = juce::JSON::parse (prefsFile().loadFileAsString()).getProperty (key, "").toString();
    if (picked.isNotEmpty() && juce::File::isAbsolutePath (picked) && juce::File (picked).isDirectory()) return { juce::File (picked) };
    const auto docs = juce::File::getSpecialLocation (juce::File::userDocumentsDirectory), home = juce::File::getSpecialLocation (juce::File::userHomeDirectory);
    juce::Array<juce::File> out;
    if (src == "cloud")
    {
        const auto il = docs.getChildFile ("Image-Line");
        for (const auto& f : { il.getChildFile ("Downloads").getChildFile ("FL CLOUD Sounds"), il.getChildFile ("FL Studio").getChildFile ("flcloud.user").getChildFile ("FL CLOUD Sounds") })
            if (f.isDirectory()) out.add (f);
    }
    else if (src != "other")
    {
        for (const auto& f : { docs.getChildFile ("Splice"), home.getChildFile ("Splice"), home.getChildFile ("Music").getChildFile ("Splice") })
            if (f.isDirectory()) { out.add (f); break; }
    }
    return out;
}

// One answer per tab, each as soon as it is read.
void SemitoneEditor::libList()
{
    juce::Component::SafePointer<SemitoneEditor> self (this);
    juce::Thread::launch ([self]
    {
        for (const juce::String src : { "splice", "cloud", "other" })
        {
            const auto dirs = loopFolders (src);
            juce::Array<juce::var> files;
            juce::AudioFormatManager fm;
            fm.registerBasicFormats();
            for (const auto& dir : dirs)
                for (const auto& e : juce::RangedDirectoryIterator (dir, true, "*.wav;*.aif;*.aiff;*.mp3;*.flac;*.ogg", juce::File::findFiles))
                {
                    if (files.size() >= 20000) break;
                    const auto size = e.getFileSize();
                    if (size < 60000 || size > 60000000) continue;
                    std::unique_ptr<juce::AudioFormatReader> r (fm.createReaderFor (e.getFile()));
                    if (r == nullptr || r->sampleRate <= 0) continue;
                    const double secs = (double) r->lengthInSamples / r->sampleRate;
                    if (secs < 1.2 || secs > 90.0) continue;
                    double bpm = 0;
                    if (r->metadataValues.getValue (juce::WavAudioFormat::acidOneShot, "0") != "1")
                        bpm = r->metadataValues.getValue (juce::WavAudioFormat::acidTempo, "0").getDoubleValue();
                    files.add (juce::Array<juce::var> { e.getFile().getRelativePathFrom (dir).replaceCharacter ('\\', '/'), (double) size, secs, bpm });
                }
            const auto name = dirs.isEmpty() ? juce::String() : dirs.getReference (0).getFullPathName();
            juce::MessageManager::callAsync ([self, src, name, files]
            {
                if (self == nullptr) return;
                auto* o = new juce::DynamicObject();
                o->setProperty ("src", src);
                o->setProperty ("dir", name);
                o->setProperty ("files", files);
                self->browser.emitEventIfBrowserIsVisible ("st_lib", juce::var (o));
            });
        }
    });
}

void SemitoneEditor::libPick (const juce::String& src)
{
    const auto now = loopFolders (src);
    chooser = std::make_unique<juce::FileChooser> ("Choose the folder your samples are in", now.isEmpty() ? juce::File::getSpecialLocation (juce::File::userDocumentsDirectory) : now.getFirst());
    juce::Component::SafePointer<SemitoneEditor> self (this);
    chooser->launchAsync (juce::FileBrowserComponent::openMode | juce::FileBrowserComponent::canSelectDirectories, [self, src] (const juce::FileChooser& fc)
    {
        const auto f = fc.getResult();
        if (self == nullptr || ! f.isDirectory()) return;
        auto* o = new juce::DynamicObject();
        o->setProperty ("key", src == "cloud" ? "loopFolderCloud" : src == "other" ? "loopFolderOther" : "loopFolder"); o->setProperty ("value", f.getFullPathName());
        self->setPref (juce::var (o));
        self->libList();
    });
}

// Only files inside that tab's folders, so the page can't ask for anything else.
void SemitoneEditor::libGet (const juce::var& v)
{
    const auto id = v.getProperty ("id", "").toString(), path = v.getProperty ("path", "").toString();
    if (path.isNotEmpty())
        for (const auto& dir : loopFolders (v.getProperty ("src", "splice").toString()))
        {
            const auto f = dir.getChildFile (path);
            if (f.isAChildOf (dir) && f.existsAsFile() && f.getSize() < 60000000) { loopSend (id, f, "st_lib_data"); return; }
        }
    auto* o = new juce::DynamicObject(); o->setProperty ("id", id);
    browser.emitEventIfBrowserIsVisible ("st_lib_failed", juce::var (o));
}

// ⌘V: the file Splice's "Copy modified sample" left on the clipboard.
void SemitoneEditor::clipFile()
{
#if JUCE_MAC
    const juce::File f (st::clipboardFilePath());
    if (f.existsAsFile()) loopSend ("clip", f, "st_clip_data");
#endif
}

SemitoneEditor::~SemitoneEditor()
{
    stopTimer();
    midiPump.stopTimer();
    proc.writeAutosave (true);      // 25 Nov: the last seconds before closing were lost. First as it is, in case a plug-in crashes when asked for its sound
    proc.refreshHostStates();
    proc.writeAutosave (true);
    if (proc.host) { proc.host->onList = nullptr; proc.host->onLoaded = nullptr; proc.host->onFxLoaded = nullptr; proc.host->onBad = nullptr; proc.host->onBridge = nullptr; }
}

// Where the page runs, and the song it opens with. `again`: a different song was put in from outside (a DAW preset) while the window was open.
void SemitoneEditor::pumpMidi()
{
    incoming.clear();
    if (proc.popIncomingMidi (incoming) > 0)
    {
        juce::Array<juce::var> arr;
        for (auto v : incoming) { arr.add ((int) (v & 0xff)); arr.add ((int) ((v >> 8) & 0xff)); arr.add ((int) ((v >> 16) & 0xff)); }
        auto* m = new juce::DynamicObject();
        m->setProperty ("m", arr);
        browser.emitEventIfBrowserIsVisible ("st_midiin", juce::var (m));
    }
}

void SemitoneEditor::sendInit (bool again)
{
    loadsSeen = proc.stateLoads();
    const auto song = proc.getProjectState();
    auto* o = new juce::DynamicObject();
    o->setProperty ("plugin", ! proc.isStandalone());
    o->setProperty ("bounce2", true);   // st_bounce takes a range, solo channels (stems), dry, bits, sr, tail and norm; st_bounce_cancel
    o->setProperty ("convert", true);   // st_convert: pick audio files and save them as WAV
    o->setProperty ("drumHit", true);   // this build's engine takes a drum hit's own pan, pitch and length (controllers 85-88, Synth::handle)
    o->setProperty ("live", true);   // 28 Dec: st_live {ch, kind}: the app plays the keys you press itself (1 built-in sound, 2 a plug-in); st_live_ready {ch}
    o->setProperty ("wideCh", true);   // 27 Dec: parts may use channels 25-40 as well as 0-15 (Chans.h); MIDI out still carries only 0-15
    o->setProperty ("extSynth", proc.host != nullptr);   // 10 Dec: st_ext / st_ext_list: a part on an outside synth (MIDI out + an audio input), the app only
    o->setProperty ("lib2", true);  // 20 Dec: st_lib comes once per tab with src (splice, cloud, other); st_lib_pick and st_lib_get take src
    o->setProperty ("lib", true); // st_lib_list / st_lib_pick -> st_lib {dir, files: [[path, bytes, seconds, tempo]]}; st_lib_get {id, path} -> st_lib_data chunks or st_lib_failed
    o->setProperty ("bounceBack", true); // st_bounce take (into the Takes folder, done says file), back (the WAV's bytes to the page as st_bounce_data) and pre (before the master)
    o->setProperty ("host", juce::PluginHostType().getHostDescription());
    o->setProperty ("projectB64", forPage (song));
    o->setProperty ("recent", st::files::recentVar());
    o->setProperty ("songFile", proc.songFile);
    o->setProperty ("soundMode", proc.getSoundMode());
    o->setProperty ("standalone", proc.isStandalone());
    o->setProperty ("sr", proc.getSampleRateNow());
    o->setProperty ("restored", proc.restoredFrom());     // autosave, previous, project, damaged, or nothing
    if (again) o->setProperty ("again", true);
    if (st::files::secondCopy()) o->setProperty ("second", true);
    { const juce::File sf (proc.songFile); o->setProperty ("songFileSame", sf.existsAsFile() && sf.loadFileAsString() == song); }
    o->setProperty ("prefs", juce::JSON::parse (prefsFile()));  // app settings, shared by the app and the plug-in window
    bootMark ("sending the song to the page");
    browser.emitEventIfBrowserIsVisible ("st_init", juce::var (o));
}

// The web view is blank until the page arrives, so it waits just outside the window and the loading screen shows here.
void SemitoneEditor::resized() { browser.setBounds (shown ? getLocalBounds() : getLocalBounds().withX (getWidth() + 8)); }

void SemitoneEditor::reveal()
{
    if (shown) return;
    shown = true;
    bootMark ("window shows the page");
    hideTitleOptions();
    resized();
    repaint();
}

void SemitoneEditor::paint (juce::Graphics& g)
{
    g.fillAll (juce::Colour (0xff0A0B0D));
    if (shown) return;
    const auto mid = getLocalBounds().getCentre().toFloat();
    g.setGradientFill (juce::ColourGradient (juce::Colour (0xffF2D7A0), mid.x - 8, mid.y - 56, juce::Colour (0xffC9974E), mid.x + 14, mid.y - 30, true));
    g.fillEllipse (mid.x - 22, mid.y - 66, 44, 44);
    g.setColour (juce::Colour (0xffE8ECE5));
    g.setFont (juce::FontOptions ("Georgia", 26.0f, juce::Font::plain));
    g.drawText ("Semitone", juce::Rectangle<float> (mid.x - 140, mid.y - 16, 280, 34), juce::Justification::centred);
    const juce::Rectangle<float> bar (mid.x - 140, mid.y + 30, 280, 3);
    g.setColour (juce::Colour (0xff24272B));
    g.fillRoundedRectangle (bar, 1.5f);
    const float phase = (float) std::fmod (ticks / 70.0, 1.0), w = bar.getWidth() * .34f, x = bar.getX() - w + phase * (bar.getWidth() + w);
    g.setColour (juce::Colour (0xffE2B971));
    g.fillRoundedRectangle (bar.getIntersection ({ x, bar.getY(), w, bar.getHeight() }), 1.5f);
    g.setColour (juce::Colour (0xff9BA1A6));
    g.setFont (juce::FontOptions (13.0f));
    g.drawText ("Opening your song…", juce::Rectangle<float> (mid.x - 140, mid.y + 42, 280, 20), juce::Justification::centred);
}

juce::WebBrowserComponent::Options SemitoneEditor::makeOptions()
{
    using Opt = juce::WebBrowserComponent::Options;
    const auto dataDir = juce::File::getSpecialLocation (juce::File::userApplicationDataDirectory).getChildFile ("Semitone Studio").getChildFile ("WebView");
    dataDir.createDirectory();

    auto o = Opt{};
   #if JUCE_WINDOWS
    o = o.withBackend (Opt::Backend::webview2);
    webViewArgs().on();     // put back in the constructor, once the web view exists
   #endif
    return o
        .withWinWebView2Options (Opt::WinWebView2{}.withUserDataFolder (dataDir).withBackgroundColour (juce::Colour (0xff0A0B0D)))
        .withNativeIntegrationEnabled()
        .withKeepPageLoadedWhenBrowserIsHidden()
        .withResourceProvider ([this] (const juce::String& url) { return getResource (url); })
        // the interface is ready: tell it where it runs and hand back the song saved in the DAW project
        .withEventListener ("st_mark", [] (const juce::var& v) { bootMark ("page: " + v.getProperty ("t", "").toString()); })
        .withEventListener ("st_ready", [this] (const juce::var&) { bootMark ("page ready"); pageReady = true; sendInit (false); midiTell = true; midiKeyboardsOn(); })
        .withEventListener ("st_pref", [this] (const juce::var& v) { setPref (v); })
        .withEventListener ("st_song_save", [this] (const juce::var& v) { saveSong (v); })
        .withEventListener ("st_song_open", [this] (const juce::var& v) {
            const auto path = v.getProperty ("path", "").toString();
            if (path.isNotEmpty()) openSongAt (juce::File (path)); else openSong();
        })
        // Semitone's own sounds: the interface sends the section layout, renders what is missing, sends it in chunks
        .withEventListener ("st_live", [this] (const juce::var& v) { proc.setLive ((int) v.getProperty ("ch", -1), (int) v.getProperty ("kind", 0)); })
        .withEventListener ("st_soundmode", [this] (const juce::var& v) { proc.setSoundMode ((int) v.getProperty ("mode", 0)); })
        .withEventListener ("st_audio_layout", [this] (const juce::var& v) {
            const auto need = proc.setAudioLayout (v.getProperty ("items", juce::var()));
            auto* o = new juce::DynamicObject();
            juce::Array<juce::var> ids; for (auto& s : need) ids.add (s);
            o->setProperty ("ids", ids);
            o->setProperty ("sr", proc.getSampleRateNow());
            o->setProperty ("seq", v.getProperty ("seq", 0));
            browser.emitEventIfBrowserIsVisible ("st_audio_need", juce::var (o));
        })
        .withEventListener ("st_audio_clip", [this] (const juce::var& v) { clipChunk (v); })
        .withEventListener ("st_shown", [this] (const juce::var&) { juce::Component::SafePointer<SemitoneEditor> self (this); juce::Timer::callAfterDelay (120, [self] { if (self != nullptr) self->reveal(); }); })
        .withEventListener ("st_master", [this] (const juce::var& v) { proc.setMasterOut ((float) (double) v.getProperty ("v", 1.0)); })
        .withEventListener ("st_fullscreen", [this] (const juce::var&) { toggleFullScreen(); })
        .withEventListener ("st_options", [this] (const juce::var&) { showAudioSettings(); })
        .withEventListener ("st_title", [this] (const juce::var& v) { setTitle (v.getProperty ("title", "Semitone Studio").toString()); })
        .withEventListener ("st_timeline", [this] (const juce::var& v) { proc.setTimelineFromVar (v); })
        .withEventListener ("st_state", [this] (const juce::var& v) { if (proc.stateLoads() == loadsSeen) proc.setProjectState (v.getProperty ("json", "").toString()); })
        .withEventListener ("st_transport", [this] (const juce::var& v) {
            if (proc.isBouncing()) return;   // the export owns the transport until it ends
            proc.setStandaloneTransport ((bool) v.getProperty ("play", false), (double) v.getProperty ("beat", 0.0), (double) v.getProperty ("bpm", 120.0),
                                         (bool) v.getProperty ("once", false), (double) v.getProperty ("end", 0.0));
        })
        // before an export: how much is still on its way
        .withEventListener ("st_host_busy", [this] (const juce::var&) {
            auto* o = new juce::DynamicObject();
            o->setProperty ("loading", proc.host ? proc.host->loadsPending() : 0);
            o->setProperty ("notes", proc.notesPending());
            o->setProperty ("clips", proc.missingClips());
            browser.emitEventIfBrowserIsVisible ("st_host_busyis", juce::var (o));
        })
        .withEventListener ("st_listen", [this] (const juce::var& v) { proc.setListen ((float) (double) v.getProperty ("lo", 0.0), (float) (double) v.getProperty ("hi", 0.0)); })
        .withEventListener ("st_tempo", [this] (const juce::var& v) { if (! proc.isBouncing()) proc.setStandaloneTempo ((double) v.getProperty ("bpm", 0.0)); })
        .withEventListener ("st_save", [this] (const juce::var& v) { saveFile (v.getProperty ("name", "Semitone export").toString(), v.getProperty ("b64", "").toString()); })
        // song structure -> FL Studio Playlist markers, through Semitone's controller script
        .withEventListener ("st_markers", [this] (const juce::var& v) { sendMarkers (v); })
        .withEventListener ("st_bridge", [this] (const juce::var& v) {
            if (! proc.host) return;
            const auto what = v.getProperty ("do", "").toString();
            if (what == "load") proc.host->bridgeLoad(); else if (what == "open") proc.host->bridgeOpen(); else if (what == "close") proc.host->bridgeClear();
            else if (what == "loop") proc.host->setLoop ((double) v.getProperty ("a", 0.0), (double) v.getProperty ("b", 0.0));
        })
        .withEventListener ("st_pack_file", [this] (const juce::var& v) { packFile (v); })
        .withEventListener ("st_pack_show", [this] (const juce::var& v) {
            const auto dir = packFolder (v.getProperty ("folder", "").toString());
            // tell the page how many files really landed, so it never says Saved when nothing was written
            auto* o = new juce::DynamicObject();
            o->setProperty ("folder", v.getProperty ("folder", ""));
            o->setProperty ("files", dir.getNumberOfChildFiles (juce::File::findFiles, "*") + dir.getChildFile ("stems").getNumberOfChildFiles (juce::File::findFiles, "*"));
            browser.emitEventIfBrowserIsVisible ("st_pack_done", juce::var (o));
            if (dir.isDirectory()) dir.revealToUser();
        })
        .withEventListener ("st_loop_put", [this] (const juce::var& v) { loopPut (v); })
        .withEventListener ("st_lib_list", [this] (const juce::var&) { libList(); })
        .withEventListener ("st_lib_pick", [this] (const juce::var& v) { libPick (v.getProperty ("src", "splice").toString()); })
        .withEventListener ("st_lib_get", [this] (const juce::var& v) { libGet (v); })
        .withEventListener ("st_loop_get", [this] (const juce::var& v) { loopGet (v.getProperty ("id", "").toString()); })
        .withEventListener ("st_clip_file", [this] (const juce::var&) { clipFile(); })
        .withEventListener ("st_host_scan", [this] (const juce::var&) { if (proc.host) proc.host->startScan(); })
        .withEventListener ("st_host_list", [this] (const juce::var&) { sendHostList(); })
        .withEventListener ("st_host_load", [this] (const juce::var& v) { bootMark ("plug-in asked for: " + v.getProperty ("id", "").toString()); if (proc.host) proc.host->load ((int) v.getProperty ("ch", 0), v.getProperty ("id", "").toString(), v.getProperty ("state", "").toString(), (bool) v.getProperty ("mainOnly", false)); })
        .withEventListener ("st_host_params", [this] (const juce::var& v)
        {
            if (! proc.host) return;
            auto* o = new juce::DynamicObject();
            const int ch = (int) v.getProperty ("ch", 0);
            o->setProperty ("ch", ch); o->setProperty ("list", proc.host->paramsVar (ch, v.getProperty ("also", juce::var())));
            browser.emitEventIfBrowserIsVisible ("st_host_paramlist", juce::var (o));
        })
        .withEventListener ("st_host_learn", [this] (const juce::var& v)
        {
            if (! proc.host) return;
            if ((bool) v.getProperty ("on", false)) proc.host->learnStart ((int) v.getProperty ("ch", 0)); else proc.host->learnStop();
        })
        .withEventListener ("st_host_cc", [this] (const juce::var& v) { if (proc.host) proc.host->sendCcSweep ((int) v.getProperty ("ch", 0), (int) v.getProperty ("cc", 20)); })
        .withEventListener ("st_host_presets", [this] (const juce::var& v)
        {
            if (! proc.host) return;
            const int ch = (int) v.getProperty ("ch", 0); const auto plugin = v.getProperty ("plugin", "").toString();
            auto* o = new juce::DynamicObject();
            o->setProperty ("ch", ch); o->setProperty ("plugin", plugin);
            o->setProperty ("programs", proc.host->programsVar (ch)); o->setProperty ("sounds", proc.host->soundsVar (plugin));
            browser.emitEventIfBrowserIsVisible ("st_host_presetlist", juce::var (o));
        })
        .withEventListener ("st_host_program", [this] (const juce::var& v) { if (proc.host) proc.host->setProgram ((int) v.getProperty ("ch", 0), (int) v.getProperty ("i", 0)); })
        .withEventListener ("st_host_setstate", [this] (const juce::var& v) { if (proc.host) proc.host->setState ((int) v.getProperty ("ch", 0), v.getProperty ("b64", "").toString()); })
        .withEventListener ("st_host_set", [this] (const juce::var& v) { if (proc.host) proc.host->setControl ((int) v.getProperty ("ch", 0), (int) v.getProperty ("i", 0), (float) (double) v.getProperty ("v", 0.0)); })
        .withEventListener ("st_host_sound_save", [this] (const juce::var& v) { if (proc.host) proc.host->saveSound ((int) v.getProperty ("ch", 0), v.getProperty ("plugin", "").toString(), v.getProperty ("name", "").toString(), v.getProperty ("tags", juce::var())); })
        .withEventListener ("st_host_sound_load", [this] (const juce::var& v) { if (proc.host) proc.host->loadSound ((int) v.getProperty ("ch", 0), v.getProperty ("plugin", "").toString(), v.getProperty ("name", "").toString()); })
        .withEventListener ("st_host_sound_remove", [this] (const juce::var& v) { if (proc.host) proc.host->removeSound (v.getProperty ("plugin", "").toString(), v.getProperty ("name", "").toString()); })
        .withEventListener ("st_host_fx_load", [this] (const juce::var& v) { if (proc.host) proc.host->fxLoad ((int) v.getProperty ("t", 0), (int) v.getProperty ("slot", 0), v.getProperty ("id", "").toString(), v.getProperty ("state", "").toString()); })
        .withEventListener ("st_host_fx_open", [this] (const juce::var& v) { if (proc.host) proc.host->fxOpen ((int) v.getProperty ("t", 0), (int) v.getProperty ("slot", 0)); })
        .withEventListener ("st_host_fx_state", [this] (const juce::var& v)
        {
            if (! proc.host) return;
            const int t = (int) v.getProperty ("t", 0), slot = (int) v.getProperty ("slot", 0);
            auto* o = new juce::DynamicObject();
            o->setProperty ("t", t); o->setProperty ("slot", slot); o->setProperty ("b64", proc.host->fxState (t, slot));
            browser.emitEventIfBrowserIsVisible ("st_host_fx_stateis", juce::var (o));
        })
        .withEventListener ("st_bounce", [this] (const juce::var& v) { startBounce (v); })
        .withEventListener ("st_bounce_cancel", [this] (const juce::var&) { proc.cancelBounce(); })
        .withEventListener ("st_convert", [this] (const juce::var&) { convertAudio(); })
        .withEventListener ("st_host_test", [this] (const juce::var& v) { if (proc.host) proc.host->testNote ((int) v.getProperty ("ch", 0)); })
        .withEventListener ("st_host_note", [this] (const juce::var& v) { if (proc.host) proc.host->previewNote ((int) v.getProperty ("ch", 0), (int) v.getProperty ("m", 60), (int) v.getProperty ("vel", 80), (int) v.getProperty ("ms", 300)); })
        .withEventListener ("st_host_open", [this] (const juce::var& v) { if (proc.host) proc.host->openWindow ((int) v.getProperty ("ch", 0)); })
        .withEventListener ("st_host_state", [this] (const juce::var& v)
        {
            if (! proc.host) return;
            auto* o = new juce::DynamicObject();
            const int ch = (int) v.getProperty ("ch", 0);
            o->setProperty ("ch", ch); o->setProperty ("b64", proc.host->stateB64 (ch));
            browser.emitEventIfBrowserIsVisible ("st_host_stateis", juce::var (o));
        })
        .withEventListener ("st_take_start", [this] (const juce::var& v) { const auto in = v.getProperty ("input", "mix").toString(); takeInput = in == "in1" ? 1 : in == "in2" ? 2 : in == "stereo" ? 3 : 0; takePrint = (bool) v.getProperty ("print", false); proc.takePlayAt = -1.0; takeStart(); })
        // 10 Dec: a part on an outside synth: the MIDI outputs to pick from, and the parts that play on one
        .withEventListener ("st_ext_list", [this] (const juce::var&) { extList(); })
        .withEventListener ("st_ext", [this] (const juce::var& v) { extApply (v); })
        .withEventListener ("st_take_stop", [this] (const juce::var&) { takeStop(); })
        .withEventListener ("st_scan", [this] (const juce::var&) { scanLibrary(); })
        .withEventListener ("st_scan_load", [this] (const juce::var&) { loadLibraryScan(); })
        .withEventListener ("st_drag_audio", [this] (const juce::var& v) { dragAudio (v); })
        .withEventListener ("st_drag", [this] (const juce::var& v) { dragFile (v.getProperty ("name", "Semitone part.mid").toString(), v.getProperty ("b64", "").toString()); });
}

std::optional<juce::WebBrowserComponent::Resource> SemitoneEditor::getResource (const juce::String& url)
{
    const auto path = url.fromFirstOccurrenceOf ("/", false, false).upToFirstOccurrenceOf ("?", false, false);
    if (path.isEmpty() || path == "index.html")
    {
        // 12 Nov: a newer page in <app data>/Page/index.html is used instead of the built-in one, so the interface can be updated on this
        // computer without a build. One older than this app or plug-in is ignored, so an installed update always wins.
        {
            const auto local = st::files::appData().getChildFile ("Page").getChildFile ("index.html");
            const auto self = juce::File::getSpecialLocation (juce::File::currentExecutableFile);
            juce::MemoryBlock mb;
            if (local.existsAsFile() && local.getLastModificationTime() > self.getLastModificationTime() && local.loadFileAsData (mb) && mb.getSize() > 100000)
            {
                const auto* p = static_cast<const std::byte*> (mb.getData());
                return juce::WebBrowserComponent::Resource { std::vector<std::byte> (p, p + mb.getSize()), "text/html" };
            }
        }
        const auto* d = reinterpret_cast<const std::byte*> (BinaryData::index_html);
        return juce::WebBrowserComponent::Resource { std::vector<std::byte> (d, d + BinaryData::index_htmlSize), "text/html" };
    }
    if (path.startsWith ("takes/"))     // a finished take: only a plain file name in the Takes folder
    {
        // 5 Dec: the page escapes the name ("Take 2026-12-05 123456.wav" arrives as Take%202026...), so decode it
        // before looking for the file, then check the decoded name: it must not lead out of the Takes folder.
        const auto plain = st::takefile::plainName (path.fromFirstOccurrenceOf ("/", false, false).toStdString());
        const auto name = juce::String::fromUTF8 (plain.c_str(), (int) plain.size());
        juce::MemoryBlock mb;
        if (name.isEmpty() || name.containsAnyOf ("/\\:") || name.contains ("..")) return std::nullopt;
        const auto f = st::files::takesFolder().getChildFile (name);
        if (f.getParentDirectory() != st::files::takesFolder() || ! f.loadFileAsData (mb)) return std::nullopt;
        const auto* d = static_cast<const std::byte*> (mb.getData());
        return juce::WebBrowserComponent::Resource { std::vector<std::byte> (d, d + mb.getSize()), "audio/wav" };
    }
    return std::nullopt;
}

void SemitoneEditor::clipChunk (const juce::var& v)
{
    // {id, sr, frames, marks:[beat, sec, ...], part, parts, b64 (interleaved stereo int16, little endian)}
    const auto id = v.getProperty ("id", "").toString();
    const int part = (int) v.getProperty ("part", 0), parts = (int) v.getProperty ("parts", 1);
    if (id.isEmpty()) return;
    if (part == 0 || ! building || buildingId != id)
    {
        building = std::make_shared<st::Clip>();
        buildingId = id;
        building->sr = (int) v.getProperty ("sr", 48000);
        building->frames = juce::jlimit (0, 384000 * 900, (int) v.getProperty ("frames", 0));
        building->pcm.assign ((size_t) building->frames * 2, 0);
        building->mb.clear(); building->ms.clear();
        if (auto* mk = v.getProperty ("marks", juce::var()).getArray())
            for (int i = 0; i + 1 < mk->size(); i += 2) { building->mb.push_back ((double) (*mk)[i]); building->ms.push_back ((double) (*mk)[i + 1]); }
        buildingAt = 0;
    }
    const auto data = decode (v.getProperty ("b64", "").toString());
    const size_t n = juce::jmin ((size_t) data.getSize() / sizeof (int16_t), building->pcm.size() - (size_t) buildingAt);
    for (size_t i = 0; i < n; ++i)
    {
        const auto* b = static_cast<const juce::uint8*> (data.getData()) + i * 2;
        building->pcm[(size_t) buildingAt + i] = (int16_t) (b[0] | (b[1] << 8));
    }
    buildingAt += (juce::int64) n;
    if (part >= parts - 1)
    {
        proc.addClip (id, building);
        building.reset(); buildingId.clear();
        auto* o = new juce::DynamicObject();
        o->setProperty ("id", id);
        browser.emitEventIfBrowserIsVisible ("st_audio_got", juce::var (o));
    }
}

// 7 Dec: the app plays any MIDI keyboard you plug in, like FL, without ticking it in Audio device… (a JN-80 sat unticked).
// Each input is switched on once when it appears (and at start); one you untick in Audio device… stays off until it is
// unplugged. Virtual ports are left alone (loopback, loopMIDI, the port the app's MIDI goes out on, Semitone's own), so
// notes Semitone sends out never come straight back in. The page hears which are on through st_midi_inputs.
static bool midiPortSkip (const juce::String& n, const juce::String& outName)
{
    if (outName.isNotEmpty() && n == outName) return true;
    for (auto* w : { "loopback", "loopmidi", "loopbe", "loop devices", "service test", "semitone", "virtual", "rtpmidi", "microsoft gs" })
        if (n.containsIgnoreCase (w)) return true;
    return false;
}

void SemitoneEditor::midiKeyboardsOn()
{
   #if JucePlugin_Build_Standalone
    if (! proc.isStandalone()) return;
    auto* h = juce::StandalonePluginHolder::getInstance();
    if (h == nullptr) return;
    auto& dm = h->deviceManager;
    juce::String outName;
    const auto outId = dm.getDefaultMidiOutputIdentifier();
    if (outId.isNotEmpty())
        for (auto& d : juce::MidiOutput::getAvailableDevices()) if (d.identifier == outId) outName = d.name;
    juce::StringArray now, on, added;
    for (auto& d : juce::MidiInput::getAvailableDevices())
    {
        now.add (d.identifier);
        if (! midiSeen.contains (d.identifier) && ! dm.isMidiInputDeviceEnabled (d.identifier) && ! midiPortSkip (d.name, outName))
        {
            dm.setMidiInputDeviceEnabled (d.identifier, true);
            bootMark ("MIDI keyboard switched on: " + d.name);
            if (dm.isMidiInputDeviceEnabled (d.identifier)) added.add (d.name);
        }
        if (dm.isMidiInputDeviceEnabled (d.identifier)) on.add (d.name);
    }
    midiSeen = now;
    if (on == midiSaid && added.isEmpty() && ! midiTell) return;
    midiSaid = on; midiTell = false;
    juce::Array<juce::var> a, b;
    for (auto& n : on) a.add (n);
    for (auto& n : added) b.add (n);
    auto* o = new juce::DynamicObject(); o->setProperty ("on", a); o->setProperty ("added", b);
    browser.emitEventIfBrowserIsVisible ("st_midi_inputs", juce::var (o));
   #endif
}

// The app goes properly full screen. A plug-in lives in the host's window, so it grows to fill the screen and back.
void SemitoneEditor::showAudioSettings()
{
   #if JucePlugin_Build_Standalone
    if (auto* h = juce::StandalonePluginHolder::getInstance()) h->showAudioSettingsDialog();
   #endif
}

// The page has its own menu bar, with Options in it, so the toolkit's lone Options button in the title bar goes.
void SemitoneEditor::hideTitleOptions()
{
    if (! proc.isStandalone()) return;
    if (auto* top = getTopLevelComponent())
        for (auto* c : top->getChildren())
            if (auto* b = dynamic_cast<juce::TextButton*> (c))
                if (b->getButtonText() == "Options") b->setVisible (false);
}

void SemitoneEditor::toggleFullScreen()
{
    if (proc.isStandalone())
    {
        if (auto* w = dynamic_cast<juce::ResizableWindow*> (getTopLevelComponent())) w->setFullScreen (! w->isFullScreen());
        return;
    }
    if (! sizeBeforeFull.isEmpty()) { setSize (sizeBeforeFull.getWidth(), sizeBeforeFull.getHeight()); sizeBeforeFull = {}; return; }
    if (auto* d = juce::Desktop::getInstance().getDisplays().getDisplayForRect (getScreenBounds()))
    {
        sizeBeforeFull = getLocalBounds();
        setSize (d->userArea.getWidth(), d->userArea.getHeight() - 40);
    }
}

void SemitoneEditor::timerCallback()
{
   #if JUCE_WINDOWS
    // Space while one of our plug-in windows is in front plays or stops the song, like FL (the plug-in keeps the key otherwise)
    {
        static juce::DynamicLibrary u32 ("user32.dll");
        using GetKey = short (__stdcall*) (int);
        static auto gk = (GetKey) u32.getFunction ("GetAsyncKeyState");
        const bool down = gk != nullptr && (gk (0x20) & 0x8000) != 0;
        if (down && ! spaceWasDown && proc.host && proc.host->hostWindowFront())
        {
            auto* o = new juce::DynamicObject(); o->setProperty ("k", "space");
            browser.emitEventIfBrowserIsVisible ("st_key", juce::var (o));
        }
        spaceWasDown = down;
    }
   #endif
    if (! shown)
    {
        repaint();
        if (ticks > 60 * 20) reveal();    // never leave the window stuck on the loading screen
    }
    if ((ticks % 4) == 0)
    {
        const float l = proc.takePeakL(), r = proc.takePeakR(), inPeak = proc.takeRecorder.active() ? proc.takeRecorder.takePeak() : 0.0f;
        juce::Array<juce::var> chs; float most = juce::jmax (l, r, proc.takeRecorder.active() ? 1.0e-4f : 0.0f);
        for (int c = 0; c < st::kChans; ++c) { const float p = c == 16 ? 0.0f : proc.takeChannelPeak (c); most = juce::jmax (most, p); chs.add ((double) p); }   // 17 and up: buses and returns
        if (most > 0 || meterWas > 0)
        {
            auto* o = new juce::DynamicObject(); o->setProperty ("l", (double) l); o->setProperty ("r", (double) r); o->setProperty ("ch", chs);
            if (proc.takeRecorder.active()) o->setProperty ("in", (double) inPeak);
            {   // strip compressors: [channel, reduction dB, peak in, peak out]
                juce::Array<juce::var> pcs;
                for (int c = 0; c < st::kChans; ++c) { float g, a, b; if (proc.takeCompMeter (c, g, a, b)) pcs.add (juce::Array<juce::var> { c, (double) g, (double) a, (double) b }); }
                if (! pcs.isEmpty()) o->setProperty ("pc", pcs);
            }
            { const float k = proc.takeLoudness(); if (k >= 0) o->setProperty ("k", (double) k); }
            {   // 21 Dec: the visualiser's bands (dB, 30 Hz to 16 kHz), of everything the app plays
                float db[st::Spectrum::numBands];
                if (proc.takeSpectrum (db)) { juce::Array<juce::var> sp; for (float v : db) sp.add (juce::roundToInt (juce::jmax (-120.0f, v) * 10) / 10.0); o->setProperty ("sp", sp); }
            }
            browser.emitEventIfBrowserIsVisible ("st_peak", juce::var (o));
        }
        meterWas = most;
    }
    if ((ticks % 60) == 0) proc.releaseRetired();
    if (proc.host && (ticks % 30) == 0) proc.host->pollBad();
    if (proc.host && proc.host->extMask() != 0 && (ticks % 60) == 0) extLatency();   // the device's delay, for lining up an outside synth
    if (pageReady && (ticks % 30) == 0 && proc.stateLoads() != loadsSeen) sendInit (true);
    if (proc.isStandalone() && (ticks % 20) == 0 && ! st::files::secondCopy())
    {
        const auto ask = st::files::comeForwardFile();      // a second copy was opened: show this one instead
        if (ask.existsAsFile() && ask.deleteFile()) comeForward();
    }
    if (proc.host && (ticks % 30) == 0 && proc.host->latencySamples() != lastHostLatency)
    {
        lastHostLatency = proc.host->latencySamples();
        auto* o = new juce::DynamicObject(); o->setProperty ("seconds", lastHostLatency / juce::jmax (1.0, proc.getSampleRate()));
        browser.emitEventIfBrowserIsVisible ("st_host_latency", juce::var (o));
    }
    if (proc.host && proc.host->learning() >= 0 && (ticks % 3) == 0)
    {
        const int ch = proc.host->learning(); int i = -1; juce::String name; float value = 0;
        if (proc.host->learnPoll (i, name, value))
        {
            auto* o = new juce::DynamicObject();
            o->setProperty ("ch", ch); o->setProperty ("i", i); o->setProperty ("name", name); o->setProperty ("v", value);
            browser.emitEventIfBrowserIsVisible ("st_host_learned", juce::var (o));
        }
    }
    // standalone app: once the page shows, maximise the window (with the taskbar, not full screen), once per launch.
    // Done from the timer because at reveal() the editor may not sit in its window yet (the first try, in hideTitleOptions, had no effect).
    if (proc.isStandalone() && shown && ! openedBig && ticks > 30)
    {
        openedBig = true;
        // Open the way it was left: windowed at its own size and place, or maximised (also the first time).
        auto* win = dynamic_cast<juce::ResizableWindow*> (getTopLevelComponent());
        const auto left = juce::JSON::parse (prefsFile()).getProperty ("appWindow", {}).toString();
        const bool windowed = left.isNotEmpty() && ! left.startsWithIgnoreCase ("fs");
        if (win != nullptr && left.isNotEmpty()) win->restoreWindowStateFromString (windowed ? left : left.substring (3));
        windowWas = left;
        if (! windowed)
        {
        // No title-bar changes here: they make JUCE rebuild the native window, and the web view inside it is lost (a white window, 11 Nov build).
       #if JUCE_WINDOWS
        if (auto* peer = getTopLevelComponent()->getPeer())
        {
            static juce::DynamicLibrary user32 ("user32.dll");
            using ShowFn = int (__stdcall*) (void*, int);
            if (auto fn = (ShowFn) user32.getFunction ("ShowWindow")) fn (peer->getNativeHandle(), 3 /* SW_MAXIMIZE */);
        }
       #else
        if (auto* w = dynamic_cast<juce::ResizableWindow*> (getTopLevelComponent())) if (! w->isFullScreen()) w->setFullScreen (true);
       #endif
        }
    }
    if (proc.isStandalone() && openedBig && (ticks % 60) == 0)
        if (auto* w = dynamic_cast<juce::ResizableWindow*> (getTopLevelComponent()))
            if (! w->isMinimised() && ! w->isKioskMode())
            {
                const auto now = w->getWindowStateAsString();
                if (now != windowWas)
                {
                    windowWas = now;
                    auto* o = new juce::DynamicObject(); o->setProperty ("key", "appWindow"); o->setProperty ("value", now);
                    setPref (juce::var (o));
                }
            }
    // standalone app: keep a crash-safe autosave of the song, every couple of seconds while it changes
    if (proc.isStandalone() && (ticks % 120) == 0)
    {
        const bool ok = proc.writeAutosave();
        if (! ok && ! autosaveSaid)
        {
            auto* o = new juce::DynamicObject(); o->setProperty ("ok", false); o->setProperty ("autosave", true);
            browser.emitEventIfBrowserIsVisible ("st_song_saved", juce::var (o));
        }
        autosaveSaid = ! ok;
    }

    // FL Studio automating "Macro 1-8": tell the page, so the lanes show "FL is automating this"
    for (int i = 0; i < 8; ++i)
        if (proc.macroIsHost (i) && std::abs (proc.macroValue (i) - sentMacro[(size_t) i]) > 0.0005f)
        {
            sentMacro[(size_t) i] = proc.macroValue (i);
            auto* o = new juce::DynamicObject();
            o->setProperty ("i", i); o->setProperty ("v", sentMacro[(size_t) i]);
            browser.emitEventIfBrowserIsVisible ("st_macro_host", juce::var (o));
        }
    // notes played into the plugin
    pumpMidi();
    // 28 Dec: the part you play live has every key ready in the app's engine: the page stops playing those keys itself
    if (proc.liveReady.load() != liveReadySent)
    {
        liveReadySent = proc.liveReady.load();
        auto* o = new juce::DynamicObject(); o->setProperty ("ch", liveReadySent);
        browser.emitEventIfBrowserIsVisible ("st_live_ready", juce::var (o));
    }

    // transport for the interface: playhead, tempo, whether the host is playing
    auto* o = new juce::DynamicObject();
    o->setProperty ("playing", proc.uiPlaying.load());
    o->setProperty ("ppq", proc.uiPpq.load());
    o->setProperty ("bpm", proc.uiBpm.load());
    o->setProperty ("hostTransport", proc.uiHostHasTransport.load());
    const bool playing = proc.uiPlaying.load();
    ++ticks;
    if ((playing && (ticks % 2) == 0) || playing != lastPlaying || (ticks % 30) == 0)
        browser.emitEventIfBrowserIsVisible ("st_host", juce::var (o));
    else
        delete o;
    lastPlaying = playing;
}

juce::MemoryBlock SemitoneEditor::decode (const juce::String& base64)
{
    juce::MemoryOutputStream mo;
    juce::Base64::convertFromBase64 (mo, base64);
    return mo.getMemoryBlock();
}

void SemitoneEditor::saveFile (const juce::String& name, const juce::String& base64)
{
    const auto data = decode (base64);
    const auto folder = juce::File::getSpecialLocation (juce::File::userDocumentsDirectory).getChildFile ("Semitone Studio").getChildFile ("Exports");
    folder.createDirectory();
    chooser = std::make_unique<juce::FileChooser> ("Save " + name, folder.getChildFile (juce::File::createLegalFileName (name)), "*" + juce::File (name).getFileExtension());
    chooser->launchAsync (juce::FileBrowserComponent::saveMode | juce::FileBrowserComponent::canSelectFiles | juce::FileBrowserComponent::warnAboutOverwriting,
                          [this, data] (const juce::FileChooser& fc) {
                              const auto f = fc.getResult();
                              auto* o = new juce::DynamicObject();
                              if (f != juce::File() && st::files::writeBytes (f, data.getData(), data.getSize()))
                              {
                                  o->setProperty ("ok", true);
                                  o->setProperty ("path", f.getFullPathName());
                                  f.revealToUser();
                              }
                              else o->setProperty ("ok", false);
                              browser.emitEventIfBrowserIsVisible ("st_saved", juce::var (o));
                          });
}

void SemitoneEditor::dragFile (const juce::String& name, const juce::String& base64)
{
    // write the part to a temp file, then start a real OS drag the DAW accepts (FL Studio: drop MIDI on the Channel Rack)
    const auto f = dragDir().getChildFile (juce::File::createLegalFileName (name));
    const auto data = decode (base64);
    if (! f.replaceWithData (data.getData(), data.getSize())) { dragDone (false, "write"); return; }
    startDrag (f);
}

juce::File SemitoneEditor::dragDir()
{
    const auto dir = juce::File::getSpecialLocation (juce::File::tempDirectory).getChildFile ("SemitoneStudioDrag");
    dir.createDirectory();
    return dir;
}

void SemitoneEditor::dragDone (bool ok, const juce::String& why)
{
    auto* o = new juce::DynamicObject();
    o->setProperty ("ok", ok);
    o->setProperty ("why", why);
    browser.emitEventIfBrowserIsVisible ("st_dragdone", juce::var (o));
}

void SemitoneEditor::startDrag (const juce::File& f)
{
    bool ok = false;
    juce::String why;
   #if JUCE_MAC
    void* view = getPeer() != nullptr ? getPeer()->getNativeHandle() : nullptr;
    const auto r = st::startMacFileDrag (view, f.getFullPathName());
    ok = r == st::DragResult::started;
    if (! ok) why = r == st::DragResult::released ? "released" : r == st::DragResult::refused ? "refused" : "failed";
   #else
    // Windows: the drag only works while the button is still held (the web view asked for it by message)
    if (! juce::ModifierKeys::getCurrentModifiersRealtime().isLeftButtonDown())
        why = "released";
    else
    {
        ok = juce::DragAndDropContainer::performExternalDragDropOfFiles ({ f.getFullPathName() }, true, this);
        if (! ok) why = "failed";
    }
   #endif
    dragDone (ok, why);
}

// Song sections as audio: the clips the plugin already plays, cut to each section's exact length
// (no pre-roll, no tail) so sections dropped side by side on the DAW timeline line up bar for bar.
void SemitoneEditor::dragAudio (const juce::var& v)
{
    const auto name = juce::File::createLegalFileName (v.getProperty ("name", "Semitone section").toString()) + ".wav";
    std::vector<std::pair<std::shared_ptr<const st::Clip>, double>> parts;
    int sr = 0;
    if (auto* items = v.getProperty ("items", juce::var()).getArray())
        for (const auto& it : *items)
        {
            auto c = proc.findClip (it.getProperty ("id", "").toString());
            if (! c || (sr != 0 && c->sr != sr)) { dragDone (false, "notready"); return; }
            sr = c->sr;
            parts.push_back ({ c, (double) it.getProperty ("beats", 0.0) });
        }
    if (parts.empty() || sr <= 0) { dragDone (false, "notready"); return; }

    const double bpm = juce::jmax (20.0, (double) v.getProperty ("bpm", 120.0));
    std::vector<std::pair<int, int>> spans;   // [from, to) frames of each clip
    int total = 0;
    for (auto& [c, beats] : parts)
    {
        const int a = juce::jlimit (0, c->frames, (int) std::lround (c->secondsAt (0.0, bpm) * c->sr));
        const int b = juce::jlimit (a, c->frames, (int) std::lround (c->secondsAt (beats, bpm) * c->sr));
        spans.push_back ({ a, b });
        total += b - a;
    }
    juce::AudioBuffer<float> buf (2, juce::jmax (1, total));
    int at = 0;
    constexpr float k = 1.0f / 32768.0f;
    for (size_t i = 0; i < parts.size(); ++i)
    {
        const auto* d = parts[i].first->pcm.data();
        for (int f = spans[i].first; f < spans[i].second; ++f, ++at)
        {
            buf.setSample (0, at, d[(size_t) f * 2] * k);
            buf.setSample (1, at, d[(size_t) f * 2 + 1] * k);
        }
    }
    // a few milliseconds of fade at each end so a cut never clicks
    const int fade = juce::jmin (total / 2, (int) (0.004 * sr));
    if (fade > 0) { buf.applyGainRamp (0, fade, 0.0f, 1.0f); buf.applyGainRamp (total - fade, fade, 1.0f, 0.0f); }

    const auto f = dragDir().getChildFile (name);
    f.deleteFile();
    {
        juce::WavAudioFormat wav;
        std::unique_ptr<juce::OutputStream> os (f.createOutputStream().release());
        if (os == nullptr) { dragDone (false, "write"); return; }
        std::unique_ptr<juce::AudioFormatWriter> w (wav.createWriterFor (os.get(), sr, 2, 24, {}, 0));
        if (w == nullptr) { dragDone (false, "write"); return; }
        os.release();   // the writer owns the stream now
        if (! w->writeFromAudioSampleBuffer (buf, 0, total)) { dragDone (false, "write"); return; }
    }
    startDrag (f);
}

// Runs on its own thread: walking plug-in folders can take a few seconds. Only starts when the user asks.
void SemitoneEditor::scanLibrary()
{
    juce::Component::SafePointer<SemitoneEditor> self (this);
    juce::Thread::launch ([self]
    {
        const auto json = st::libscan::scanToJson();
        juce::MessageManager::callAsync ([self, json] { if (self != nullptr) self->scanDone (json); });
    });
}

void SemitoneEditor::loadLibraryScan()
{
    if (st::libscan::file().existsAsFile())
        scanDone (st::libscan::file().loadFileAsString());
}

static juce::File exportsDir() { return juce::File::getSpecialLocation (juce::File::userDocumentsDirectory).getChildFile ("Semitone Studio").getChildFile ("Exports"); }

// st_bounce: one WAV through the app's own mix, your plug-ins included. 5 Dec: {name, folder (inside Exports), from, to (beats),
// solo [channels] + trans (stems), dry, bits, sr, tail, norm, i, n}; the page asks once per file and waits for st_bounce_done.
// 6 Dec (render a track to audio, FL's Consolidate): take = write it in the Takes folder, so it plays as a take of the song (done carries
// file, its plain name); back = a temporary file whose bytes go to the page as st_bounce_data {id, name, i, n, b64} before done, then deleted.
void SemitoneEditor::startBounce (const juce::var& v)
{
    if (bouncing.exchange (true)) return;
    const bool toTakes = (bool) v.getProperty ("take", false), back = ! toTakes && (bool) v.getProperty ("back", false);
    const auto backId = v.getProperty ("id", "render").toString();
    const auto legal = juce::File::createLegalFileName (v.getProperty ("folder", "").toString().trim());
    const auto folder = toTakes ? st::files::takesFolder()
                      : back ? juce::File::getSpecialLocation (juce::File::tempDirectory)
                      : legal.isEmpty() || legal == "." || legal == ".." ? exportsDir() : exportsDir().getChildFile (legal);
    auto name = juce::File::createLegalFileName (v.getProperty ("name", "Semitone song").toString().trim());
    if (name.endsWithIgnoreCase (".wav")) name = name.dropLastCharacters (4);
    if (name.trim().isEmpty() || name == "." || name == "..") name = "Semitone song";
    folder.createDirectory();
    const auto file = folder.getNonexistentChildFile (name, ".wav");
    SemitoneProcessor::BounceJob job;
    job.bpm = (double) v.getProperty ("bpm", 120.0);
    job.from = (double) v.getProperty ("from", 0.0);
    job.to = v.hasProperty ("to") ? (double) v.getProperty ("to", 0.0) : (double) v.getProperty ("beats", 0.0);
    if (auto* t = v.getProperty ("tempo", juce::var()).getArray())
        for (int i = 0; i + 1 < t->size(); i += 2) job.tempo.push_back ({ (double) (*t)[i], (double) (*t)[i + 1] });
    if (auto* s = v.getProperty ("solo", juce::var()).getArray())
    {
        for (const auto& c : *s) { const int ch = (int) c; if (st::partCh (ch)) job.solo |= st::chBit (ch); }
        if ((bool) v.getProperty ("trans", false)) job.solo |= st::chBit (st::kMaster);
        if (job.solo == 0) job.solo = st::chBit (63);   // parts alone, but none of them plays here: silence, never the whole mix
    }
    job.dry = (bool) v.getProperty ("dry", false);
    job.bits = (int) v.getProperty ("bits", 24);
    job.rate = (double) v.getProperty ("sr", 0.0);
    job.tail = v.hasProperty ("tail") ? (double) v.getProperty ("tail", -1.0) : -1.0;
    job.norm = (bool) v.getProperty ("norm", false);
    job.pre = (bool) v.getProperty ("pre", false);   // 6 Dec: before the master (render a track to audio); needs dry too
    const int fileNo = (int) v.getProperty ("i", 0), files = (int) v.getProperty ("n", 1);
    juce::Component::SafePointer<SemitoneEditor> self (this);
    auto say = [self] (const char* id, juce::var o) { juce::MessageManager::callAsync ([self, id, o] { if (self != nullptr) self->browser.emitEventIfBrowserIsVisible (id, o); }); };
    auto& p = proc;
    proc.runBounce ([&p, self, file, job, fileNo, files, say, toTakes, back, backId]
    {
        int last = -1;
        const bool ok = p.bounce (file, job, [&] (float f)
        {
            const int pct = (int) (f * 100);
            if (pct != last)
            {
                last = pct;
                auto* o = new juce::DynamicObject();
                o->setProperty ("pct", pct); o->setProperty ("frac", (double) f); o->setProperty ("i", fileNo); o->setProperty ("n", files);
                say ("st_bounce_progress", juce::var (o));
            }
        });
        // a stem with nothing playing in it gets no file, as the page does for the stems it renders itself
        const bool silent = ok && job.solo != 0 && p.lastBouncePeak() < 1.0e-5f;
        if (silent) file.deleteFile();
        auto* o = new juce::DynamicObject();
        o->setProperty ("ok", ok); o->setProperty ("path", file.getFullPathName()); o->setProperty ("i", fileNo); o->setProperty ("n", files);
        if (silent) o->setProperty ("silent", true);
        if (toTakes && ok && ! silent) o->setProperty ("file", file.getFileName());
        o->setProperty ("cancelled", ! ok && p.bounceCancelled());
        const bool send = back && ok && ! silent;
        juce::MessageManager::callAsync ([self, o = juce::var (o), file, back, send, backId]
        {
            if (self != nullptr && send) self->loopSend (backId, file, "st_bounce_data");
            if (back) file.deleteFile();
            if (self != nullptr) { self->bouncing = false; self->browser.emitEventIfBrowserIsVisible ("st_bounce_done", o); }
        });
    });
}

#if JUCE_WINDOWS
// Windows Media files are read through COM, which a new thread must switch on for itself (ole32 by name: no windows.h here)
namespace
{
    struct ComScope
    {
        ComScope()
        {
            static juce::DynamicLibrary ole ("ole32.dll");
            using Init = long (__stdcall*) (void*, unsigned long);
            if (auto f = (Init) ole.getFunction ("CoInitializeEx")) on = f (nullptr, 0x2 /* COINIT_APARTMENTTHREADED */) >= 0;
            done = (Done) ole.getFunction ("CoUninitialize");
        }
        ~ComScope() { if (on && done != nullptr) done(); }
        using Done = void (__stdcall*)();
        bool on = false;
        Done done = nullptr;
    };
}
#endif

// st_convert: pick audio files (MP3, M4A, FLAC, OGG, AIFF, WAV...) and save each as a WAV in Exports/Converted to WAV.
// Replies st_convert_started {n}, st_convert_progress {i, n, name} and st_convert_done {ok, files, failed, folder, cancelled, page}.
// A file the app can't open (M4A and AAC on Windows) goes to the page instead: its bytes as st_convert_data {id, name, i, n, b64}
// (loopSend), sent before st_convert_done, whose `page` lists [{id, name}]; the page decodes and saves those itself.
void SemitoneEditor::convertAudio()
{
    if (converting.exchange (true)) return;
    juce::AudioFormatManager fm;
    fm.registerBasicFormats();
    auto types = fm.getWildcardForAllFormats();
    for (auto ext : { "*.m4a", "*.aac", "*.mp4", "*.opus", "*.oga", "*.mp3", "*.flac", "*.ogg" })
        if (! types.containsIgnoreCase (ext)) types << ";" << ext;
    chooser = std::make_unique<juce::FileChooser> ("Pick audio files to save as WAV", juce::File::getSpecialLocation (juce::File::userMusicDirectory), types);
    juce::Component::SafePointer<SemitoneEditor> self (this);
    chooser->launchAsync (juce::FileBrowserComponent::openMode | juce::FileBrowserComponent::canSelectFiles | juce::FileBrowserComponent::canSelectMultipleItems,
                          [self] (const juce::FileChooser& fc)
    {
        if (self == nullptr) return;
        const auto files = fc.getResults();
        if (files.isEmpty())
        {
            self->converting = false;
            auto* o = new juce::DynamicObject(); o->setProperty ("ok", false); o->setProperty ("cancelled", true);
            self->browser.emitEventIfBrowserIsVisible ("st_convert_done", juce::var (o));
            return;
        }
        { auto* o = new juce::DynamicObject(); o->setProperty ("n", files.size()); self->browser.emitEventIfBrowserIsVisible ("st_convert_started", juce::var (o)); }
        juce::Thread::launch ([self, files]
        {
           #if JUCE_WINDOWS
            ComScope com;
           #endif
            juce::AudioFormatManager formats;
            formats.registerBasicFormats();
            const auto dir = exportsDir().getChildFile ("Converted to WAV");
            dir.createDirectory();
            juce::Array<juce::var> made, failed;
            juce::Array<juce::File> toPage;
            for (int k = 0; k < files.size(); ++k)
            {
                const auto f = files[k];
                {
                    auto* o = new juce::DynamicObject(); o->setProperty ("i", k); o->setProperty ("n", files.size()); o->setProperty ("name", f.getFileName());
                    juce::MessageManager::callAsync ([self, o = juce::var (o)] { if (self != nullptr) self->browser.emitEventIfBrowserIsVisible ("st_convert_progress", o); });
                }
                std::unique_ptr<juce::AudioFormatReader> r (formats.createReaderFor (f));
                auto stem = juce::File::createLegalFileName (f.getFileNameWithoutExtension()).trim();
                if (stem.isEmpty()) stem = "Converted";
                const auto out = dir.getNonexistentChildFile (stem, ".wav");
                bool ok = false;
                if (r != nullptr && r->lengthInSamples > 0 && r->sampleRate > 0 && r->numChannels > 0 && r->numChannels <= 8)
                {
                    // the same sample rate and channels; 24-bit unless the original had 16 or fewer
                    const int bits = r->usesFloatingPointData || r->bitsPerSample > 16 ? 24 : 16;
                    if (auto os = out.createOutputStream())
                    {
                        juce::WavAudioFormat wav;
                        std::unique_ptr<juce::AudioFormatWriter> w (wav.createWriterFor (os.get(), r->sampleRate, r->numChannels, bits, {}, 0));
                        if (w != nullptr)
                        {
                            os.release();   // the writer owns the stream now
                            ok = w->writeFromAudioReader (*r, 0, r->lengthInSamples);
                        }
                    }
                }
                if (ok) made.add (out.getFullPathName());
                else if (r == nullptr && f.getSize() > 0 && f.getSize() < 400 * 1024 * 1024) { out.deleteFile(); toPage.add (f); }
                else { out.deleteFile(); failed.add (f.getFileName()); }
            }
            auto* o = new juce::DynamicObject();
            o->setProperty ("ok", ! made.isEmpty()); o->setProperty ("files", juce::var (made)); o->setProperty ("failed", juce::var (failed));
            o->setProperty ("folder", dir.getFullPathName());
            const bool show = ! made.isEmpty() && toPage.isEmpty();   // with files for the page, the page opens the folder when it is done
            juce::MessageManager::callAsync ([self, o = juce::var (o), dir, show, toPage]
            {
                if (self == nullptr) return;
                self->converting = false;
                juce::Array<juce::var> page;
                for (int k = 0; k < toPage.size(); ++k)
                {
                    const auto id = "conv" + juce::String (k);
                    self->loopSend (id, toPage[k], "st_convert_data");
                    auto* x = new juce::DynamicObject(); x->setProperty ("id", id); x->setProperty ("name", toPage[k].getFileName());
                    page.add (juce::var (x));
                }
                if (auto* d = o.getDynamicObject()) d->setProperty ("page", juce::var (page));
                self->browser.emitEventIfBrowserIsVisible ("st_convert_done", o);
                if (show) dir.revealToUser();
            });
        });
    });
}

void SemitoneEditor::sendHostList()
{
    if (! proc.host) return;
    auto* o = new juce::DynamicObject();
    o->setProperty ("list", proc.host->listVar()); o->setProperty ("effects", proc.host->effectsVar()); o->setProperty ("scanning", proc.host->scanning); o->setProperty ("name", proc.host->scanningName); o->setProperty ("progress", proc.host->progress);
    o->setProperty ("bridge", proc.host != nullptr && proc.host->hasBridge());
    browser.emitEventIfBrowserIsVisible ("st_host_plugins", juce::var (o));
}

void SemitoneEditor::scanDone (const juce::String& json)
{
    auto* o = new juce::DynamicObject();
    o->setProperty ("json", json);
    browser.emitEventIfBrowserIsVisible ("st_scan_done", juce::var (o));
}

// Desktop app only: the page shows the take, the app records it. Inside a DAW the DAW records.
void SemitoneEditor::takeStart()
{
    juce::Component::SafePointer<SemitoneEditor> self (this);
    juce::RuntimePermissions::request (juce::RuntimePermissions::recordAudio, [self] (bool granted)
    {
        if (self != nullptr) self->takeOpenInput (granted);
    });
}

// The input stays closed until the first take (or an outside synth on a part), so opening the app never waits on the microphone permission.
// 10 Dec: shared by takes and outside synths. Switches on inputs 1 + 2 of the audio device and says how it went in o: inputDevice, err,
// and why (device, noinput, nochannels, notapp) when no input is on. Returns the input channels the device has switched on.
int SemitoneEditor::inputsOn (juce::DynamicObject& o)
{
    int live = 0;
   #if JucePlugin_Build_Standalone
    auto* h = juce::StandalonePluginHolder::getInstance();
    if (h != nullptr && proc.isStandalone())
    {
        auto liveInputs = [h]
        {
            auto* dev = h->deviceManager.getCurrentAudioDevice();
            return dev != nullptr ? dev->getActiveInputChannels().countNumberOfSetBits() : 0;
        };
        // The app starts with no input device at all (its input bus is off until the first take), so
        // "use the default input channels" alone opens nothing: name the Mac's default input device too.
        if (proc.getTotalNumInputChannels() == 0 || liveInputs() == 0)
        {
            h->stopPlaying();
            if (auto* bus = proc.getBus (true, 0)) bus->enable (true);
            auto setup = h->deviceManager.getAudioDeviceSetup();
            const auto before = setup;
            if (setup.inputDeviceName.isEmpty())
                if (auto* type = h->deviceManager.getCurrentDeviceTypeObject())
                {
                    type->scanForDevices();
                    const auto names = type->getDeviceNames (true);
                    if (! names.isEmpty())
                        setup.inputDeviceName = names[juce::jlimit (0, names.size() - 1, type->getDefaultDeviceIndex (true))];
                }
            // 5 Dec: ask for the input channels by number. "Use the default input channels" means as many as the app needed
            // when it started, which is none (its input bus is off until the first take), so the Focusrite opened with every
            // input switched off and no take could start. Inputs 1 + 2 (or input 1 on a one-input device) are what
            // every input choice reads from; this is the same as ticking them in Audio and MIDI settings.
            auto deviceInputs = [h]
            {
                auto* dev = h->deviceManager.getCurrentAudioDevice();
                return dev != nullptr ? dev->getInputChannelNames().size() : 0;
            };
            auto openWith = [h, &setup] (int n)
            {
                setup.useDefaultInputChannels = false;
                setup.inputChannels.clear();
                if (n > 0) setup.inputChannels.setRange (0, n, true);
                return h->deviceManager.setAudioDeviceSetup (setup, true);
            };
            // the open device already is this input: it says how many channels it has. Otherwise ask for two (a one-input
            // device ignores the second) and look again once it is open.
            const int had = setup.inputDeviceName == before.inputDeviceName ? deviceInputs() : 0;
            auto err = openWith (st::takefile::inputsWanted (had > 0 ? had : 2));
            if (err.isEmpty() && liveInputs() == 0 && deviceInputs() > 0)
                err = openWith (st::takefile::inputsWanted (deviceInputs()));
            if (err.isNotEmpty())
            {
                // 25 Nov: JUCE closes the speakers too when the microphone can't open, and everything played silently after that
                o.setProperty ("err", err);
                if (auto* bus = proc.getBus (true, 0)) bus->enable (false);
                const auto back = h->deviceManager.setAudioDeviceSetup (before, true);
                if (back.isNotEmpty()) h->deviceManager.initialiseWithDefaultDevices (0, 2);
            }
            h->startPlaying();
        }
        h->getMuteInputValue().setValue (false);    // the input only goes to the file: nothing reaches the speakers
        live = liveInputs();
        const bool ok = proc.getTotalNumInputChannels() > 0 && live > 0;
        const auto inName = h->deviceManager.getAudioDeviceSetup().inputDeviceName;
        o.setProperty ("inputDevice", inName);
        // a plain reason the page can show when the take can't start
        if (! ok)
            o.setProperty ("why", o.hasProperty ("err") ? juce::String ("device")
                                 : inName.isEmpty() ? juce::String ("noinput")
                                 : juce::String ("nochannels"));
        return live;
    }
   #endif
    o.setProperty ("why", "notapp");
    return live;
}

void SemitoneEditor::takeOpenInput (bool granted)
{
    auto* o = new juce::DynamicObject();
    int live = 0;
    if (granted) live = inputsOn (*o);
    else o->setProperty ("why", "denied");
    bool ok = ! o->hasProperty ("why");
    if (takePrint) o->setProperty ("print", true);   // 10 Dec: printing an outside synth (the page's own take handlers leave it alone)
    if (ok)
    {
        const auto now = juce::Time::getCurrentTime();
        const auto name = st::takefile::newName (now.getYear(), now.getMonth() + 1, now.getDayOfMonth(), now.getHours(), now.getMinutes(), now.getSeconds());
        takeFile = st::files::takesFolder().getNonexistentChildFile (juce::String (name), ".wav", false);
        ok = proc.takeRecorder.start (takeFile.getFullPathName().toStdString(), proc.getSampleRateNow(), takeInput);
        if (! ok) o->setProperty ("why", "file");
    }
    o->setProperty ("inputs", live);                                     // input channels the device really has switched on
    o->setProperty ("busInputs", proc.getTotalNumInputChannels());
    o->setProperty ("chans", proc.takeRecorder.channels());
    o->setProperty ("ok", ok);
    browser.emitEventIfBrowserIsVisible ("st_take_started", juce::var (o));
}

void SemitoneEditor::takeStop()
{
    const auto res = proc.takeRecorder.stop();
    auto* o = new juce::DynamicObject();
    double inLat = 0;
   #if JucePlugin_Build_Standalone
    if (auto* h = juce::StandalonePluginHolder::getInstance())
        if (auto* dev = h->deviceManager.getCurrentAudioDevice())
            inLat = (dev->getInputLatencyInSamples() + dev->getCurrentBufferSizeSamples()) / juce::jmax (1.0, dev->getCurrentSampleRate());
   #endif
    o->setProperty ("file", takeFile.getFileName());
    o->setProperty ("frames", (double) res.frames);
    o->setProperty ("dropped", (double) (res.dropped + (res.failed ? 1 : 0)));   // a full disk loses audio as well: the page says so either way
    if (res.failed) o->setProperty ("failed", true);
    o->setProperty ("inLat", inLat);
    // 10 Dec: seconds into the file where the song started playing (a print lines its audio up by this), -1 if it didn't
    { const double pa = proc.takePlayAt.load(); o->setProperty ("playAt", pa >= 0 ? pa / juce::jmax (1.0, proc.getSampleRateNow()) : -1.0); }
    if (takePrint) o->setProperty ("print", true);
    takePrint = false;
    browser.emitEventIfBrowserIsVisible ("st_take_done", juce::var (o));
}

// ---------- 10 Dec: a part on an outside synth (Jamie's JN-80), like FL Studio's MIDI Out channel plus an audio input ----------
// st_ext_list -> st_ext_devices {outs: MIDI output names, defaultOut (the app's own MIDI output, which gets every other part), inputs (input
// channels of the audio device), inMs (input latency + one buffer), outMs, inputDevice, outputDevice}.
void SemitoneEditor::extList()
{
    auto* o = new juce::DynamicObject();
    juce::Array<juce::var> outs;
    for (const auto& d : juce::MidiOutput::getAvailableDevices()) outs.add (d.name);
    o->setProperty ("outs", outs);
   #if JucePlugin_Build_Standalone
    if (auto* h = juce::StandalonePluginHolder::getInstance())
    {
        auto& dm = h->deviceManager;
        const auto outId = dm.getDefaultMidiOutputIdentifier();
        if (outId.isNotEmpty())
            for (const auto& d : juce::MidiOutput::getAvailableDevices()) if (d.identifier == outId) o->setProperty ("defaultOut", d.name);
        if (auto* dev = dm.getCurrentAudioDevice())
        {
            const double rate = juce::jmax (1.0, dev->getCurrentSampleRate());
            o->setProperty ("inputs", dev->getInputChannelNames().size());
            o->setProperty ("inMs", (dev->getInputLatencyInSamples() + dev->getCurrentBufferSizeSamples()) * 1000.0 / rate);
            o->setProperty ("outMs", dev->getOutputLatencyInSamples() * 1000.0 / rate);
        }
        const auto setup = dm.getAudioDeviceSetup();
        o->setProperty ("inputDevice", setup.inputDeviceName);
        o->setProperty ("outputDevice", setup.outputDeviceName);
    }
   #endif
    browser.emitEventIfBrowserIsVisible ("st_ext_devices", juce::var (o));
}

// the audio device's input latency and buffer, for lining the synth's sound up
void SemitoneEditor::extLatency()
{
   #if JucePlugin_Build_Standalone
    if (proc.host != nullptr)
        if (auto* h = juce::StandalonePluginHolder::getInstance())
            if (auto* dev = h->deviceManager.getCurrentAudioDevice())
                proc.host->extDevice (dev->getInputLatencyInSamples(), dev->getCurrentBufferSizeSamples());
   #endif
}

// st_ext {list: [{ch, dev, mch (0-15), input ("in1", "in2", "stereo"), off (ms)}]}: every part that plays on an outside synth (channels not
// listed stop). Answers st_ext_state {list: [{ch, ok, why ("nodevice", "busy")}], inputs (input channels on), inputDevice, why (the input's)}.
void SemitoneEditor::extApply (const juce::var& v)
{
    // the MIDI device watcher passes extLast itself: juce::var's copy-assignment lets go of the old object before taking the new one,
    // so assigning it to itself would free the list and then read it
    if (&v != &extLast) extLast = v;
    if (proc.host == nullptr) return;
    juce::Array<juce::var> res;
    std::array<bool, st::kChans> asked {};
    bool any = false;
    if (auto* a = v.getProperty ("list", juce::var()).getArray())
        for (const auto& x : *a)
        {
            const int ch = (int) x.getProperty ("ch", -1);
            if (! st::partCh (ch) || asked[(size_t) ch]) continue;
            asked[(size_t) ch] = true;
            const auto why = proc.host->extSet (ch, x.getProperty ("dev", "").toString(), (int) x.getProperty ("mch", 0),
                                                st::ext::inputFrom (x.getProperty ("input", "in2").toString().toStdString()), (double) x.getProperty ("off", 0.0));
            auto* o = new juce::DynamicObject();
            o->setProperty ("ch", ch); o->setProperty ("ok", why.isEmpty());
            if (why.isNotEmpty()) o->setProperty ("why", why);
            res.add (juce::var (o));
            any = any || why.isEmpty();
        }
    for (int ch : st::partChans()) if (! asked[(size_t) ch]) proc.host->extClear (ch);
    extLatency();
    juce::Component::SafePointer<SemitoneEditor> self (this);
    auto reply = [self, res] (bool open, bool granted)
    {
        if (self == nullptr) return;
        auto* o = new juce::DynamicObject();
        o->setProperty ("list", res);
        if (open)
        {
            auto* in = new juce::DynamicObject();
            int live = 0;
            if (granted) live = self->inputsOn (*in); else in->setProperty ("why", "denied");
            o->setProperty ("inputs", live);
            o->setProperty ("inputDevice", in->getProperty ("inputDevice"));
            if (in->hasProperty ("why")) o->setProperty ("why", in->getProperty ("why"));
            juce::var keep (in);   // frees it
            self->extLatency();
        }
        self->browser.emitEventIfBrowserIsVisible ("st_ext_state", juce::var (o));
    };
    if (! any) { reply (false, false); return; }
    // the synth's sound comes in on the audio input, which the app keeps closed until something needs it
    juce::RuntimePermissions::request (juce::RuntimePermissions::recordAudio, [reply] (bool granted) { reply (true, granted); });
}

void SemitoneEditor::sendMarkers (const juce::var& v)
{
    auto* o = new juce::DynamicObject();
    const int inst = st::flmarkers::installScript();
    o->setProperty ("script", inst);                       // 1 installed now, 0 already there, -1 FL folder not found
    o->setProperty ("scriptPath", st::flmarkers::scriptFile().getFullPathName());
    auto* out = st::flmarkers::port();
    int sent = 0;
    if (out != nullptr)
        if (auto* arr = v.getProperty ("markers", juce::var()).getArray())
            for (const auto& m : *arr)
                if (auto* a = m.getArray(); a != nullptr && a->size() >= 2)
                {
                    st::flmarkers::sendMarker (*out, (double) (*a)[0], (*a)[1].toString());
                    ++sent;
                    juce::Thread::sleep (2);   // let FL's MIDI input keep up
                }
    o->setProperty ("port", out != nullptr);
    o->setProperty ("sent", sent);
    browser.emitEventIfBrowserIsVisible ("st_markers_done", juce::var (o));
}

// make the port and the script exist as soon as Semitone opens in FL, so FL's MIDI settings list them
void SemitoneEditor::prepareMarkers()
{
    if (! juce::PluginHostType().isFruityLoops()) return;
    st::flmarkers::installScript();
    st::flmarkers::port();
}

// ---------- songs as files ----------
void SemitoneEditor::saveSong (const juce::var& v)
{
    const auto json = v.getProperty ("json", "").toString();
    const bool saveAs = (bool) v.getProperty ("saveAs", false);
    auto name = juce::File::createLegalFileName (v.getProperty ("name", "Untitled song").toString().trim());
    if (name.isEmpty()) name = "Untitled song";
    const juce::File current (proc.songFile);

    auto write = [this, json] (juce::File f) {
        if (f.getFileExtension().isEmpty()) f = f.withFileExtension ("semitone");
        auto* o = new juce::DynamicObject();
        const bool ok = st::files::writeSafely (f, json);
        o->setProperty ("ok", ok);
        if (ok)
        {
            proc.songFile = f.getFullPathName();
            st::files::addRecent (f);
            o->setProperty ("path", f.getFullPathName());
            o->setProperty ("name", f.getFileNameWithoutExtension());
            o->setProperty ("recent", st::files::recentVar());
        }
        browser.emitEventIfBrowserIsVisible ("st_song_saved", juce::var (o));
    };

    // 11 Nov: Save after starting a new song wrote over the last file opened ("meh"). Only write straight to the file when it has the
    // song's own name; otherwise ask, starting from the song's name.
    const bool sameName = current.existsAsFile() && current.getFileNameWithoutExtension().equalsIgnoreCase (name);
    if (! saveAs && sameName) { write (current); return; }

    const auto start = sameName ? current : st::files::songsFolder().getChildFile (name + ".semitone");
    chooser = std::make_unique<juce::FileChooser> ("Save song", start, "*.semitone");
    chooser->launchAsync (juce::FileBrowserComponent::saveMode | juce::FileBrowserComponent::canSelectFiles | juce::FileBrowserComponent::warnAboutOverwriting,
                          [this, write] (const juce::FileChooser& fc) {
                              const auto f = fc.getResult();
                              if (f == juce::File()) { auto* o = new juce::DynamicObject(); o->setProperty ("ok", false); o->setProperty ("cancelled", true); browser.emitEventIfBrowserIsVisible ("st_song_saved", juce::var (o)); return; }
                              write (f);
                          });
}

void SemitoneEditor::openSong()
{
    chooser = std::make_unique<juce::FileChooser> ("Open a song", st::files::songsFolder(), "*.semitone");
    chooser->launchAsync (juce::FileBrowserComponent::openMode | juce::FileBrowserComponent::canSelectFiles,
                          [this] (const juce::FileChooser& fc) { const auto f = fc.getResult(); if (f.existsAsFile()) openSongAt (f); });
}

void SemitoneEditor::openSongAt (const juce::File& f)
{
    if (! f.existsAsFile())
    {
        auto* o = new juce::DynamicObject(); o->setProperty ("ok", false); o->setProperty ("why", "missing");
        o->setProperty ("recent", st::files::recentVar());
        browser.emitEventIfBrowserIsVisible ("st_song_opened", juce::var (o));
        return;
    }
    songOpened (f, f.loadFileAsString());
}

void SemitoneEditor::songOpened (const juce::File& f, const juce::String& json)
{
    proc.songFile = f.getFullPathName();
    st::files::addRecent (f);
    auto* o = new juce::DynamicObject();
    o->setProperty ("ok", true);
    o->setProperty ("jsonB64", forPage (json));
    o->setProperty ("path", f.getFullPathName());
    o->setProperty ("name", f.getFileNameWithoutExtension());
    o->setProperty ("recent", st::files::recentVar());
    browser.emitEventIfBrowserIsVisible ("st_song_opened", juce::var (o));
}

void SemitoneEditor::setTitle (const juce::String& t)
{
    // only the standalone app owns its window title; inside a DAW the host names the window
    if (! proc.isStandalone()) return;
    if (auto* top = getTopLevelComponent()) if (top != this) top->setName (t);
}
