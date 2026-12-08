#!/usr/bin/env python3
"""
Procedural Neo-Noir Audio Asset Synthesizer for PARADOX — The Art of Deception.

Synthesizes 17 original local WAV assets (6 adaptive music stems/loops + 11
environmental loops & SFX) using Python 3.12 standard library modules only
(`wave`, `math`, `struct`, `random`, `pathlib`, `argparse`).

All music and ambient loops use deterministic PRNG seeds, circular wrap-around
tails, and equal-power seam crossfading for click-free seamless looping, while
staying compact for web / Cloudflare Pages delivery.
"""

from __future__ import annotations

import argparse
import math
import random
import struct
import wave
from pathlib import Path
from typing import Callable, Iterable

TWO_PI = 2.0 * math.pi
DEFAULT_OUTPUT_DIR = (
    Path(__file__).resolve().parent.parent / "frontend" / "public" / "assets" / "audio"
)


def midi_to_hz(midi: float) -> float:
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))


def clamp(value: float, lo: float = -1.0, hi: float = 1.0) -> float:
    return lo if value < lo else (hi if value > hi else value)


def soft_clip(x: float, drive: float = 1.0) -> float:
    return math.tanh(x * drive)


def make_stereo_buffer(duration_sec: float, sample_rate: int) -> tuple[list[float], list[float]]:
    n = int(round(duration_sec * sample_rate))
    return [0.0] * n, [0.0] * n


def make_mono_buffer(duration_sec: float, sample_rate: int) -> list[float]:
    n = int(round(duration_sec * sample_rate))
    return [0.0] * n


def pan_gains(pan: float) -> tuple[float, float]:
    """Constant-power stereo pan in [-1.0 (left), +1.0 (right)]."""
    p = clamp(pan, -1.0, 1.0)
    angle = (p + 1.0) * 0.25 * math.pi
    return math.cos(angle), math.sin(angle)


def add_mono_grain_wrap(
    buf: list[float],
    start_sec: float,
    grain: list[float],
    sample_rate: int,
    gain: float = 1.0,
) -> None:
    n = len(buf)
    start_idx = int(round(start_sec * sample_rate))
    for i, val in enumerate(grain):
        buf[(start_idx + i) % n] += val * gain


def add_stereo_grain_wrap(
    left: list[float],
    right: list[float],
    start_sec: float,
    grain: list[float],
    sample_rate: int,
    gain: float = 1.0,
    pan: float = 0.0,
) -> None:
    n = len(left)
    gl, gr = pan_gains(pan)
    gl *= gain
    gr *= gain
    start_idx = int(round(start_sec * sample_rate))
    for i, val in enumerate(grain):
        idx = (start_idx + i) % n
        left[idx] += val * gl
        right[idx] += val * gr


def add_mono_grain_linear(
    buf: list[float],
    start_sec: float,
    grain: list[float],
    sample_rate: int,
    gain: float = 1.0,
) -> None:
    n = len(buf)
    start_idx = int(round(start_sec * sample_rate))
    for i, val in enumerate(grain):
        idx = start_idx + i
        if 0 <= idx < n:
            buf[idx] += val * gain


def add_stereo_grain_linear(
    left: list[float],
    right: list[float],
    start_sec: float,
    grain: list[float],
    sample_rate: int,
    gain: float = 1.0,
    pan: float = 0.0,
) -> None:
    n = len(left)
    gl, gr = pan_gains(pan)
    gl *= gain
    gr *= gain
    start_idx = int(round(start_sec * sample_rate))
    for i, val in enumerate(grain):
        idx = start_idx + i
        if 0 <= idx < n:
            left[idx] += val * gl
            right[idx] += val * gr


def biquad_lowpass(samples: list[float], sample_rate: int, cutoff_hz: float, q: float = 0.707) -> list[float]:
    if not samples:
        return []
    w0 = TWO_PI * min(cutoff_hz, sample_rate * 0.45) / sample_rate
    cos_w0 = math.cos(w0)
    alpha = math.sin(w0) / (2.0 * max(q, 0.1))
    b0 = (1.0 - cos_w0) * 0.5
    b1 = 1.0 - cos_w0
    b2 = (1.0 - cos_w0) * 0.5
    a0 = 1.0 + alpha
    a1 = -2.0 * cos_w0
    a2 = 1.0 - alpha
    b0 /= a0
    b1 /= a0
    b2 /= a0
    a1 /= a0
    a2 /= a0
    out = [0.0] * len(samples)
    x1 = x2 = y1 = y2 = 0.0
    for i, x0 in enumerate(samples):
        y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        out[i] = y0
        x2, x1 = x1, x0
        y2, y1 = y1, y0
    return out


def biquad_bandpass(samples: list[float], sample_rate: int, center_hz: float, q: float = 1.5) -> list[float]:
    if not samples:
        return []
    w0 = TWO_PI * min(center_hz, sample_rate * 0.45) / sample_rate
    cos_w0 = math.cos(w0)
    alpha = math.sin(w0) / (2.0 * max(q, 0.1))
    b0 = alpha
    b1 = 0.0
    b2 = -alpha
    a0 = 1.0 + alpha
    a1 = -2.0 * cos_w0
    a2 = 1.0 - alpha
    b0 /= a0
    b2 /= a0
    a1 /= a0
    a2 /= a0
    out = [0.0] * len(samples)
    x1 = x2 = y1 = y2 = 0.0
    for i, x0 in enumerate(samples):
        y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        out[i] = y0
        x2, x1 = x1, x0
        y2, y1 = y1, y0
    return out


def biquad_highpass(samples: list[float], sample_rate: int, cutoff_hz: float, q: float = 0.707) -> list[float]:
    if not samples:
        return []
    w0 = TWO_PI * min(cutoff_hz, sample_rate * 0.45) / sample_rate
    cos_w0 = math.cos(w0)
    alpha = math.sin(w0) / (2.0 * max(q, 0.1))
    b0 = (1.0 + cos_w0) * 0.5
    b1 = -(1.0 + cos_w0)
    b2 = (1.0 + cos_w0) * 0.5
    a0 = 1.0 + alpha
    a1 = -2.0 * cos_w0
    a2 = 1.0 - alpha
    b0 /= a0
    b1 /= a0
    b2 /= a0
    a1 /= a0
    a2 /= a0
    out = [0.0] * len(samples)
    x1 = x2 = y1 = y2 = 0.0
    for i, x0 in enumerate(samples):
        y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        out[i] = y0
        x2, x1 = x1, x0
        y2, y1 = y1, y0
    return out


