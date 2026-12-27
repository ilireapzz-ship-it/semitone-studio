// Semitone Studio — the channel numbers the engine uses (27 Dec: more than 16 parts).
// 0-15 parts (9 = drums), 16 the master (and, in masks, the transitions), 17-24 the routing's buses and returns,
// 25-40 sixteen more parts. MIDI has 16 channels, so a part on 25-40 travels inside the engine with its number in
// Event::hi / Ctl::hi (0 = use the status byte's channel) and is sent to a hosted plug-in on MIDI channel 1.
// Header-only and JUCE-free.
#pragma once
#include <array>
#include <cstdint>

namespace st
{
constexpr int kChans = 41, kMaster = 16, kBus0 = 17, kBusCount = 8, kHi0 = 25;
using ChMask = uint64_t;
inline bool partCh (int c) { return (c >= 0 && c < 16) || (c >= kHi0 && c < kChans); }
inline unsigned char nibOf (int c) { return (unsigned char) (c >= 0 && c < 16 ? c : 0); }
inline unsigned char hiOf (int c) { return (unsigned char) (c >= 16 && c < kChans ? c : 0); }
inline int chOf (unsigned char status, unsigned char hi) { return hi != 0 ? (int) hi : (int) (status & 15); }
inline const std::array<int, 32>& partChans() { static const std::array<int, 32> a = [] { std::array<int, 32> v {}; for (int i = 0; i < 16; ++i) { v[(size_t) i] = i; v[(size_t) (16 + i)] = kHi0 + i; } return v; }(); return a; }   // every part channel, in order
inline ChMask chBit (int c) { return c >= 0 && c < 64 ? (ChMask) 1 << c : 0; }
} // namespace st
