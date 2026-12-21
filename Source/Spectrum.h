// Spectrum.h (21 Dec): the top-bar visualiser's picture of everything the app plays (JUCE-free; tests/spectrum_test.cpp).
// The audio thread writes the master output (left + right) into a ring; the message thread copies the newest 2048 samples,
// windows them, runs a small FFT and returns one dB value per band, spaced evenly in pitch from 30 Hz to 16 kHz, the same
// bands the page's own analyser draws. A torn read only blurs one frame of a picture, so the ring has no lock.
#pragma once
#include <algorithm>
#include <atomic>
#include <cmath>
#include <complex>
#include <vector>

namespace st {

struct Spectrum
{
    static constexpr int size = 2048, ring = 8192, numBands = 28;
    static constexpr double lo = 30.0, hi = 16000.0, pi = 3.14159265358979323846;

    // audio thread
    void push (const float* l, const float* r, int n)
    {
        int w = at.load (std::memory_order_relaxed);
        for (int i = 0; i < n; ++i) { buf[w] = r ? 0.5f * (l[i] + r[i]) : l[i]; w = (w + 1) & (ring - 1); }
        at.store (w, std::memory_order_release); fresh.store (true, std::memory_order_release);
    }

    // message thread: false when nothing new has played since the last call
    bool bands (double sampleRate, float* outDb)
    {
        if (! fresh.exchange (false)) return false;
        const int w = at.load (std::memory_order_acquire);
        std::vector<std::complex<double>> x ((size_t) size);
        double sumW = 0;
        for (int i = 0; i < size; ++i)
        {
            const double win = 0.5 - 0.5 * std::cos (2.0 * pi * i / (size - 1));   // Hann
            sumW += win;
            x[(size_t) i] = buf[(w - size + i + ring) & (ring - 1)] * win;
        }
        fft (x);
        const int half = size / 2;
        for (int b = 0; b < numBands; ++b)
        {
            const double f0 = lo * std::pow (hi / lo, (double) b / numBands), f1 = lo * std::pow (hi / lo, (double) (b + 1) / numBands);
            int i0 = std::max (1, (int) std::floor (f0 / sampleRate * size)), i1 = std::max (i0 + 1, (int) std::ceil (f1 / sampleRate * size));
            double m = 0;
            for (int i = i0; i < i1 && i < half; ++i) m = std::max (m, std::abs (x[(size_t) i]));
            const double amp = 2.0 * m / sumW;                       // a full-scale sine reads 0 dB
            outDb[b] = (float) (amp > 1e-9 ? 20.0 * std::log10 (amp) : -180.0);
        }
        return true;
    }

    static void fft (std::vector<std::complex<double>>& a)
    {
        const size_t n = a.size();
        for (size_t i = 1, j = 0; i < n; ++i) { size_t bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) std::swap (a[i], a[j]); }
        for (size_t len = 2; len <= n; len <<= 1)
        {
            const double ang = -2.0 * pi / (double) len; const std::complex<double> wl (std::cos (ang), std::sin (ang));
            for (size_t i = 0; i < n; i += len) { std::complex<double> w (1); for (size_t k = 0; k < len / 2; ++k) { const auto u = a[i + k], v = a[i + k + len / 2] * w; a[i + k] = u + v; a[i + k + len / 2] = u - v; w *= wl; } }
        }
    }

    float buf[ring] {};
    std::atomic<int> at { 0 };
    std::atomic<bool> fresh { false };
};

} // namespace st
