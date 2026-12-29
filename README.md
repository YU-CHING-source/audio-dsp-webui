# SonicFilter Pro-Q 3 — Web Audio PEQ · DSP · I/O Matrix

A studio-grade, zero-dependency Web Audio UI combining a **FabFilter Pro-Q 3-inspired parametric equalizer**, a **real-time DSP processing rack**, and an **interactive drag-to-toggle Dot-Matrix I/O Port Controller**.

## Features

- **Mastering-Grade PEQ (`PEQ`)**
  - Interactive obsidian logarithmic frequency canvas (`10 Hz – 30 kHz`) with dual right-hand scales (clickable `6 / 12 / 30 dB` EQ range + `0 to -100 dBFS` analyzer scale).
  - Double-click anywhere on the canvas to add up to 12 bands; drag nodes for Frequency & Gain, scroll wheel for Q, double-click a node to reset gain.
  - 9 filter shapes (`Bell`, `Low Shelf`, `High Shelf`, `Low Cut`, `High Cut`, `Notch`, `Band Pass`, `Tilt Shelf`, `Flat Tilt`) and multi-slope filtering (`6–48 dB/oct`).
  - Floating arched 3-knob metallic Band HUD (`FREQ`, center `GAIN` with Dynamic EQ range ring, `Q`), Solo audition, Band Stepper, and Stereo / M-S / **5.1 Surround** speaker routing popover.
  - Real-time **Pre+Post** dual FFT spectrum analyzer, `A / B` compare + `Copy`, `Undo / Redo`, EQ Gain Scale (`0%–200%`), Piano Roll note scale, and presets.
- **DSP Rack (`DSP 處理`)**
  - Interactive signal-chain bypass bar.
  - Electronic Crossover (`HPF / LPF`, `12 / 24 dB/oct LR`), Dynamics Compressor with live Gain Reduction meter, Time Alignment (`ms` & `cm`) + Mid-Side Stereo Width + Pan, and Sub Bass / Air Exciter / 180° Phase Invert / Mono Sum.
- **Dot-Matrix I/O Port Controller (`I/O 點陣開關`)**
  - **8×8 Audio Crosspoint Routing Matrix** with per-port power toggles, click-and-drag continuous node painting, and instant routing presets (`1:1 Direct`, `Stereo`, `2.1/5.1`, `Broadcast`, `Clear`).
  - **16-Port Hardware IO Dot-Matrix Switchboard** with live 16-bit LED array, Hex bitmask readout (`0x074F`), and click-and-drag toggling.
- **Segmented LED Meter & Master Output**
  - Far-right green-to-yellow segmented LED peak-hold meter supporting both **5.1 Surround (6ch)** and **Stereo (2ch)** modes.
  - Always-accessible bottom `OUTPUT` Master Volume fader with `− / +` steppers, scroll wheel control, `DIM (-20 dB)`, `MUTE` (`M`), and full JSON configuration export.

## Quick Start

Open `index.html` directly in any modern browser, or serve locally:

```bash
python -m http.server 8765
```

Then visit `http://localhost:8765` and click **▶ 樂曲** (or load a local MP3/WAV/FLAC file) to hear the live Web Audio PEQ & DSP processing.
