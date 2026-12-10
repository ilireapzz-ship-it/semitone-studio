// Unit test for st::ext (a part on an outside synth; no JUCE needed): g++ -std=c++17 -O1 -Wall -ISource tests/ext_test.cpp -o t && ./t
#include "ExtSynth.h"
#include <cassert>
#include <cstdio>
#include <vector>

int main()
{
    namespace x = st::ext;

    // how late the synth comes back: input latency + one buffer + your nudge, never below 0, never past the most LineUp holds
    assert (x::lateSamples (240, 512, 0, 48000, 50000) == 752);
    assert (x::lateSamples (240, 512, 10, 48000, 50000) == 752 + 480);          // +10 ms at 48 kHz
    assert (x::lateSamples (240, 512, -5, 44100, 50000) == 532);                 // -5 ms at 44.1 kHz is -220.5: 531.5 rounds to 532
    assert (x::lateSamples (100, 64, -500, 48000, 50000) == 0);                  // a big negative nudge stops at 0
    assert (x::lateSamples (0, 0, 5000, 48000, 57344) == 57344);                 // and a huge one at the most it can hold
    assert (x::lateSamples (-10, -64, 0, 48000, 50000) == 0);                    // a device that reports nonsense counts as 0
    std::printf ("ok: the synth's lateness is input latency + one buffer + the nudge, kept in range\n");

    // which input: 1 alone, 2 alone (both sides), or 1 left and 2 right; a one-input device gives input 1 for all
    std::vector<float> a { .1f, .2f }, b { -.3f, -.4f }, L (2), R (2);
    x::route (x::in1, a.data(), b.data(), L.data(), R.data(), 2);
    assert (L[0] == .1f && R[1] == .2f);
    x::route (x::in2, a.data(), b.data(), L.data(), R.data(), 2);
    assert (L[0] == -.3f && R[1] == -.4f);
    x::route (x::stereo, a.data(), b.data(), L.data(), R.data(), 2);
    assert (L[0] == .1f && R[0] == -.3f && L[1] == .2f && R[1] == -.4f);
    x::route (x::in2, a.data(), nullptr, L.data(), R.data(), 2);
    assert (L[0] == .1f && R[0] == .1f);
    x::route (x::stereo, nullptr, nullptr, L.data(), R.data(), 2);
    assert (L[0] == 0 && R[1] == 0);
    assert (x::inputFrom ("in1") == x::in1 && x::inputFrom ("stereo") == x::stereo && x::inputFrom ("in2") == x::in2 && x::inputFrom ("") == x::in2);
    std::printf ("ok: input 1, input 2 or both, as the part asks\n");

    // the echo guard: a note sent and coming straight back is dropped once; one you play is kept
    x::EchoGuard g;
    g.sent (0x90, 60, 100, 1000);                      // Semitone sends C4 on channel 1
    assert (g.echo (0x91, 60, 100, 1012));             // it comes back (even on another channel): an echo
    assert (! g.echo (0x90, 60, 100, 1015));           // the same key again is you playing it: kept
    assert (! g.echo (0x90, 62, 100, 1005));           // another key: kept
    g.sent (0x80, 60, 0, 1500);
    assert (g.echo (0x90, 60, 0, 1503));               // note-on velocity 0 is the note-off's echo
    g.sent (0x90, 64, 90, 2000);
    assert (! g.echo (0x90, 64, 90, 2000 + x::EchoGuard::late + 1));   // too late to be an echo: you played it
    g.sent (0xE0, 0, 70, 3000);
    assert (g.echo (0xE0, 12, 80, 3010));              // a bend comes back with any value
    g.sent (0xB0, 123, 0, 4000);
    assert (! g.echo (0xB0, 1, 64, 4001) && g.echo (0xB0, 123, 0, 4002));   // the mod wheel isn't all-notes-off
    assert (! g.echo (0xF8, 0, 0, 4003));              // clock and other system messages are never echoes
    g.sent (0x90, 67, 80, 5000); g.clear();
    assert (! g.echo (0x90, 67, 80, 5001));
    // many notes at once (a chord), echoed in another order
    for (int k = 0; k < 4; ++k) g.sent (0x90, 48 + k, 90, 6000);
    for (int k = 3; k >= 0; --k) assert (g.echo (0x90, 48 + k, 90, 6008));
    assert (! g.echo (0x90, 48, 90, 6009));
    // it keeps working after its memory wraps round
    for (int k = 0; k < 2000; ++k) g.sent (0x90, k & 127, 90, 7000 + k * .1);
    assert (g.echo (0x90, 1999 & 127, 90, 7000 + 199.9 + 5));
    std::printf ("ok: notes the synth echoes back are dropped once; keys you play are kept\n");
    std::printf ("all outside-synth tests passed\n");
}
