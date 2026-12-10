#pragma once
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <string>
#include <thread>
#include <vector>

// Records the audio input to a 24-bit WAV, mono or stereo (JUCE-free, tested by tests/take_test.cpp).
// Inputs: mix (both inputs summed to mono), in1 or in2 alone (mono), or stereo (in1 left, in2 right).
// push() runs on the audio thread and never blocks or allocates: it fills a ring buffer that
// a background thread writes to disk. A slow disk loses audio rather than glitching; dropped() says how much.
namespace st
{
class TakeRecorder
{
public:
    ~TakeRecorder() { stop(); }

    enum Input { mix = 0, in1 = 1, in2 = 2, stereo = 3 };

    bool start (const std::string& path, double sampleRate, int input = mix)
    {
        stop();
        mode = std::clamp (input, 0, 3);
        chans = mode == stereo ? 2 : 1;
        file = std::fopen (path.c_str(), "wb");
        if (file == nullptr) return false;
        sr = (int) sampleRate;
        ring.assign ((size_t) std::max (1024, sr * 8 * chans), 0.0f);   // 8 seconds of slack
        rd.store (0); wr.store (0); pushedFrames.store (0); frames = 0; headerAt = 0; writeFailed = false; droppedFrames.store (0); peak.store (0);
        last = Result();
        writeHeader();
        running.store (true);
        worker = std::thread ([this] { drainLoop(); });
        return true;
    }

    bool active() const noexcept { return running.load (std::memory_order_acquire); }

    // audio thread. R may be null (a one-input device): then every mode records L.
    void push (const float* L, const float* R, int n) noexcept
    {
        if (! active()) return;
        const bool two = R != nullptr && R != L;
        const size_t cap = ring.size();
        size_t w = wr.load (std::memory_order_relaxed);
        const size_t r = rd.load (std::memory_order_acquire);
        float pk = 0;
        int took = n;
        for (int i = 0; i < n; ++i)
        {
            const size_t next = (w + (size_t) chans) % cap;
            // full: needs room for a whole frame (cap is a multiple of chans, so frames never split at the wrap)
            const size_t used = (w + cap - r) % cap;
            if (used + (size_t) chans >= cap) { droppedFrames.fetch_add ((uint64_t) (n - i), std::memory_order_relaxed); took = i; break; }
            if (chans == 2)
            {
                const float a = L[i], b = two ? R[i] : L[i];
                ring[w] = a; ring[(w + 1) % cap] = b;
                pk = std::max (pk, std::max (std::abs (a), std::abs (b)));
            }
            else
            {
                const float v = mode == in2 && two ? R[i] : mode == mix && two ? std::clamp (L[i] + R[i], -1.0f, 1.0f) : L[i];
                ring[w] = v;
                pk = std::max (pk, std::abs (v));
            }
            w = next;
        }
        wr.store (w, std::memory_order_release);
        pushedFrames.fetch_add ((uint64_t) std::max (0, took), std::memory_order_relaxed);
        if (pk > peak.load (std::memory_order_relaxed)) peak.store (pk, std::memory_order_relaxed);
    }

    // any thread: the loudest input since the last call (drawn live on the timeline while recording)
    float takePeak() noexcept { return peak.exchange (0); }
    int channels() const noexcept { return chans; }
    // 10 Dec: frames that have gone into the file so far, so a print knows where in the file the song started
    uint64_t pushed() const noexcept { return pushedFrames.load (std::memory_order_relaxed); }

    // failed: the disk didn't take all of it
    struct Result { uint64_t frames = 0, dropped = 0; bool failed = false; };

    // The audio device changed speed in the middle of a take: finish the file here, at the speed it was recorded.
    // The next stop() hands back its result.
    void endEarly() { if (file != nullptr) last = stop(); }

    Result stop()
    {
        Result res;
        if (file == nullptr) { res = last; last = Result(); return res; }
        running.store (false, std::memory_order_release);
        if (worker.joinable()) worker.join();
        drain();
        finishHeader();
        if (std::fclose (file) != 0) writeFailed = true;
        file = nullptr;
        res.frames = frames; res.dropped = droppedFrames.load(); res.failed = writeFailed;
        return res;
    }

private:
    void drainLoop()
    {
        while (running.load (std::memory_order_acquire))
        {
            drain();
            // 25 Nov: the header says how long the take is so far, about once a second, so a crash keeps what was recorded
            if (frames >= headerAt + (uint64_t) sr)
            {
                headerAt = frames;
                finishHeader();
                std::fseek (file, 0, SEEK_END);
                if (std::fflush (file) != 0) writeFailed = true;
            }
            std::this_thread::sleep_for (std::chrono::milliseconds (20));
        }
    }

