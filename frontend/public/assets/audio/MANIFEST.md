# Audio Assets (`frontend/public/assets/audio/`)

All `.wav` files in this directory are **original local neo-noir assets** generated deterministically by `scripts/generate_audio_assets.py` using Python 3.12 standard library DSP synthesis (`wave`, `math`, `struct`, `random`).

## Music Stems & Seamless Loops (22,050 Hz, 16-bit PCM Stereo)

- `menu_minimal_piano.wav` — Sparse D-minor felt piano chords over warm low-pass analog pad (16.0s seamless loop).
- `exploration_drone.wav` — Deep ambient D-pedal sub-drone with bowed cello harmonic swells (16.0s seamless loop).
- `interrogation_tension.wav` — Low-intensity 80 BPM clockwork rhythmic pulse and muted bass ostinato (12.0s seamless loop).
- `accusation_escalation.wav` — 120 BPM rising harmonic urgency, staccato string ostinato, and restrained cinematic percussion (12.0s seamless loop).
- `resolution_success.wav` — Reflective melancholic-triumphant noir Picardy cadence (16.0s seamless loop).
- `resolution_failure.wav` — Unresolved somber minor cadence with desolate pad and cello sustain (16.0s seamless loop).

## Environmental Loops & Sound Effects

- `rain_window.wav` — Muffled pink-noise rain behind glass + randomized glass raindrop taps (8.0s seamless stereo loop, 22,050 Hz).
- `fluorescent_hum.wav` — 60Hz/120Hz/180Hz ballast lamp hum with slow integer-cycle flicker (4.0s seamless mono loop, 22,050 Hz).
- `distant_thunder.wav` — Multi-envelope rolling sub-bass storm rumble (5.5s stereo one-shot, 22,050 Hz).
- `clock_tick.wav` — Crisp mechanical desk clock escapement tick (0.28s mono one-shot, 44,100 Hz).
- `paper_rustle.wav` — Two-stage bandpass-filtered dossier page turn (0.55s mono one-shot, 44,100 Hz).
- `door_creak.wav` — Nonlinear stick-slip wooden door hinge creak + soft latch click (1.35s mono one-shot, 44,100 Hz).
- `footstep_wood.wav` — Hard-sole leather shoe heel/toe impact on hardwood floor (0.32s mono one-shot, 44,100 Hz).
- `evidence_discovery.wav` — Delicate celesta/felt-piano discovery chime cue (2.20s stereo one-shot, 44,100 Hz).
- `contradiction_sting.wav` — Taut dissonant low-impact contradiction reveal sting (2.00s stereo one-shot, 44,100 Hz).
- `ui_hover.wav` — Restrained tactile micro-tick for hover states (0.10s mono one-shot, 44,100 Hz).
- `ui_select.wav` — Authoritative typewriter/bakelite detent confirm click (0.20s mono one-shot, 44,100 Hz).

## Regeneration & License

Regenerate at any time with:

```bash
python3 scripts/generate_audio_assets.py
```

License: Original procedural synthesis — CC0 1.0 / MIT (no third-party copyrighted audio samples).
