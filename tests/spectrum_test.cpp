// The visualiser's analyser (Source/Spectrum.h): a sine lands in its own band at about its level, silence reads nothing,
// and a call with nothing new returns false.   clang++ -std=c++17 -ISource tests/spectrum_test.cpp -o t && ./t
#define _USE_MATH_DEFINES
#include "Spectrum.h"
#include <cstdio>
#include <vector>

static int fails = 0;
static void ok (bool c, const char* m) { std::printf ("%s %s\n", c ? "ok  " : "FAIL", m); if (! c) ++fails; }

int main()
{
    const double sr = 48000; st::Spectrum s; float db[st::Spectrum::numBands];
    ok (! s.bands (sr, db), "nothing played: no picture");
    for (double f : { 60.0, 1000.0, 8000.0 })
    {
        std::vector<float> x (4096); for (size_t i = 0; i < x.size(); ++i) x[i] = (float) (0.5 * std::sin (2 * M_PI * f * i / sr));
        s.push (x.data(), x.data(), (int) x.size()); ok (s.bands (sr, db), "a new picture after sound");
        int best = 0; for (int b = 1; b < st::Spectrum::numBands; ++b) if (db[b] > db[best]) best = b;
        const double f0 = 30 * std::pow (16000.0 / 30, (double) best / st::Spectrum::numBands), f1 = 30 * std::pow (16000.0 / 30, (double) (best + 1) / st::Spectrum::numBands);
        char m[160]; std::snprintf (m, sizeof m, "%.0f Hz peaks in band %d (%.0f-%.0f Hz) at %.1f dB (a 0.5 sine is -6 dB)", f, best, f0, f1, db[best]);
        ok (f >= f0 * 0.9 && f <= f1 * 1.1 && std::abs (db[best] + 6.0) < 2.0, m);
        ok (! s.bands (sr, db), "and none again until more sound");
    }
    std::vector<float> z (4096, 0.0f); s.push (z.data(), nullptr, 4096); s.bands (sr, db);
    bool quiet = true; for (float v : db) quiet = quiet && v < -150; ok (quiet, "silence reads nothing");
    std::printf (fails ? "%d failed\n" : "spectrum ok\n", fails); return fails ? 1 : 0;
}