    void drain()
    {
        const size_t cap = ring.size();
        size_t r = rd.load (std::memory_order_relaxed);
        const size_t w = wr.load (std::memory_order_acquire);
        uint8_t b[3];
        size_t k = 0;
        while (r != w)
        {
            const float s = std::clamp (ring[r], -1.0f, 1.0f);
            const int32_t v = (int32_t) (s * 8388607.0f);
            b[0] = (uint8_t) (v & 255); b[1] = (uint8_t) ((v >> 8) & 255); b[2] = (uint8_t) ((v >> 16) & 255);
            if (std::fwrite (b, 1, 3, file) != 3) writeFailed = true;
            if (++k == (size_t) chans) { if (! writeFailed) ++frames; k = 0; }
            r = (r + 1) % cap;
        }
        rd.store (r, std::memory_order_release);
    }

    void put32 (uint32_t v) { uint8_t b[4] { (uint8_t) v, (uint8_t) (v >> 8), (uint8_t) (v >> 16), (uint8_t) (v >> 24) }; std::fwrite (b, 1, 4, file); }
    void put16 (uint16_t v) { uint8_t b[2] { (uint8_t) v, (uint8_t) (v >> 8) }; std::fwrite (b, 1, 2, file); }
    void writeHeader()
    {
        std::fwrite ("RIFF", 1, 4, file); put32 (36); std::fwrite ("WAVEfmt ", 1, 8, file);
        put32 (16); put16 (1); put16 ((uint16_t) chans); put32 ((uint32_t) sr); put32 ((uint32_t) (sr * 3 * chans)); put16 ((uint16_t) (3 * chans)); put16 (24);
        std::fwrite ("data", 1, 4, file); put32 (0);
    }
    void finishHeader()
    {
        const uint32_t bytes = (uint32_t) (frames * 3 * (uint64_t) chans);
        std::fseek (file, 4, SEEK_SET); put32 (36 + bytes);
        std::fseek (file, 40, SEEK_SET); put32 (bytes);
    }

    std::FILE* file = nullptr;
    std::thread worker;
    std::vector<float> ring;
    std::atomic<size_t> rd { 0 }, wr { 0 };
    std::atomic<bool> running { false };
    std::atomic<uint64_t> droppedFrames { 0 }, pushedFrames { 0 };
    std::atomic<float> peak { 0 };
    uint64_t frames = 0, headerAt = 0;   // the writing thread while recording
    bool writeFailed = false;
    Result last;
    int sr = 48000, mode = mix, chans = 1;
};

// Small rules for take files and the input they record from, kept here so tests/take_test.cpp can check them without JUCE.
namespace takefile
{
    // The page asks for /takes/<encodeURIComponent(name)>: "%20" and the like back to the bytes they stand for.
    // A broken escape is kept as it is. '+' stays a plus (encodeURIComponent writes a real plus as %2B).
    inline std::string unescape (const std::string& s)
    {
        auto hex = [] (char c) -> int { return c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; };
        std::string out;
        out.reserve (s.size());
        for (size_t i = 0; i < s.size(); ++i)
        {
            if (s[i] == '%' && i + 2 < s.size() && hex (s[i + 1]) >= 0 && hex (s[i + 2]) >= 0)
            {
                out.push_back ((char) (hex (s[i + 1]) * 16 + hex (s[i + 2])));
                i += 2;
            }
            else out.push_back (s[i]);
        }
        return out;
    }

    // The decoded file name of a take, or "" when it isn't a plain name inside the Takes folder
    // (a folder, a drive, "..", or a hidden zero byte could reach other files).
    inline std::string plainName (const std::string& urlPart)
    {
        const auto n = unescape (urlPart);
        if (n.empty() || n.find ("..") != std::string::npos) return {};
        for (const char c : n) if (c == '/' || c == '\\' || c == ':' || c == 0) return {};
        return n;
    }

    // How many input channels a take switches on: inputs 1 and 2 (every input mode reads from those two),
    // or just input 1 on a one-input device. 0 means the device has no inputs at all.
    inline int inputsWanted (int available) { return std::clamp (available, 0, 2); }

    // A new take's file name, without spaces so nothing between the page and the disk has to escape it.
    inline std::string newName (int y, int mo, int d, int h, int mi, int s)
    {
        char b[96];
        std::snprintf (b, sizeof b, "Take_%04d-%02d-%02d_%02d%02d%02d", y, mo, d, h, mi, s);
        return b;
    }
}
}
