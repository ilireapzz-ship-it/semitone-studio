// Unit test for st::Sequencer (no JUCE needed): g++ -std=c++17 -I../Source sequencer_test.cpp
#include "Sequencer.h"
#include "ClipPlayer.h"
#include <cassert>
#include <cstdio>
#include <map>

int main()
{
    auto tl = std::make_shared<st::Timeline>();
    tl->length = 8; // two bars of 4/4
    tl->notes = { { 0, 1, 0, 60, 100 }, { 1, 2, 1, 64, 90 }, { 4, 8, 2, 36, 110 }, { 7.5, 7.75, 9, 38, 120 } };
    tl->sort();
    st::Sequencer seq;
    seq.setTimeline (tl);

    const double sr = 48000, bpm = 120; const int block = 512;
    std::vector<st::Event> out;
    std::map<int, int> ons, offs; int total = 0;
    double ppq = 0;
    // play 24 beats (three loops) in blocks
    while (ppq + block * bpm / 60.0 / sr <= 24)
    {
        out.clear();
        seq.process (true, ppq, bpm, sr, block, out);
        for (auto& e : out) { if ((e.status & 0xF0) == 0x90) ons[e.d1]++; else offs[e.d1]++; total++; assert (e.offset >= 0 && e.offset < block); }
        ppq += block * bpm / 60.0 / sr;
    }
    out.clear(); seq.process (false, ppq, bpm, sr, block, out); // stop: releases the held bass note
    for (auto& e : out) offs[e.d1]++;
    std::printf ("ons: 60=%d 64=%d 36=%d 38=%d | offs: 60=%d 64=%d 36=%d 38=%d | active after stop=%zu\n", ons[60], ons[64], ons[36], ons[38], offs[60], offs[64], offs[36], offs[38], seq.activeCount()); std::fflush(stdout);
    assert (ons[60] == 3 && ons[64] == 3 && ons[36] == 3 && ons[38] == 3);
    assert (offs[60] == ons[60] && offs[64] == ons[64] && offs[36] == ons[36] && offs[38] == ons[38]);
    assert (seq.activeCount() == 0);

    // jump in the middle of a held note: must release it
    out.clear(); seq.process (true, 4.0, bpm, sr, block, out);
    out.clear(); seq.process (true, 0.0, bpm, sr, block, out); // user jumped back
    int rel = 0; for (auto& e : out) if ((e.status & 0xF0) == 0x80 && e.d1 == 36) rel++;
    assert (rel == 1);
    // 27 Dec: a part on channel 30 (past MIDI's 16) keeps its channel through the sequencer, and a stop ends it there
    {
        auto t2 = std::make_shared<st::Timeline>();
        t2->length = 4;
        t2->notes = { { 0, 2, 30, 62, 100 }, { 0, 2, 3, 67, 100 } };
        t2->sort();
        st::Sequencer s2; s2.setTimeline (t2);
        std::vector<st::Event> o2;
        s2.process (true, 0.0, bpm, sr, block, o2);
        int hiOn = 0, loOn = 0;
        for (auto& e : o2) if ((e.status & 0xF0) == 0x90) { if (st::evCh (e) == 30 && e.hi == 30 && (e.status & 15) == 0) hiOn++; if (st::evCh (e) == 3 && e.hi == 0) loOn++; }
        assert (hiOn == 1 && loOn == 1);
        o2.clear(); s2.process (false, 1.0, bpm, sr, block, o2);
        int hiOff = 0; for (auto& e : o2) if ((e.status & 0xF0) == 0x80 && st::evCh (e) == 30) hiOff++;
        assert (hiOff == 1 && s2.activeCount() == 0);
        assert (st::partCh (30) && st::partCh (15) && ! st::partCh (16) && ! st::partCh (20) && ! st::partCh (41));
    }
    std::printf ("jump release ok; channel 30 ok; all tests passed\n");
    
    // pitch bends play inside their block, RPN range is announced first, and bends reset on stop
    {
        auto tl = std::make_shared<st::Timeline>();
        tl->length = 4; tl->bendRange = 12;
        tl->notes.push_back ({ 0.0, 1.0, 0, 60, 100 });
        tl->ctls.push_back ({ 0.5, 0xE0, 0, 80 });
        tl->sort();
        st::Sequencer s; s.setTimeline (tl);
        std::vector<st::Event> out;
        s.process (true, 0.0, 120.0, 48000.0, 48000, out); // 2 beats
        int rpn = 0, bends = 0; for (auto& e : out) { if ((e.status & 0xF0) == 0xB0 && e.d1 == 6 && e.d2 == 12) ++rpn; if ((e.status & 0xF0) == 0xE0) ++bends; }
        if (rpn != 1 || bends != 1) { std::printf ("FAIL bends rpn=%d bends=%d\n", rpn, bends); return 1; }
        out.clear(); s.process (false, 2.0, 120.0, 48000.0, 512, out);
        bool reset = false; for (auto& e : out) if (e.status == 0xE0 && e.d2 == 64) reset = true;
        if (! reset) { std::printf ("FAIL bend reset\n"); return 1; }
        std::printf ("ok: pitch bends\n");
    }
    // started mid-song: a held note sounds straight away and ends on time; short notes and finished ones don't
    {
        auto t = std::make_shared<st::Timeline>(); t->length = 16;
        t->notes.push_back ({ 0, 8, 1, 60, 90 }); t->notes.push_back ({ 3, 3.1, 9, 36, 100 }); t->notes.push_back ({ 0, 1, 2, 40, 90 }); t->sort();
        st::Sequencer s; s.setTimeline (t); s.chaseOnNextBlock();
        std::vector<st::Event> e; s.process (true, 3.0 + .001, 120.0, 48000.0, 512, e);
        int ons = 0; bool chord = false; for (auto& x : e) if ((x.status & 0xF0) == 0x90) { ++ons; chord = chord || (x.d1 == 60 && x.offset == 0 && x.d2 == 90); }
        if (ons != 1 || ! chord || s.activeCount() != 1) { std::printf ("FAIL chase ons=%d active=%d\n", ons, (int) s.activeCount()); return 1; }
        e.clear(); s.process (true, 7.9995, 120.0, 48000.0, 512, e); bool off = false; for (auto& x : e) off = off || (x.status & 0xF0) == 0x80;
        if (! off) { std::printf ("FAIL chase end\n"); return 1; }
        std::printf ("ok: held notes sound when starting mid-song\n");
    }
    // the same song sent again while playing (a volume moved): nothing is released; a changed song: released, then held notes sound again
    {
        auto mk = [] (int key) { auto t = std::make_shared<st::Timeline>(); t->length = 16; t->notes.push_back ({ 0, 8, 1, key, 90 }); t->sort(); return t; };
        st::Sequencer s; s.setTimeline (mk (60)); std::vector<st::Event> e; s.process (true, 0.0, 120.0, 48000.0, 512, e);
        e.clear(); s.setTimeline (mk (60)); s.process (true, 512 * 2.0 / 48000.0, 120.0, 48000.0, 512, e);
        int offs = 0; for (auto& x : e) if ((x.status & 0xF0) == 0x80) ++offs;
        if (offs != 0 || s.activeCount() != 1) { std::printf ("FAIL same song resent: offs=%d active=%d\n", offs, (int) s.activeCount()); return 1; }
        e.clear(); s.setTimeline (mk (64)); s.process (true, 1024 * 2.0 / 48000.0, 120.0, 48000.0, 512, e);
        int off60 = 0, on64 = 0; for (auto& x : e) { if ((x.status & 0xF0) == 0x80 && x.d1 == 60) ++off60; if ((x.status & 0xF0) == 0x90 && x.d1 == 64) ++on64; }
        if (off60 != 1 || on64 != 1) { std::printf ("FAIL changed song: off60=%d on64=%d\n", off60, on64); return 1; }
        std::printf ("ok: resending the same song keeps notes; a changed one re-sounds held notes\n");
    }
    // clips play locked to PPQ: section at beat 4, clip has a click at beat 0 of the section (0.1 s pre-roll)
    {
        auto c = std::make_shared<st::Clip>();
        c->sr = 48000; c->frames = 48000 * 4; c->pcm.assign ((size_t) c->frames * 2, 0);
        const int clickAt = (int) (0.1 * 48000); c->pcm[(size_t) clickAt * 2] = 16000; c->pcm[(size_t) clickAt * 2 + 1] = 16000;
        c->mb = { 0.0, 4.0 }; c->ms = { 0.1, 2.1 };               // 4 beats at 120 bpm
        auto b = std::make_shared<st::Bank>(); b->items.push_back ({ c, 4.0 });
        st::ClipPlayer pl; pl.setBank (b);
        // host at 120 bpm: beat 4 is 2 s in = sample 96000. Render 3 s in one go, song looped every 16 beats.
        std::vector<float> L (144000, 0.0f), R (144000, 0.0f);
        pl.process (true, 0.0, 120.0, 48000.0, 144000, 16.0, 0.0, L.data(), R.data());
        int peak = -1; float mx = 0; for (int i = 0; i < 144000; ++i) if (L[(size_t) i] > mx) { mx = L[(size_t) i]; peak = i; }
        if (std::abs (peak - 96000) > 2 || mx < 0.2f) { std::printf ("FAIL clip lock peak=%d mx=%f\n", peak, mx); return 1; }
        // host at 60 bpm: beat 4 is 4 s in, still on the click (varispeed)
        std::vector<float> L2 (240000, 0.0f);
        for (int o = 0; o < 240000; o += 480) pl.process (true, o * (1.0 / 48000.0), 60.0, 48000.0, 480, 16.0, 0.0, L2.data() + o, L2.data() + o);
        peak = -1; mx = 0; for (int i = 0; i < 240000; ++i) if (L2[(size_t) i] > mx) { mx = L2[(size_t) i]; peak = i; }
        if (std::abs (peak - 192000) > 3) { std::printf ("FAIL clip tempo peak=%d\n", peak); return 1; }
        // looped section mode (offset 4, length 4): the click lands at the start of every loop
        std::vector<float> L3 (96000 * 2, 0.0f);
        pl.process (true, 0.0, 120.0, 48000.0, 96000 * 2, 4.0, 4.0, L3.data(), nullptr);
        int hits = 0; for (int i = 0; i < 96000 * 2; ++i) if (L3[(size_t) i] > 0.2f) ++hits;
        if (hits != 2) { std::printf ("FAIL clip loop hits=%d\n", hits); return 1; }
        std::printf ("ok: clips locked to the playhead\n");
        // played once: the click is heard once, nothing wraps round, and the last section rings past the end
        std::vector<float> L4 (96000 * 2, 0.0f);
        for (int o = 0; o < 96000 * 2; o += 480) pl.process (true, o * (2.0 / 48000.0), 120.0, 48000.0, 480, 4.0, 4.0, L4.data() + o, nullptr, true);
        hits = 0; for (int i = 0; i < 96000 * 2; ++i) if (L4[(size_t) i] > 0.2f) ++hits;
        if (hits != 1) { std::printf ("FAIL clip once hits=%d\n", hits); return 1; }
        c->pcm[(size_t) (2.5 * 48000) * 2] = 16000;       // in the section's tail: 2.4 s after its start, 0.4 s past the end of the song
        std::fill (L4.begin(), L4.end(), 0.0f);
        for (int o = 0; o < 96000 * 2; o += 480) pl.process (true, o * (2.0 / 48000.0), 120.0, 48000.0, 480, 4.0, 4.0, L4.data() + o, nullptr, true);
        int at = -1; for (int i = 48000; i < 96000 * 2; ++i) if (L4[(size_t) i] > 0.2f) { at = i; break; }
        if (std::abs (at - 115200) > 2) { std::printf ("FAIL clip tail at=%d\n", at); return 1; }
        std::printf ("ok: clips played once don't wrap, and ring out\n");
    }
    // played once: every note once, nothing from the start again at the end, note-offs still on time; then looping works again
    {
        auto t = std::make_shared<st::Timeline>(); t->length = 4;
        t->notes.push_back ({ 0, 1, 0, 36, 100 }); t->notes.push_back ({ 3, 4, 1, 60, 90 }); t->ctls.push_back ({ 0, 0xE1, 0, 70 }); t->sort();
        st::Sequencer s; s.setTimeline (t); s.setOnce (4);
        std::map<int, int> ons, offs; int bends = 0;
        const double step = 500 * 2.0 / 48000.0;          // 500 samples doesn't land on the end
        double ppq = 0; std::vector<st::Event> e;
        for (int b = 0; b < 400; ++b)
        {
            e.clear(); s.process (true, ppq, 120.0, 48000.0, 500, e); ppq += step;
            for (auto& x : e) { if ((x.status & 0xF0) == 0x90) ons[x.d1]++; else if ((x.status & 0xF0) == 0x80) offs[x.d1]++; else if (x.status == 0xE1) ++bends; }
        }
        if (ons[36] != 1 || ons[60] != 1 || offs[36] != 1 || offs[60] != 1 || bends != 1 || s.activeCount() != 0)
        { std::printf ("FAIL once ons=%d/%d offs=%d/%d bends=%d\n", ons[36], ons[60], offs[36], offs[60], bends); return 1; }
        e.clear(); s.process (false, ppq, 120.0, 48000.0, 500, e);
        s.setOnce (0); int loops = 0; ppq = 0;
        for (int b = 0; b < 400; ++b) { e.clear(); s.process (true, ppq, 120.0, 48000.0, 500, e); ppq += step; for (auto& x : e) if ((x.status & 0xF0) == 0x90 && x.d1 == 36) ++loops; }
        if (loops != 3) { std::printf ("FAIL loop after once: %d\n", loops); return 1; }
        std::printf ("ok: a song played once stops at its end\n");
    }
    // a note still down at the end of a song played once ends when playing stops
    {
        auto t = std::make_shared<st::Timeline>(); t->length = 4;
        t->notes.push_back ({ 3, 9, 0, 40, 100 }); t->sort();
        st::Sequencer s; s.setTimeline (t); s.setOnce (4); std::vector<st::Event> e;
        double ppq = 2.9; for (int b = 0; b < 200; ++b) { e.clear(); s.process (true, ppq, 120.0, 48000.0, 512, e); ppq += 512 * 2.0 / 48000.0; }
        if (s.activeCount() != 1) { std::printf ("FAIL once held\n"); return 1; }
        e.clear(); s.process (false, ppq, 120.0, 48000.0, 512, e);
        int off = 0; for (auto& x : e) if ((x.status & 0xF0) == 0x80 && x.d1 == 40) ++off;
        if (off != 1 || s.activeCount() != 0) { std::printf ("FAIL once stop off=%d\n", off); return 1; }
        std::printf ("ok: stopping ends what is still held\n");
    }
    // the same key struck again while it still rings: the old note ends first, and the new one keeps its full length
    for (int block : { 64, 441, 4096 })
    {
        auto t = std::make_shared<st::Timeline>(); t->length = 8;
        t->notes.push_back ({ 0, 2.05, 0, 47, 100 }); t->notes.push_back ({ 2, 4, 0, 47, 100 }); t->sort();
        st::Sequencer s; s.setTimeline (t); std::vector<st::Event> e; double at = 0; int down = 0, most = 0; double lastOff = 0;
        for (int b = 0; b * block < 48000 * 3; ++b)
        {
            e.clear(); s.process (true, at, 120.0, 48000.0, block, e);
            std::stable_sort (e.begin(), e.end(), [] (const st::Event& a, const st::Event& c) { return a.offset < c.offset; });
            for (auto& x : e) { if ((x.status & 0xF0) == 0x90) ++down; else if ((x.status & 0xF0) == 0x80) { --down; lastOff = at + x.offset * 2.0 / 48000.0; } most = std::max (most, down); }
            at += block * 2.0 / 48000.0;
        }
        if (down != 0 || most != 1 || std::abs (lastOff - 4) > .01) { std::printf ("FAIL re-struck key, block %d: down %d most %d last off %.3f\n", block, down, most, lastOff); return 1; }
    }
    std::printf ("ok: a key struck again while it rings keeps its full length\n");
    return 0;
}