def biquad_lowpass_circular(samples: list[float], sample_rate: int, cutoff_hz: float, q: float = 0.707) -> list[float]:
    """Apply biquad low-pass filter on a periodic/looping signal without seam transients."""
    n = len(samples)
    if n == 0:
        return []
    warmup = min(n, max(256, sample_rate // 4))
    extended = samples[n - warmup :] + samples
    filtered = biquad_lowpass(extended, sample_rate, cutoff_hz, q=q)
    return filtered[warmup:]


def apply_wrap_reverb_stereo(
    left: list[float],
    right: list[float],
    sample_rate: int,
    wet: float = 0.28,
    decay: float = 0.45,
) -> tuple[list[float], list[float]]:
    """Multi-tap circular reverb that wraps seamlessly across loop boundaries."""
    n = len(left)
    out_l = list(left)
    out_r = list(right)
    taps = [
        (0.031, 0.62, -0.45),
        (0.057, 0.54, 0.50),
        (0.089, 0.45, -0.60),
        (0.131, 0.37, 0.65),
        (0.187, 0.29, -0.30),
        (0.263, 0.22, 0.35),
        (0.359, 0.16, -0.50),
        (0.479, 0.11, 0.40),
    ]
    wet_l = [0.0] * n
    wet_r = [0.0] * n
    for delay_sec, amp, pan in taps:
        d = int(round(delay_sec * sample_rate))
        gl, gr = pan_gains(pan)
        scale = amp * decay
        for i in range(n):
            src = (i - d) % n
            mono_src = 0.5 * (left[src] + right[src])
            wet_l[i] += mono_src * scale * gl + left[src] * scale * 0.25
            wet_r[i] += mono_src * scale * gr + right[src] * scale * 0.25
    wet_l = biquad_lowpass_circular(wet_l, sample_rate, 3600.0)
    wet_r = biquad_lowpass_circular(wet_r, sample_rate, 3600.0)
    for i in range(n):
        out_l[i] = out_l[i] * (1.0 - wet * 0.35) + wet_l[i] * wet
        out_r[i] = out_r[i] * (1.0 - wet * 0.35) + wet_r[i] * wet
    return out_l, out_r


def remove_dc(samples: list[float]) -> list[float]:
    if not samples:
        return samples
    mean = sum(samples) / len(samples)
    return [x - mean for x in samples]


def normalize_peak(channels: list[list[float]], target_peak: float = 0.88) -> None:
    peak = 0.0
    for ch in channels:
        for s in ch:
            a = abs(s)
            if a > peak:
                peak = a
    if peak <= 1e-9:
        return
    scale = target_peak / peak
    for ch in channels:
        for i in range(len(ch)):
            ch[i] *= scale


def crossfade_loop_seam(samples: list[float], overlap_samples: int, equal_power: bool = True) -> list[float]:
    """Fold an extended buffer `[0, N + overlap)` into a seamless `N`-sample loop."""
    n = len(samples) - overlap_samples
    if n <= 0 or overlap_samples <= 0:
        return samples
    out = samples[:n]
    for i in range(overlap_samples):
        t = i / overlap_samples
        if equal_power:
            fade_in = math.sin(0.5 * math.pi * t)
            fade_out = math.cos(0.5 * math.pi * t)
        else:
            fade_in = t
            fade_out = 1.0 - t
        out[i] = out[i] * fade_in + samples[n + i] * fade_out
    return out


def fade_edges(samples: list[float], sample_rate: int, fade_in_ms: float = 4.0, fade_out_ms: float = 25.0) -> None:
    n = len(samples)
    fi = min(n // 4, int(round(fade_in_ms * 0.001 * sample_rate)))
    fo = min(n // 2, int(round(fade_out_ms * 0.001 * sample_rate)))
    for i in range(fi):
        samples[i] *= math.sin(0.5 * math.pi * (i / max(1, fi)))
    for i in range(fo):
        samples[n - 1 - i] *= math.sin(0.5 * math.pi * (i / max(1, fo)))


def write_wav_mono(path: Path, samples: list[float], sample_rate: int) -> None:
    clean = remove_dc(samples)
    normalize_peak([clean], target_peak=0.88)
    pcm = bytearray()
    for s in clean:
        val = int(round(clamp(s, -1.0, 1.0) * 32767.0))
        pcm.extend(struct.pack("<h", val))
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(bytes(pcm))


def write_wav_stereo(path: Path, left: list[float], right: list[float], sample_rate: int, target_peak: float = 0.88) -> None:
    clean_l = remove_dc(left)
    clean_r = remove_dc(right)
    normalize_peak([clean_l, clean_r], target_peak=target_peak)
    pcm = bytearray()
    for l_val, r_val in zip(clean_l, clean_r):
        li = int(round(clamp(l_val, -1.0, 1.0) * 32767.0))
        ri = int(round(clamp(r_val, -1.0, 1.0) * 32767.0))
        pcm.extend(struct.pack("<hh", li, ri))
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(bytes(pcm))


# ---------------------------------------------------------------------------
# Instrument Primitives
# ---------------------------------------------------------------------------

def synth_felt_piano_note(
    freq_hz: float,
    duration_sec: float,
    sample_rate: int,
    velocity: float = 0.7,
    rng: random.Random | None = None,
) -> list[float]:
    """Warm felt-hammer noir piano synthesis with damped upper partials."""
    n = int(round(duration_sec * sample_rate))
    out = [0.0] * n
    local_rng = rng or random.Random(int(freq_hz * 100))
    phase_offsets = [local_rng.uniform(0.0, TWO_PI) for _ in range(7)]
    # Felt hammer suppresses harsh upper overtones; harmonics decay progressively faster
    partials = [
        (1.0, 1.00, 1.0),
        (2.001, 0.44, 1.5),
        (2.998, 0.19, 2.3),
        (4.004, 0.08, 3.4),
        (5.01, 0.03, 4.8),
    ]
    attack_len = max(1, int(0.012 * sample_rate))
    base_decay = 1.9 + 220.0 / max(freq_hz, 55.0)
    for i in range(n):
        t = i / sample_rate
        env_attack = min(1.0, i / attack_len)
        env_attack = env_attack * env_attack * (3.0 - 2.0 * env_attack)
        # Subtle felt hammer thump in first 25ms
        thump = math.exp(-t / 0.008) * math.sin(TWO_PI * 115.0 * t) * 0.08 * velocity
        sig = 0.0
        for ratio, amp, damp in partials:
            f = freq_hz * ratio
            if f > sample_rate * 0.42:
                continue
            decay_rate = damp / base_decay
            sig += amp * math.exp(-t * decay_rate) * math.sin(TWO_PI * f * t + phase_offsets[int(ratio)])
        # Gentle tail release over last 80ms
        tail_release = 1.0
        rem = n - 1 - i
        rel_samples = int(0.08 * sample_rate)
        if rem < rel_samples:
            tail_release = rem / max(1, rel_samples)
        out[i] = (sig * env_attack + thump) * tail_release * velocity * 0.45
    return out


def synth_looped_pad_chord_stereo(
    duration_sec: float,
    sample_rate: int,
    chord_progression: list[tuple[float, float, list[float]]],
    lfo_hz: float = 0.125,
    brightness: float = 950.0,
) -> tuple[list[float], list[float]]:
    """
    Synthesizes an evolving warm pad across exact loop duration using circular
    crossfading at chord transitions and integer-period harmonic vibrato.
    `chord_progression`: list of `(start_sec, length_sec, [midi_notes])`.
    """
    n = int(round(duration_sec * sample_rate))
    left = [0.0] * n
    right = [0.0] * n
    # Make sure LFO completes exact integer cycles over duration_sec
    lfo_cycles = max(1, round(duration_sec * lfo_hz))
    for start_sec, length_sec, midi_notes in chord_progression:
        seg_n = int(round(length_sec * sample_rate))
        fade_n = min(seg_n // 3, int(round(0.6 * sample_rate)))
        for note_idx, midi in enumerate(midi_notes):
            base_hz = midi_to_hz(midi)
            pan = ((note_idx / max(1, len(midi_notes) - 1)) - 0.5) * 0.85 if len(midi_notes) > 1 else 0.0
            gl, gr = pan_gains(pan)
            start_idx = int(round(start_sec * sample_rate))
            for i in range(seg_n):
                t_local = i / sample_rate
                env = 1.0
                if i < fade_n:
                    env = math.sin(0.5 * math.pi * (i / max(1, fade_n)))
                elif i >= seg_n - fade_n:
                    env = math.sin(0.5 * math.pi * ((seg_n - 1 - i) / max(1, fade_n)))
                t_global = ((start_idx + i) % n) / sample_rate
                lfo = 0.78 + 0.22 * math.sin(TWO_PI * lfo_cycles * (t_global / duration_sec))
                # Dual slightly detuned warm oscillators (fundamental + soft octave + fifth warmth)
                tone = (
                    0.55 * math.sin(TWO_PI * base_hz * t_local)
                    + 0.30 * math.sin(TWO_PI * (base_hz * 1.003) * t_local + 0.7)
                    + 0.14 * math.sin(TWO_PI * (base_hz * 2.0) * t_local + 1.3)
                    + 0.06 * math.sin(TWO_PI * (base_hz * 3.0) * t_local)
                )
                val = tone * env * lfo * 0.16
                idx = (start_idx + i) % n
                left[idx] += val * gl
                right[idx] += val * gr
    left = biquad_lowpass_circular(left, sample_rate, brightness, q=0.7)
    right = biquad_lowpass_circular(right, sample_rate, brightness, q=0.7)
    return left, right


def synth_cello_swell(
    freq_hz: float,
    duration_sec: float,
    sample_rate: int,
    peak_gain: float = 0.28,
    vibrato_hz: float = 4.6,
    rng: random.Random | None = None,
) -> list[float]:
    """Expressive bowed cello-like harmonic swell via filtered additive sawtooth + bow breath."""
    n = int(round(duration_sec * sample_rate))
    out = [0.0] * n
    local_rng = rng or random.Random(int(freq_hz * 13))
    phase = 0.0
    bow_noise = [local_rng.uniform(-1.0, 1.0) for _ in range(n)]
    bow_noise = biquad_bandpass(bow_noise, sample_rate, freq_hz * 2.4, q=2.5)
    for i in range(n):
        t = i / sample_rate
        u = i / max(1, n - 1)
        # Smooth bell swell
        swell = math.sin(math.pi * u) ** 1.35
        vib = 1.0 + 0.0045 * math.sin(TWO_PI * vibrato_hz * t) * min(1.0, u * 3.0)
        phase += TWO_PI * (freq_hz * vib) / sample_rate
        # Rich odd/even bow spectrum up to 7th harmonic
        sig = 0.0
        for h in range(1, 8):
            if freq_hz * h < sample_rate * 0.42:
                amp = (1.0 / (h ** 1.18)) * (0.85 if h % 2 == 0 else 1.0)
                sig += amp * math.sin(phase * h)
        out[i] = (sig * 0.55 + bow_noise[i] * 0.09) * swell * peak_gain
    filtered = biquad_lowpass(out, sample_rate, 1350.0, q=0.85)
    fade_edges(filtered, sample_rate, fade_in_ms=10.0, fade_out_ms=25.0)
    return filtered


def synth_muted_bass_note(
    freq_hz: float,
    duration_sec: float,
    sample_rate: int,
    gain: float = 0.45,
) -> list[float]:
    n = int(round(duration_sec * sample_rate))
    out = [0.0] * n
    attack = max(1, int(0.015 * sample_rate))
    for i in range(n):
        t = i / sample_rate
        env = min(1.0, i / attack) * math.exp(-t * 4.5)
        tail = 1.0 if i < n - 120 else (n - 1 - i) / 120.0
        sig = (
            0.78 * math.sin(TWO_PI * freq_hz * t)
            + 0.32 * math.sin(TWO_PI * freq_hz * 2.0 * t) * math.exp(-t * 8.0)
            + 0.12 * math.sin(TWO_PI * freq_hz * 3.0 * t) * math.exp(-t * 14.0)
        )
        out[i] = soft_clip(sig, 1.15) * env * tail * gain
    return biquad_lowpass(out, sample_rate, 480.0, q=0.8)


def synth_cinematic_perc_hit(
    sample_rate: int,
    base_hz: float = 62.0,
    duration_sec: float = 0.65,
    gain: float = 0.5,
    seed: int = 101,
) -> list[float]:
    n = int(round(duration_sec * sample_rate))
    rng = random.Random(seed)
    noise = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    noise = biquad_lowpass(noise, sample_rate, 680.0, q=0.8)
    out = [0.0] * n
    phase = 0.0
    for i in range(n):
        t = i / sample_rate
        pitch_hz = base_hz + 58.0 * math.exp(-t / 0.028)
        phase += TWO_PI * pitch_hz / sample_rate
        body = math.sin(phase) * math.exp(-t / 0.19)
        punch = noise[i] * math.exp(-t / 0.035) * 0.45
        tail = 1.0 if i < n - 400 else (n - 1 - i) / 400.0
        out[i] = soft_clip(body + punch, 1.2) * tail * gain
    return out


# ---------------------------------------------------------------------------
# 6 Music Stems & Loops
# ---------------------------------------------------------------------------

def gen_menu_minimal_piano(sample_rate: int = 22050) -> tuple[list[float], list[float]]:
    """Sparse haunting D-minor felt piano chords + warm low pad (16.0s seamless loop)."""
    duration = 16.0
    rng = random.Random(202601)
    # Dm9 -> Bbmaj7 -> Gm7 -> Asus4 (4 bars @ 60 BPM = 16s)
    chords = [
        (0.0, 4.0, [50, 57, 60, 64, 65]),   # Dm9 (D3 A3 C4 E4 F4)
        (4.0, 4.0, [46, 53, 57, 62]),       # Bbmaj7
        (8.0, 4.0, [43, 50, 53, 58, 60]),   # Gm11
        (12.0, 4.0, [45, 52, 57, 62, 64]),  # Asus4(add9)
    ]
    left, right = synth_looped_pad_chord_stereo(
        duration, sample_rate, chords, lfo_hz=0.125, brightness=760.0
    )

    # Sparse haunting melody & rolled noir piano voicings
    piano_events = [
        # Bar 1: Dm9
        (0.00, 38, 0.55, -0.15, 3.8),  # D2 bass
        (0.04, 50, 0.52, -0.10, 3.4),  # D3
        (0.10, 57, 0.48, 0.10, 3.2),   # A3
        (0.16, 65, 0.50, 0.22, 3.2),   # F4
        (1.50, 64, 0.42, 0.25, 2.2),   # E4
        (2.75, 60, 0.38, -0.18, 2.0),  # C4
        # Bar 2: Bbmaj7
        (4.00, 34, 0.54, -0.20, 3.8),  # Bb1
        (4.05, 53, 0.46, 0.05, 3.2),   # F3
        (4.12, 62, 0.50, 0.20, 3.2),   # D4
        (5.50, 69, 0.44, 0.28, 2.5),   # A4
        (6.75, 65, 0.36, 0.14, 1.8),   # F4
        # Bar 3: Gm7
        (8.00, 43, 0.52, -0.15, 3.8),  # G2
        (8.06, 55, 0.46, -0.05, 3.0),  # G3
        (8.14, 58, 0.48, 0.15, 3.0),   # Bb3
        (9.50, 62, 0.44, 0.24, 2.4),   # D4
        (10.75, 67, 0.38, 0.30, 2.0),  # G4
        # Bar 4: Asus4 -> A7b9 hint
        (12.00, 45, 0.55, -0.15, 3.8), # A2
        (12.06, 52, 0.45, 0.00, 3.0),  # E3
        (12.12, 64, 0.48, 0.22, 3.0),  # E4
        (13.50, 65, 0.41, 0.26, 2.2),  # F4 (half-step noir tension)
        (14.75, 61, 0.36, 0.12, 2.1),  # C#4
    ]
    for t_sec, midi, vel, pan, note_dur in piano_events:
        grain = synth_felt_piano_note(midi_to_hz(midi), note_dur, sample_rate, vel, rng)
        add_stereo_grain_wrap(left, right, t_sec, grain, sample_rate, gain=0.85, pan=pan)

    left, right = apply_wrap_reverb_stereo(left, right, sample_rate, wet=0.38, decay=0.58)
    return left, right


def gen_exploration_drone(sample_rate: int = 22050) -> tuple[list[float], list[float]]:
    """Deep dark ambient synth + subtle harmonic cello-like swell (16.0s seamless loop)."""
    duration = 16.0
    rng = random.Random(202602)
    chords = [
        (0.0, 8.0, [38, 45, 50, 57]),  # Deep D pedal (D2 A2 D3 A3)
        (8.0, 8.0, [38, 46, 50, 56]),  # Dark sub-harmonic shift (D2 Bb2 D3 G#3/F3 flavor)
    ]
    left, right = synth_looped_pad_chord_stereo(
        duration, sample_rate, chords, lfo_hz=0.125, brightness=520.0
    )

    # Exact integer-cycle dark sub-drone on D1 (36.75 Hz -> 588 cycles in 16s!) & D2
    n = len(left)
    f_sub = round(midi_to_hz(26) * duration) / duration  # ~36.7 Hz, integer cycles
    f_fifth = round(midi_to_hz(33) * duration) / duration
    for i in range(n):
        t = i / sample_rate
        breath = 0.72 + 0.28 * math.sin(TWO_PI * 2.0 * (t / duration))
        sub = 0.24 * math.sin(TWO_PI * f_sub * t) + 0.12 * math.sin(TWO_PI * f_fifth * t + 0.4)
        left[i] += sub * breath
        right[i] += sub * breath

    # Harmonic cello swells
    swells = [
        (1.0, 50, 6.2, -0.28, 0.26),   # D3
        (5.5, 57, 5.5, 0.26, 0.22),    # A3
        (9.2, 53, 5.8, -0.22, 0.25),   # F3
        (12.2, 52, 4.6, 0.24, 0.20),   # E3
    ]
    for start_s, midi, dur_s, pan, peak in swells:
        grain = synth_cello_swell(midi_to_hz(midi), dur_s, sample_rate, peak_gain=peak, rng=rng)
        add_stereo_grain_wrap(left, right, start_s, grain, sample_rate, gain=0.95, pan=pan)

    left, right = apply_wrap_reverb_stereo(left, right, sample_rate, wet=0.42, decay=0.62)
    return left, right


def gen_interrogation_tension(sample_rate: int = 22050) -> tuple[list[float], list[float]]:
    """Low-intensity rhythmic pulse + muted bass tension (12.0s seamless loop @ 80 BPM)."""
    duration = 12.0
    rng = random.Random(202603)
    beat = 0.75  # 80 BPM
    chords = [
        (0.0, 6.0, [50, 52, 57]),   # D3 E3 A3 suspended tension
        (6.0, 6.0, [50, 53, 56]),   # D3 F3 G#3 noir diminished shade
    ]
    left, right = synth_looped_pad_chord_stereo(
        duration, sample_rate, chords, lfo_hz=0.25, brightness=680.0
    )

    # Muted upright/synth bass pulse every quarter/eighth syncopation
    bass_pattern = [
        (0.0, 38, 0.70), (1.0, 38, 0.45), (2.0, 38, 0.65), (3.0, 41, 0.55),
        (4.0, 38, 0.70), (5.0, 38, 0.45), (6.0, 40, 0.65), (7.0, 37, 0.52),
        (8.0, 38, 0.70), (9.0, 38, 0.48), (10.0, 43, 0.62), (11.0, 41, 0.55),
        (12.0, 38, 0.70), (13.0, 38, 0.46), (14.0, 34, 0.66), (15.0, 33, 0.58),
    ]
    for beat_idx, midi, vel in bass_pattern:
        t_sec = beat_idx * beat
        note = synth_muted_bass_note(midi_to_hz(midi), 0.48, sample_rate, gain=0.48 * vel)
        add_stereo_grain_wrap(left, right, t_sec, note, sample_rate, gain=0.95, pan=-0.06)

    # Subtle clockwork pulse / muffled heartbeat rim tick
    tick_len = int(0.045 * sample_rate)
    for eighth_idx in range(32):
        t_sec = eighth_idx * (beat * 0.5)
        accent = 1.0 if eighth_idx % 4 == 0 else (0.55 if eighth_idx % 2 == 0 else 0.28)
        grain = [
            rng.uniform(-1.0, 1.0) * math.exp(-(i / sample_rate) / 0.008) * 0.14 * accent
            for i in range(tick_len)
        ]
        grain = biquad_bandpass(grain, sample_rate, 980.0 if eighth_idx % 2 == 0 else 1350.0, q=2.2)
        pan = -0.22 if eighth_idx % 2 == 0 else 0.22
        add_stereo_grain_wrap(left, right, t_sec, grain, sample_rate, gain=0.7, pan=pan)

    left, right = apply_wrap_reverb_stereo(left, right, sample_rate, wet=0.25, decay=0.42)
    return left, right


def gen_accusation_escalation(sample_rate: int = 22050) -> tuple[list[float], list[float]]:
    """Rising harmonic urgency + restrained cinematic percussion (12.0s seamless loop @ 120 BPM)."""
    duration = 12.0
    rng = random.Random(202604)
    beat = 0.5  # 120 BPM -> 24 beats = 12.0s
    chords = [
        (0.0, 3.0, [50, 57, 62, 65]),  # Dm
        (3.0, 3.0, [46, 53, 58, 62]),  # Bb
        (6.0, 3.0, [43, 50, 55, 58]),  # Gm
        (9.0, 3.0, [45, 52, 57, 61]),  # A7 drive
    ]
    left, right = synth_looped_pad_chord_stereo(
        duration, sample_rate, chords, lfo_hz=0.5, brightness=1150.0
    )

    # Urgent driving bass + staccato cello ostinato across 24 beats
    roots = [38, 38, 38, 38, 38, 38, 34, 34, 34, 34, 34, 34, 31, 31, 31, 31, 31, 31, 33, 33, 33, 33, 33, 33]
    for b_idx, root in enumerate(roots):
        for sub in (0.0, 0.5):
            t_sec = (b_idx + sub) * beat
            vel = 0.85 if sub == 0.0 else 0.55
            note = synth_muted_bass_note(midi_to_hz(root), 0.24, sample_rate, gain=0.46 * vel)
            add_stereo_grain_wrap(left, right, t_sec, note, sample_rate, gain=0.9, pan=0.0)

        # Urgent ostinato upper strings figure (D4-F4-A4-Bb4 pattern)
        ost_notes = [62, 65, 69, 70]
        ost_midi = ost_notes[b_idx % len(ost_notes)] + (1 if b_idx >= 18 else 0)
        ost = synth_felt_piano_note(midi_to_hz(ost_midi), 0.45, sample_rate, velocity=0.52, rng=rng)
        add_stereo_grain_wrap(left, right, b_idx * beat, ost, sample_rate, gain=0.65, pan=0.25 if b_idx % 2 == 0 else -0.25)

    # Restrained cinematic low percussion on downbeats & syncopations
    hit_main = synth_cinematic_perc_hit(sample_rate, base_hz=58.0, duration_sec=0.55, gain=0.55, seed=401)
    hit_soft = synth_cinematic_perc_hit(sample_rate, base_hz=76.0, duration_sec=0.35, gain=0.34, seed=402)
    for bar_beat in range(0, 24, 3):
        add_stereo_grain_wrap(left, right, bar_beat * beat, hit_main, sample_rate, gain=0.82, pan=-0.08)
        if bar_beat + 1.5 < 24:
            add_stereo_grain_wrap(left, right, (bar_beat + 1.5) * beat, hit_soft, sample_rate, gain=0.68, pan=0.14)

    # Harmonic rising string swell in second half
    swell_hi = synth_cello_swell(midi_to_hz(69), 5.5, sample_rate, peak_gain=0.26, rng=rng)
    add_stereo_grain_wrap(left, right, 6.0, swell_hi, sample_rate, gain=0.85, pan=0.32)

    left, right = apply_wrap_reverb_stereo(left, right, sample_rate, wet=0.28, decay=0.48)
    return left, right


def gen_resolution_success(sample_rate: int = 22050) -> tuple[list[float], list[float]]:
    """Reflective melancholic-triumphant noir resolution cadence (16.0s seamless loop)."""
    duration = 16.0
    rng = random.Random(202605)
    # Dm9 -> Bbmaj7 -> C6 -> Dmaj9 (noir Picardy bittersweet triumph)
    chords = [
        (0.0, 4.0, [50, 57, 60, 65]),   # Dm7
        (4.0, 4.0, [46, 53, 57, 62]),   # Bbmaj7
        (8.0, 4.0, [48, 55, 60, 64]),   # C6
        (12.0, 4.0, [50, 57, 62, 66]),  # Dmaj (F#4 lift)
    ]
    left, right = synth_looped_pad_chord_stereo(
        duration, sample_rate, chords, lfo_hz=0.125, brightness=980.0
    )

    melody = [
        (0.0, 38, 0.56, -0.15, 3.6), (0.08, 65, 0.54, 0.15, 3.2), (2.0, 64, 0.46, 0.20, 2.2),
        (4.0, 34, 0.54, -0.18, 3.6), (4.08, 62, 0.52, 0.12, 3.0), (6.0, 69, 0.50, 0.25, 2.8),
        (8.0, 36, 0.54, -0.14, 3.6), (8.08, 64, 0.52, 0.10, 3.0), (10.0, 67, 0.48, 0.22, 2.8),
        (12.0, 38, 0.60, -0.10, 3.8), (12.08, 57, 0.48, -0.05, 3.4), (12.16, 66, 0.58, 0.18, 3.6),
        (13.5, 69, 0.48, 0.24, 2.8), (14.8, 74, 0.40, 0.20, 2.5),
    ]
    for t_sec, midi, vel, pan, dur in melody:
        grain = synth_felt_piano_note(midi_to_hz(midi), dur, sample_rate, vel, rng)
        add_stereo_grain_wrap(left, right, t_sec, grain, sample_rate, gain=0.88, pan=pan)

    cello = synth_cello_swell(midi_to_hz(54), 4.0, sample_rate, peak_gain=0.22, rng=rng)  # F#3 warm lift
    add_stereo_grain_wrap(left, right, 11.8, cello, sample_rate, gain=0.9, pan=-0.24)
    left, right = apply_wrap_reverb_stereo(left, right, sample_rate, wet=0.40, decay=0.58)
    return left, right


def gen_resolution_failure(sample_rate: int = 22050) -> tuple[list[float], list[float]]:
    """Unresolved somber minor cadence (16.0s seamless loop)."""
    duration = 16.0
    rng = random.Random(202606)
    # Gm7 -> Ebmaj7 -> Asus4 -> Dm(add b6) unresolved
    chords = [
        (0.0, 4.0, [43, 50, 55, 58]),   # Gm7
        (4.0, 4.0, [39, 46, 50, 55]),   # Ebmaj7
        (8.0, 4.0, [45, 52, 57, 62]),   # Asus4
        (12.0, 4.0, [38, 45, 50, 58]),  # Dm(b6) brooding
    ]
    left, right = synth_looped_pad_chord_stereo(
        duration, sample_rate, chords, lfo_hz=0.125, brightness=580.0
    )

    notes = [
        (0.0, 43, 0.52, -0.15, 3.6), (0.1, 67, 0.46, 0.18, 3.0), (2.2, 65, 0.40, 0.22, 2.2),
        (4.0, 39, 0.52, -0.18, 3.6), (4.1, 63, 0.46, 0.14, 3.0), (6.2, 62, 0.38, 0.20, 2.2),
        (8.0, 45, 0.54, -0.12, 3.6), (8.1, 64, 0.44, 0.12, 3.0), (10.2, 61, 0.40, 0.16, 2.5),
        (12.0, 38, 0.56, -0.15, 3.8), (12.1, 58, 0.42, 0.10, 3.2), (14.0, 57, 0.36, -0.10, 2.6),
    ]
    for t_sec, midi, vel, pan, dur in notes:
        grain = synth_felt_piano_note(midi_to_hz(midi), dur, sample_rate, vel, rng)
        add_stereo_grain_wrap(left, right, t_sec, grain, sample_rate, gain=0.82, pan=pan)

    low_cello = synth_cello_swell(midi_to_hz(46), 5.0, sample_rate, peak_gain=0.22, rng=rng)
    add_stereo_grain_wrap(left, right, 3.5, low_cello, sample_rate, gain=0.85, pan=-0.28)
    left, right = apply_wrap_reverb_stereo(left, right, sample_rate, wet=0.38, decay=0.56)
    return left, right


# ---------------------------------------------------------------------------
# 11 Environmental Loops & SFX
# ---------------------------------------------------------------------------

def gen_rain_window(sample_rate: int = 22050) -> tuple[list[float], list[float]]:
    """Filtered rain noise + gentle glass pattering seamless loop (8.0s)."""
    duration = 8.0
    overlap_sec = 0.8
    ext_dur = duration + overlap_sec
    n_ext = int(round(ext_dur * sample_rate))
    rng = random.Random(3031)

    # Pink-ish noise via simple 3-stage Paul Kellet approximation
    def make_rain_bed(seed_offset: int) -> list[float]:
        r = random.Random(3031 + seed_offset)
        b0 = b1 = b2 = 0.0
        bed = [0.0] * n_ext
        for i in range(n_ext):
            white = r.uniform(-1.0, 1.0)
            b0 = 0.99765 * b0 + white * 0.0990460
            b1 = 0.96300 * b1 + white * 0.2965164
            b2 = 0.57000 * b2 + white * 1.0526913
            pink = (b0 + b1 + b2 + white * 0.1848) * 0.14
            bed[i] = pink
        # Muffled behind glass: gentle HP at 220Hz, LP at 2900Hz
        bed = biquad_highpass(bed, sample_rate, 220.0, q=0.6)
        bed = biquad_lowpass(bed, sample_rate, 2900.0, q=0.7)
        return bed

    overlap_n = int(round(overlap_sec * sample_rate))
    left = crossfade_loop_seam(make_rain_bed(1), overlap_n, equal_power=True)
    right = crossfade_loop_seam(make_rain_bed(2), overlap_n, equal_power=True)

    # Gentle random raindrop taps on windowpane (wrapped around 8s loop)
    for _ in range(110):
        t_drop = rng.uniform(0.0, duration)
        freq = rng.uniform(900.0, 2600.0)
        drop_n = int(0.032 * sample_rate)
        amp = rng.uniform(0.05, 0.18)
        pan = rng.uniform(-0.85, 0.85)
        grain = [
            amp * math.exp(-(i / sample_rate) / 0.0045) * math.sin(TWO_PI * freq * (i / sample_rate))
            for i in range(drop_n)
        ]
        add_stereo_grain_wrap(left, right, t_drop, grain, sample_rate, gain=0.65, pan=pan)

    return left, right


def gen_fluorescent_hum(sample_rate: int = 22050) -> list[float]:
    """Subtle 60Hz/120Hz/180Hz ballast lamp hum seamless loop (4.0s)."""
    duration = 4.0
    n = int(round(duration * sample_rate))
    rng = random.Random(3032)
    out = [0.0] * n
    # Exact integer cycles in 4.0s -> 60Hz*4=240, 120Hz*4=480, 180Hz*4=720, 240Hz*4=960
    # Slight integer-cycle ballast flutter at 0.5 Hz (2 cycles) & 1.5 Hz (6 cycles)
    for i in range(n):
        t = i / sample_rate
        flutter = 0.90 + 0.06 * math.sin(TWO_PI * 0.5 * t) + 0.04 * math.sin(TWO_PI * 1.5 * t + 0.8)
        buzz = (
            0.55 * math.sin(TWO_PI * 60.0 * t)
            + 0.34 * math.sin(TWO_PI * 120.0 * t + 0.3)
            + 0.16 * math.sin(TWO_PI * 180.0 * t + 0.7)
            + 0.07 * math.sin(TWO_PI * 240.0 * t + 1.1)
            + 0.025 * math.sin(TWO_PI * 360.0 * t)
        )
        hiss = rng.uniform(-0.008, 0.008)
        out[i] = (buzz * flutter + hiss) * 0.42
    # Filtered softly so buzz sounds warm and non-piercing; filter settle wrapped cleanly
    extended = out + out
    filtered = biquad_lowpass(extended, sample_rate, 680.0, q=0.7)
    return filtered[n:]


def gen_distant_thunder(sample_rate: int = 22050) -> tuple[list[float], list[float]]:
    """Deep rolling distant storm rumble (5.5s one-shot)."""
    duration = 5.5
    n = int(round(duration * sample_rate))
    rng = random.Random(3033)
    white_l = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    white_r = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    rumble_l = biquad_lowpass(biquad_lowpass(white_l, sample_rate, 165.0), sample_rate, 130.0)
    rumble_r = biquad_lowpass(biquad_lowpass(white_r, sample_rate, 165.0), sample_rate, 130.0)
    crack_l = biquad_bandpass(white_l, sample_rate, 360.0, q=1.2)
    crack_r = biquad_bandpass(white_r, sample_rate, 380.0, q=1.2)

    left = [0.0] * n
    right = [0.0] * n
    for i in range(n):
        t = i / sample_rate
        # Multi-peak rolling thunder envelope
        env_main = (
            1.0 * math.exp(-((t - 0.55) / 0.42) ** 2)
            + 0.78 * math.exp(-((t - 1.45) / 0.65) ** 2)
            + 0.52 * math.exp(-((t - 2.65) / 0.85) ** 2)
            + 0.25 * math.exp(-((t - 3.90) / 0.90) ** 2)
        ) * min(1.0, t / 0.12)
        env_crack = math.exp(-((t - 0.35) / 0.18) ** 2) * 0.22
        left[i] = rumble_l[i] * env_main * 2.2 + crack_l[i] * env_crack
        right[i] = rumble_r[i] * env_main * 2.2 + crack_r[i] * env_crack
    fade_edges(left, sample_rate, fade_in_ms=15.0, fade_out_ms=550.0)
    fade_edges(right, sample_rate, fade_in_ms=15.0, fade_out_ms=550.0)
    return left, right


def gen_clock_tick(sample_rate: int = 44100) -> list[float]:
    """Crisp mechanical desk clock escapement tick (0.28s one-shot)."""
    duration = 0.28
    n = int(round(duration * sample_rate))
    rng = random.Random(3034)
    out = [0.0] * n
    for i in range(n):
        t = i / sample_rate
        click = (
            0.55 * math.sin(TWO_PI * 1920.0 * t) * math.exp(-t / 0.0045)
            + 0.38 * math.sin(TWO_PI * 3450.0 * t) * math.exp(-t / 0.0028)
            + 0.30 * math.sin(TWO_PI * 640.0 * t) * math.exp(-t / 0.014)
            + rng.uniform(-0.25, 0.25) * math.exp(-t / 0.0025)
        )
        out[i] = click
    out = biquad_highpass(out, sample_rate, 160.0)
    fade_edges(out, sample_rate, fade_in_ms=0.5, fade_out_ms=20.0)
    return out


def gen_paper_rustle(sample_rate: int = 44100) -> list[float]:
    """Two-stage crisp dossier paper page turn (0.55s one-shot)."""
    duration = 0.55
    n = int(round(duration * sample_rate))
    rng = random.Random(3035)
    raw = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    bp1 = biquad_bandpass(raw, sample_rate, 2400.0, q=1.1)
    bp2 = biquad_bandpass(raw, sample_rate, 5200.0, q=1.6)
    out = [0.0] * n
    for i in range(n):
        t = i / sample_rate
        # Sliding friction envelope + rapid micro-crinkle modulation
        env1 = math.exp(-((t - 0.13) / 0.065) ** 2)
        env2 = math.exp(-((t - 0.30) / 0.095) ** 2) * 0.85
        flutter = 0.65 + 0.35 * math.sin(TWO_PI * 37.0 * t) * math.cos(TWO_PI * 61.0 * t)
        out[i] = (bp1[i] * 0.65 + bp2[i] * 0.55) * (env1 + env2) * flutter
    fade_edges(out, sample_rate, fade_in_ms=6.0, fade_out_ms=40.0)
    return out


def gen_door_creak(sample_rate: int = 44100) -> list[float]:
    """Stick-slip wooden door hinge creak (1.35s one-shot)."""
    duration = 1.35
    n = int(round(duration * sample_rate))
    rng = random.Random(3036)
    out = [0.0] * n
    phase = 0.0
    for i in range(n):
        t = i / sample_rate
        # Variable stick-slip pulse rate mimicking slow hinge tension
        rate = 78.0 + 48.0 * math.sin(TWO_PI * 1.15 * t) - 24.0 * t
        rate = max(35.0, rate)
        phase += rate / sample_rate
        frac = phase - math.floor(phase)
        # Sharp stick-slip impulse + resonant wood harmonics
        slip = math.exp(-frac * 9.0) * (1.0 - frac)
        wood = (
            0.5 * math.sin(TWO_PI * 390.0 * t)
            + 0.35 * math.sin(TWO_PI * 845.0 * t)
            + 0.2 * math.sin(TWO_PI * 1410.0 * t)
        )
        env = math.sin(math.pi * min(1.0, t / 1.15)) ** 0.75 if t < 1.15 else 0.0
        jitter = 0.85 + 0.15 * rng.uniform(-1.0, 1.0)
        out[i] = slip * wood * env * jitter
    out = biquad_bandpass(out, sample_rate, 680.0, q=0.75)
    # Soft door latch click near end
    latch_start = int(1.18 * sample_rate)
    for k in range(int(0.05 * sample_rate)):
        if latch_start + k < n:
            tk = k / sample_rate
            out[latch_start + k] += 0.22 * math.sin(TWO_PI * 420.0 * tk) * math.exp(-tk / 0.008)
    fade_edges(out, sample_rate, fade_in_ms=12.0, fade_out_ms=50.0)
    return out


def gen_footstep_wood(sample_rate: int = 44100) -> list[float]:
    """Hard-sole leather shoe step on hardwood floor (0.32s one-shot)."""
    duration = 0.32
    n = int(round(duration * sample_rate))
    rng = random.Random(3037)
    noise = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    scuff = biquad_bandpass(noise, sample_rate, 1650.0, q=1.4)
    out = [0.0] * n
    phase = 0.0
    for i in range(n):
        t = i / sample_rate
        f_thud = 88.0 + 75.0 * math.exp(-t / 0.015)
        phase += TWO_PI * f_thud / sample_rate
        thud = math.sin(phase) * math.exp(-t / 0.042)
        cavity = 0.45 * math.sin(TWO_PI * 225.0 * t) * math.exp(-t / 0.055)
        heel_tap = 0.32 * math.sin(TWO_PI * 520.0 * t) * math.exp(-t / 0.016)
        # Toe follow-up micro-tap 55ms later
        toe = 0.0
        if t > 0.055:
            tt = t - 0.055
            toe = 0.38 * math.sin(TWO_PI * 135.0 * tt) * math.exp(-tt / 0.028)
        out[i] = thud + cavity + heel_tap + toe + scuff[i] * math.exp(-t / 0.022) * 0.4
    fade_edges(out, sample_rate, fade_in_ms=1.0, fade_out_ms=30.0)
    return out


def gen_evidence_discovery(sample_rate: int = 44100) -> tuple[list[float], list[float]]:
    """Atmospheric noir discovery chime cue (2.2s one-shot stereo)."""
    duration = 2.2
    rng = random.Random(3038)
    left, right = make_stereo_buffer(duration, sample_rate)
    # D4 -> A4 -> F5 delicate investigative shimmer
    notes = [(0.0, 62, 0.55, -0.25), (0.14, 69, 0.52, 0.05), (0.28, 77, 0.48, 0.28)]
    for t_sec, midi, vel, pan in notes:
        grain = synth_felt_piano_note(midi_to_hz(midi), 1.8, sample_rate, velocity=vel, rng=rng)
        add_stereo_grain_linear(left, right, t_sec, grain, sample_rate, gain=0.85, pan=pan)
        # Crystalline bell overtone
        hz = midi_to_hz(midi + 12)
        bell_n = int(1.4 * sample_rate)
        bell = [
            0.14 * math.exp(-(i / sample_rate) / 0.38) * math.sin(TWO_PI * hz * (i / sample_rate))
            for i in range(bell_n)
        ]
        add_stereo_grain_linear(left, right, t_sec, bell, sample_rate, gain=0.75, pan=pan)

    sub = synth_muted_bass_note(midi_to_hz(50), 1.6, sample_rate, gain=0.28)
    add_stereo_grain_linear(left, right, 0.0, sub, sample_rate, gain=0.85, pan=0.0)
    fade_edges(left, sample_rate, fade_in_ms=2.0, fade_out_ms=240.0)
    fade_edges(right, sample_rate, fade_in_ms=2.0, fade_out_ms=240.0)
    return left, right


def gen_contradiction_sting(sample_rate: int = 44100) -> tuple[list[float], list[float]]:
    """Sharp dramatic noir contradiction reveal sting (2.0s one-shot stereo)."""
    duration = 2.0
    rng = random.Random(3039)
    left, right = make_stereo_buffer(duration, sample_rate)

    impact = synth_cinematic_perc_hit(sample_rate, base_hz=54.0, duration_sec=0.85, gain=0.72, seed=3039)
    add_stereo_grain_linear(left, right, 0.0, impact, sample_rate, gain=0.95, pan=0.0)

    # Taut dissonant minor-second / tritone stab (D2, Eb4, A4, F5)
    stab_notes = [(0.0, 38, 0.72, 0.0), (0.01, 63, 0.62, -0.35), (0.02, 69, 0.62, 0.35), (0.04, 77, 0.48, 0.15)]
    for t_sec, midi, vel, pan in stab_notes:
        grain = synth_felt_piano_note(midi_to_hz(midi), 1.85, sample_rate, velocity=vel, rng=rng)
        add_stereo_grain_linear(left, right, t_sec, grain, sample_rate, gain=0.95, pan=pan)

    # Bowed tension bite
    bite = synth_cello_swell(midi_to_hz(63), 1.4, sample_rate, peak_gain=0.30, rng=rng)
    add_stereo_grain_linear(left, right, 0.03, bite, sample_rate, gain=0.85, pan=-0.22)
    fade_edges(left, sample_rate, fade_in_ms=2.0, fade_out_ms=220.0)
    fade_edges(right, sample_rate, fade_in_ms=2.0, fade_out_ms=220.0)
    return left, right


def gen_ui_hover(sample_rate: int = 44100) -> list[float]:
    """Subtle tactile micro-tick for hover states (0.10s one-shot)."""
    duration = 0.10
    n = int(round(duration * sample_rate))
    out = [0.0] * n
    for i in range(n):
        t = i / sample_rate
        out[i] = (
            0.55 * math.sin(TWO_PI * 1050.0 * t) * math.exp(-t / 0.011)
            + 0.25 * math.sin(TWO_PI * 2100.0 * t) * math.exp(-t / 0.006)
        )
    fade_edges(out, sample_rate, fade_in_ms=1.0, fade_out_ms=12.0)
    return out


def gen_ui_select(sample_rate: int = 44100) -> list[float]:
    """Crisp tactile confirm click + soft brass chime (0.20s one-shot)."""
    duration = 0.20
    n = int(round(duration * sample_rate))
    out = [0.0] * n
    for i in range(n):
        t = i / sample_rate
        detent = 0.45 * math.sin(TWO_PI * 380.0 * t) * math.exp(-t / 0.007)
        chime = (
            0.50 * math.sin(TWO_PI * midi_to_hz(74) * t) * math.exp(-t / 0.036)
            + 0.26 * math.sin(TWO_PI * midi_to_hz(81) * t) * math.exp(-t / 0.028)
        )
        out[i] = detent + chime
    fade_edges(out, sample_rate, fade_in_ms=0.8, fade_out_ms=18.0)
    return out


# ---------------------------------------------------------------------------
# Registry & Verification
# ---------------------------------------------------------------------------

ASSET_SPECS: list[tuple[str, str, int, Callable[..., object]]] = [
    ("menu_minimal_piano.wav", "stereo", 22050, gen_menu_minimal_piano),
    ("exploration_drone.wav", "stereo", 22050, gen_exploration_drone),
    ("interrogation_tension.wav", "stereo", 22050, gen_interrogation_tension),
    ("accusation_escalation.wav", "stereo", 22050, gen_accusation_escalation),
    ("resolution_success.wav", "stereo", 22050, gen_resolution_success),
    ("resolution_failure.wav", "stereo", 22050, gen_resolution_failure),
    ("rain_window.wav", "stereo", 22050, gen_rain_window),
    ("fluorescent_hum.wav", "mono", 22050, gen_fluorescent_hum),
    ("distant_thunder.wav", "stereo", 22050, gen_distant_thunder),
    ("clock_tick.wav", "mono", 44100, gen_clock_tick),
    ("paper_rustle.wav", "mono", 44100, gen_paper_rustle),
    ("door_creak.wav", "mono", 44100, gen_door_creak),
    ("footstep_wood.wav", "mono", 44100, gen_footstep_wood),
    ("evidence_discovery.wav", "stereo", 44100, gen_evidence_discovery),
    ("contradiction_sting.wav", "stereo", 44100, gen_contradiction_sting),
    ("ui_hover.wav", "mono", 44100, gen_ui_hover),
    ("ui_select.wav", "mono", 44100, gen_ui_select),
]


def verify_wav_file(path: Path) -> tuple[int, int, int, float, int]:
    """Verify RIFF/WAVE header, PCM readability, non-silence, and finite size."""
    raw = path.read_bytes()
    if len(raw) < 44 or raw[:4] != b"RIFF" or raw[8:12] != b"WAVE":
        raise ValueError(f"Invalid RIFF/WAVE header in {path}")
    with wave.open(str(path), "rb") as wf:
        channels = wf.getnchannels()
        sampwidth = wf.getsampwidth()
        framerate = wf.getframerate()
        nframes = wf.getnframes()
        frames = wf.readframes(nframes)
    if channels not in (1, 2) or sampwidth != 2 or nframes <= 0:
        raise ValueError(f"Unexpected WAV format in {path}")
    sample_count = nframes * channels
    unpacked = struct.unpack(f"<{sample_count}h", frames)
    rms = math.sqrt(sum(s * s for s in unpacked) / len(unpacked))
    if rms <= 1.0:
        raise ValueError(f"WAV file appears silent: {path}")
    duration_sec = nframes / framerate
    return channels, framerate, nframes, duration_sec, path.stat().st_size


def generate_all(output_dir: Path, verify: bool = True) -> list[dict[str, object]]:
    output_dir.mkdir(parents=True, exist_ok=True)
    summary: list[dict[str, object]] = []
    for filename, mode, sample_rate, fn in ASSET_SPECS:
        dest = output_dir / filename
        if mode == "stereo":
            left, right = fn(sample_rate=sample_rate)  # type: ignore[misc]
            peak = 0.72 if filename in ("rain_window.wav", "exploration_drone.wav") else 0.86
            write_wav_stereo(dest, left, right, sample_rate, target_peak=peak)
        else:
            mono = fn(sample_rate=sample_rate)  # type: ignore[misc]
            write_wav_mono(dest, mono, sample_rate)  # type: ignore[arg-type]

        if verify:
            channels, sr, nframes, dur, size_bytes = verify_wav_file(dest)
            summary.append(
                {
                    "file": filename,
                    "channels": channels,
                    "sample_rate": sr,
                    "frames": nframes,
                    "duration_sec": round(dur, 2),
                    "size_bytes": size_bytes,
                }
            )
    return summary


def main(argv: Iterable[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate local WAV audio assets for PARADOX.")
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="Target directory for synthesized WAV files",
    )
    args = parser.parse_args(list(argv) if argv is not None else None)
    results = generate_all(args.output_dir, verify=True)
    total_bytes = sum(int(item["size_bytes"]) for item in results)
    print(f"Generated {len(results)} WAV files in {args.output_dir} ({total_bytes / (1024 * 1024):.2f} MiB total):")
    for row in results:
        print(
            f"  - {row['file']:28s} | {row['channels']}ch | {row['sample_rate']}Hz | "
            f"{row['duration_sec']:5.2f}s | {int(row['size_bytes']) / 1024:7.1f} KiB"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
