#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <string>

// 10 Dec (Jamie: "when i write the notes it can feed into my jn 80 so i can sound design while it plays then print the sound"):
// a part played on an outside synth, like FL Studio's MIDI Out channel plus an audio input. PartHost (PluginHost.h) sends the
// part's notes to the synth and takes its sound back from an audio input into the part's own strip. The rules that need no
// JUCE live here, so tests/ext_test.cpp can check them anywhere.
namespace st
{
namespace ext
{
    // which audio input the synth comes back on
    enum Input { in1 = 1, in2 = 2, stereo = 3 };

    inline int inputFrom (const std::string& s) { return s == "in1" ? in1 : s == "stereo" ? stereo : in2; }

    // How late the synth's sound reaches Semitone, in samples. The notes leave while a block is being worked out; the synth's
    // sound is caught by the audio interface and handed in later by the input latency plus one buffer (the same sum the take
    // recorder uses). The output latency is not in it: the synth's sound and the rest of the song leave by the same output.
    // offsetMs is your nudge, and may be negative. Never below 0, never past `most`.
    inline int lateSamples (int inputLatency, int bufferSize, double offsetMs, double sampleRate, int most)
    {
        const double v = (double) std::max (0, inputLatency) + (double) std::max (0, bufferSize) + offsetMs * sampleRate / 1000.0;
        const long long r = std::llround (v);
        return (int) std::min ((long long) std::max (0, most), std::max (0LL, r));
    }

    // The synth's sound as the part's left and right. a = input 1, b = input 2 (null on a one-input device, which then
    // gives input 1 for every choice). Input 1 or 2 alone is a mono synth on both sides; stereo is 1 left, 2 right.
    inline void route (int input, const float* a, const float* b, float* L, float* R, int n)
    {
        if (a == nullptr)
        {
            for (int i = 0; i < n; ++i) { L[i] = 0.0f; R[i] = 0.0f; }
            return;
        }
        const float* two = b != nullptr ? b : a;
        const float* l = input == in2 ? two : a;
        const float* r = input == in1 ? a : two;
        for (int i = 0; i < n; ++i) { L[i] = l[i]; R[i] = r[i]; }
    }

    // Many synths (the JN-80 among them) send what they receive straight back out over USB. Those notes come in with the
    // keyboard's own, so they would be recorded a second time, or sent out again (a loop). Each message Semitone sends is
    // remembered for a moment; one coming in that matches it is its echo, and is dropped once. Keys you play are kept.
    class EchoGuard
    {
    public:
        static constexpr double early = 30, late = 200;   // ms around the moment it was sent

        // a note-on with velocity 0 is a note-off
        static int kind (int status, int d2) { const int t = status & 0xF0; return t == 0x90 && d2 == 0 ? 0x80 : t; }

        void sent (int status, int d1, int d2, double ms)
        {
            Item& it = items[next];
            next = (next + 1) % items.size();
            it.kind = kind (status, d2);
            it.d1 = anyFirst (it.kind) ? -1 : (d1 & 127);
            it.at = ms;
            it.live = true;
        }

        // true when this incoming message is the echo of one sent just now (that one is then used up)
        bool echo (int status, int d1, int d2, double ms)
        {
            const int k = kind (status, d2), n = anyFirst (k) ? -1 : (d1 & 127);
            if (k < 0x80 || k >= 0xF0) return false;
            for (auto& it : items)
                if (it.live && it.kind == k && it.d1 == n && ms - it.at >= -early && ms - it.at <= late) { it.live = false; return true; }
            return false;
        }

        void clear() { for (auto& it : items) it.live = false; }

    private:
        // pitch bend and channel pressure: any value counts as the echo
        static bool anyFirst (int k) { return k == 0xE0 || k == 0xD0; }
        struct Item { int kind = 0, d1 = -1; double at = 0; bool live = false; };
        std::array<Item, 512> items {};
        size_t next = 0;
    };
}
}
