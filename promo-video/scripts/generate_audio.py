"""
Studio-grade procedural BGM + Beat-synced UI SFX synthesizer for SproutEd (学芽) 38s promo.
Pure Python stdlib (zero external dependencies), 44.1kHz 16-bit stereo WAV.

Timeline (38.0s = 2280 frames @ 60fps, 125 BPM -> 0.48s per beat):
  0.00 - 5.50s : Act 0 — Tense dark pulse, rapid clock ticks, panic hits -> 5.0s riser + 5.5s crisp reverse whoosh drop
  5.50 - 13.50s: Act 1 — Bright Google-promo upbeat synth marimba/pluck groove + tight kick/hat + drag/click/note reveal chimes
  13.50 - 22.50s: Act 2 — Conversation Tree & Unfolding Margin Annotations: marker swipe, soft paper unfold, branch ticks, snap click
  22.50 - 28.00s: Act 3 — Knowledge Graph constellation: luminous ascending glass arpeggios + node connection pings
  28.00 - 35.00s: Act 4 — Cheat Sheet Print Mode climax: 28.0-28.9s dramatic beat drop ("别抄了。"), 29.0s crisp printer feed + massive beat re-entry + marker highlight + click
  35.00 - 38.00s: Act 5 — 3D card flip whoosh (35.1s) + warm resolved major-9th brand chord & sparkling tail
"""

import math
import os
import random
import struct
import wave

SR = 44100
DURATION = 38.0
N_SAMPLES = int(SR * DURATION)

L = [0.0] * N_SAMPLES
R = [0.0] * N_SAMPLES


def add_stereo(t_start: float, dur: float, fn, gain: float = 1.0, pan: float = 0.0):
    """Mix a mono/stereo generator fn(t_rel, dur) -> float or (l, r) into L/R buffers."""
    i0 = max(0, int(t_start * SR))
    i1 = min(N_SAMPLES, int((t_start + dur) * SR))
    lg = gain * math.cos((pan + 1.0) * math.pi * 0.25)
    rg = gain * math.sin((pan + 1.0) * math.pi * 0.25)
    for i in range(i0, i1):
        t = (i - i0) / SR
        v = fn(t, dur)
        if isinstance(v, tuple):
            L[i] += v[0] * gain
            R[i] += v[1] * gain
        else:
            L[i] += v * lg
            R[i] += v * rg


def midi_to_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


# --- Synth Voices ---

def kick(t: float, dur: float) -> float:
    freq = 44.0 + 130.0 * math.exp(-t * 36.0)
    phase = 2.0 * math.pi * (44.0 * t + (130.0 / 36.0) * (1.0 - math.exp(-t * 36.0)))
    env = math.exp(-t * 11.5) * (1.0 - math.exp(-t * 600.0))
    click = math.exp(-t * 180.0) * math.sin(2.0 * math.pi * 1400.0 * t) * 0.25
    return (math.tanh(math.sin(phase) * 1.4) + click) * env


def tight_snare(t: float, dur: float) -> float:
    # Crisp clap/rim-snare hybrid
    noise = (random.random() * 2.0 - 1.0) * math.exp(-t * 26.0)
    body = math.sin(2.0 * math.pi * (195.0 + 90.0 * math.exp(-t * 45.0)) * t) * math.exp(-t * 22.0)
    return (noise * 0.55 + body * 0.55) * (1.0 - math.exp(-t * 1200.0))


def hihat(t: float, dur: float, open_hat: bool = False) -> float:
    decay = 14.0 if open_hat else 58.0
    # Metallic sum + filtered noise
    n = (random.random() * 2.0 - 1.0)
    metal = (
        math.sin(2.0 * math.pi * 6240.0 * t)
        + math.sin(2.0 * math.pi * 8310.0 * t)
        + math.sin(2.0 * math.pi * 10470.0 * t)
    ) * 0.22
    return (n * 0.65 + metal) * math.exp(-t * decay) * (1.0 - math.exp(-t * 1500.0))


def make_pluck(freq: float, brightness: float = 1.0, decay: float = 7.0):
    def fn(t: float, dur: float) -> float:
        env = math.exp(-t * decay) * (1.0 - math.exp(-t * 260.0))
        b_env = math.exp(-t * (decay * 2.2)) * brightness
        s = (
            math.sin(2.0 * math.pi * freq * t)
            + 0.42 * b_env * math.sin(2.0 * math.pi * freq * 2.0 * t)
            + 0.18 * b_env * math.sin(2.0 * math.pi * freq * 3.0 * t)
            + 0.08 * b_env * math.sin(2.0 * math.pi * freq * 4.0 * t)
        )
        return s * env
    return fn


def make_bass(freq: float, decay: float = 5.5):
    def fn(t: float, dur: float) -> float:
        env = math.exp(-t * decay) * (1.0 - math.exp(-t * 220.0))
        if t > dur - 0.02:
            env *= max(0.0, (dur - t) / 0.02)
        s = (
            math.sin(2.0 * math.pi * freq * t)
            + 0.35 * math.sin(2.0 * math.pi * freq * 2.0 * t) * math.exp(-t * 9.0)
        )
        return math.tanh(s * 1.25) * env
    return fn


def make_pad_chord(midis, attack=0.25, release=0.6):
    freqs = [midi_to_hz(m) for m in midis]
    def fn(t: float, dur: float) -> float:
        a = min(1.0, t / attack)
        r = min(1.0, max(0.0, (dur - t) / release))
        env = a * r
        val = 0.0
        for idx, f in enumerate(freqs):
            det = 1.0 + (idx - 1.5) * 0.0018
            val += math.sin(2.0 * math.pi * f * det * t) * 0.6
            val += math.sin(2.0 * math.pi * f * 2.0 * t) * 0.14
        return val / len(freqs) * env
    return fn


# --- Crisp UI & Cinematic SFX ---

def sfx_tick(t: float, dur: float, pitch: float = 1900.0) -> float:
    return math.sin(2.0 * math.pi * pitch * t) * math.exp(-t * 95.0) * (1.0 - math.exp(-t * 2500.0))


def sfx_ui_click(freq: float = 1150.0):
    def fn(t: float, dur: float) -> float:
        f = freq * (1.0 + 0.35 * math.exp(-t * 140.0))
        return (
            math.sin(2.0 * math.pi * f * t) * math.exp(-t * 70.0)
            + 0.35 * math.sin(2.0 * math.pi * f * 2.3 * t) * math.exp(-t * 120.0)
        )
    return fn


def sfx_whoosh(up: bool = True):
    # Band-swept airy whoosh using modulated noise + sine sweep
    prev = [0.0]
    def fn(t: float, dur: float) -> float:
        p = t / max(dur, 1e-6)
        env = math.sin(math.pi * p) ** 1.6
        if up:
            env *= (p ** 0.7)
        else:
            env *= ((1.0 - p) ** 0.5)
        raw = random.random() * 2.0 - 1.0
        alpha = 0.08 + 0.35 * (p if up else (1.0 - p))
        prev[0] = prev[0] + alpha * (raw - prev[0])
        sweep_f = (180.0 + 950.0 * p) if up else (950.0 - 750.0 * p)
        tone = math.sin(2.0 * math.pi * sweep_f * t) * 0.18
        return (prev[0] * 0.9 + tone) * env
    return fn


def sfx_marker_swipe():
    # Realistic soft felt-tip highlighter swipe on paper
    prev = [0.0]
    def fn(t: float, dur: float) -> float:
        p = t / max(dur, 1e-6)
        env = math.sin(math.pi * p) ** 0.8
        raw = random.random() * 2.0 - 1.0
        prev[0] = prev[0] * 0.72 + raw * 0.28
        hi = (raw - prev[0]) * 0.9
        shimmer = math.sin(2.0 * math.pi * (880.0 + 320.0 * p) * t) * 0.08
        return (hi * 0.7 + shimmer) * env
    return fn


def sfx_printer_slide():
    # Crisp paper ejection + mechanical latch click
    prev = [0.0]
    def fn(t: float, dur: float) -> float:
        p = t / max(dur, 1e-6)
        # Initial mechanical latch
        latch = math.sin(2.0 * math.pi * 620.0 * t) * math.exp(-t * 85.0) * 0.7
        # Crisp paper slide
        raw = random.random() * 2.0 - 1.0
        prev[0] = prev[0] * 0.55 + raw * 0.45
        slide_env = math.sin(math.pi * min(1.0, max(0.0, (t - 0.03) / (dur - 0.03)))) ** 1.2 if t > 0.03 else 0.0
        motor = math.sin(2.0 * math.pi * (340.0 + 180.0 * p) * t) * 0.15 * slide_env
        return latch + (prev[0] * 0.75 + motor) * slide_env
    return fn


def sfx_glass_ping(midi_note: float):
    f = midi_to_hz(midi_note)
    def fn(t: float, dur: float) -> float:
        env = math.exp(-t * 5.8) * (1.0 - math.exp(-t * 500.0))
        return (
            math.sin(2.0 * math.pi * f * t)
            + 0.3 * math.sin(2.0 * math.pi * f * 2.0 * t) * math.exp(-t * 9.0)
            + 0.12 * math.sin(2.0 * math.pi * f * 3.01 * t) * math.exp(-t * 14.0)
        ) * env
    return fn


def build_track():
    random.seed(42)
    beat = 0.48  # 125 BPM

    # ==========================================================
    # ACT 0 (0.00 - 5.50s): Tense Countdown Pulse & Panic Cuts
    # ==========================================================
    # Low tense heartbeat pulse on beats
    for k in range(11):
        t = k * 0.48
        if t < 5.0:
            add_stereo(t, 0.35, kick, gain=0.45 + 0.03 * k, pan=0.0)
            add_stereo(t, 0.05, lambda tt, dd: sfx_tick(tt, dd, 2200.0 if k % 2 == 0 else 1650.0), gain=0.22, pan=-0.15 if k % 2 == 0 else 0.15)
            # Sub tension drone hit
            add_stereo(t, 0.42, make_bass(midi_to_hz(38), decay=4.5), gain=0.24, pan=0.0)

    # Rapid panic card hits at 1.8s, 2.6s, 3.4s
    for idx, t_hit in enumerate([1.80, 2.60, 3.40]):
        add_stereo(t_hit, 0.18, tight_snare, gain=0.42, pan=(-0.35 + idx * 0.35))
        add_stereo(t_hit, 0.10, sfx_ui_click(900 + idx * 220), gain=0.35, pan=(-0.3 + idx * 0.3))

    # 4.20 - 5.45s: Collapse & Reverse Riser into SproutEd logo reveal!
    add_stereo(4.20, 1.25, sfx_whoosh(up=True), gain=0.52, pan=0.0)
    add_stereo(4.35, 1.0, sfx_glass_ping(74), gain=0.22, pan=-0.2)
    add_stereo(4.75, 0.8, sfx_glass_ping(78), gain=0.24, pan=0.2)
    add_stereo(5.15, 0.6, sfx_glass_ping(81), gain=0.28, pan=0.0)

    # 5.50s: CLEAN DROP IMPACT!
    add_stereo(5.50, 0.45, kick, gain=0.72, pan=0.0)
    add_stereo(5.50, 1.2, sfx_glass_ping(86), gain=0.32, pan=0.0)

    # ==========================================================
    # MAIN GROOVE (5.50 - 35.00s) with dramatic pause at 28.00 - 29.00s ("别抄了。")
    # Key: D major / B minor upbeat modern tech promo progression
    # Chords (2 bars = 4 beats = 1.92s each):
    #   Bm9 (47) -> Gmaj9 (43) -> Dmaj9 (50) -> Aadd9 (45)
    # ==========================================================
    progression = [
        (47, [59, 62, 66, 69, 73]),  # Bm9
        (43, [55, 59, 62, 66, 69]),  # Gmaj9
        (50, [62, 66, 69, 73, 76]),  # Dmaj9
        (45, [57, 61, 64, 69, 71]),  # Aadd9
    ]

    melody_pattern = [0, 2, 3, 4, 2, 3, 1, 4]  # eighth-note arp indices

    t_bar_start = 5.50
    chord_idx = 0
    while t_bar_start < 34.9:
        bass_midi, chord_midis = progression[chord_idx % len(progression)]
        # Dramatic beat drop for "凌晨 3 点手抄小抄？别抄了。" (27.90 - 28.98s)
        in_dramatic_pause = (27.85 <= t_bar_start < 28.95)

        if not in_dramatic_pause:
            # Warm subtle pad
            pad_dur = min(1.92, 35.0 - t_bar_start)
            if t_bar_start < 27.8 and t_bar_start + pad_dur > 28.0:
                pad_dur = 28.0 - t_bar_start
            if pad_dur > 0.2:
                add_stereo(t_bar_start, pad_dur, make_pad_chord(chord_midis[:4], 0.18, 0.35), gain=0.14, pan=0.0)

        # 4 beats per chord block
        for b in range(4):
            bt = t_bar_start + b * beat
            if bt >= 35.0:
                break
            if 27.95 <= bt < 28.98:
                continue

            # Kick on 1 & 3 (and punchier during Act 4 climax 29.0-35.0)
            climax = bt >= 28.98
            if b in (0, 2):
                add_stereo(bt, 0.35, kick, gain=0.62 if climax else 0.50, pan=0.0)
            if b == 2 and climax:
                add_stereo(bt + beat * 0.75, 0.30, kick, gain=0.38, pan=0.0)

            # Snare/clap on 2 & 4
            if b in (1, 3):
                add_stereo(bt, 0.18, tight_snare, gain=0.38 if climax else 0.30, pan=0.05)

            # Crisp 16th-feel hi-hats
            add_stereo(bt, 0.06, lambda tt, dd: hihat(tt, dd, False), gain=0.14, pan=0.25)
            add_stereo(bt + beat * 0.5, 0.09, lambda tt, dd: hihat(tt, dd, b == 3), gain=0.18 if b == 3 else 0.11, pan=-0.22)

            # Bouncy synth bass
            if b in (0, 2):
                add_stereo(bt, 0.40, make_bass(midi_to_hz(bass_midi), decay=6.0), gain=0.34 if climax else 0.28, pan=0.0)
            elif b == 3:
                add_stereo(bt + beat * 0.5, 0.22, make_bass(midi_to_hz(bass_midi + 2), decay=7.5), gain=0.22, pan=0.0)

            # Plucky Google-promo arpeggio on eighth notes
            for sub in range(2):
                nt = bt + sub * (beat * 0.5)
                if nt >= 35.0 or (27.95 <= nt < 28.98):
                    continue
                step_i = b * 2 + sub
                note_m = chord_midis[melody_pattern[step_i % len(melody_pattern)]]
                if climax and step_i % 2 == 0:
                    note_m += 12  # brighter octave shimmer during Cheat Sheet reveal
                pan = -0.35 if sub == 0 else 0.35
                add_stereo(nt, 0.32, make_pluck(midi_to_hz(note_m), brightness=1.15 if climax else 0.85, decay=8.5), gain=0.19 if climax else 0.15, pan=pan)

        t_bar_start += 4 * beat
        chord_idx += 1

    # ==========================================================
    # LAYERED UI SFX SYNCED TO EXACT SCENE EVENTS
    # ==========================================================
    # Act 1 (5.5 - 13.5s): Files drop, mode toggle, plan confirm, note zoom, exercises slide
    add_stereo(6.20, 0.15, sfx_ui_click(1100), gain=0.32, pan=-0.2)
    add_stereo(6.75, 0.15, sfx_ui_click(1450), gain=0.38, pan=0.1)  # toggle 考前冲刺
    add_stereo(7.80, 0.40, sfx_whoosh(up=False), gain=0.28, pan=0.0)  # zoom into colorful note
    add_stereo(8.30, 0.50, sfx_glass_ping(78), gain=0.24, pan=-0.15)  # 笔记写好了
    add_stereo(9.70, 0.50, sfx_glass_ping(81), gain=0.25, pan=0.15)   # 坑标红了
    add_stereo(11.40, 0.35, sfx_whoosh(up=False), gain=0.26, pan=0.25)  # 题直接刷 slide-in
    add_stereo(11.65, 0.15, sfx_ui_click(1600), gain=0.34, pan=0.25)

    # Act 2 (13.5 - 22.5s): Cross out chat, highlighter swipe, unfold notes/sub-chats, jump split pane
    add_stereo(13.55, 0.25, sfx_whoosh(up=False), gain=0.34, pan=0.0)
    add_stereo(14.80, 0.42, sfx_marker_swipe(), gain=0.45, pan=-0.25)  # yellow highlight swipe
    add_stereo(15.65, 0.15, sfx_ui_click(1380), gain=0.38, pan=-0.1)   # click badge "2"
    add_stereo(15.80, 0.55, sfx_whoosh(up=True), gain=0.30, pan=0.25)  # unfold margin annotations
    add_stereo(16.10, 0.45, sfx_glass_ping(83), gain=0.22, pan=0.3)
    add_stereo(16.40, 0.45, sfx_glass_ping(86), gain=0.22, pan=0.35)
    add_stereo(18.80, 0.15, sfx_ui_click(1520), gain=0.40, pan=0.2)    # click sub-chat -> dual pane
    add_stereo(19.00, 0.40, sfx_whoosh(up=False), gain=0.30, pan=0.0)
    add_stereo(21.10, 0.15, sfx_ui_click(1720), gain=0.36, pan=-0.2)   # jump back to highlight

    # Act 3 (22.5 - 28.0s): Knowledge graph constellation pings
    add_stereo(22.55, 0.45, sfx_whoosh(up=True), gain=0.30, pan=0.0)
    for idx, (pt, note) in enumerate([(23.6, 74), (24.1, 78), (24.6, 81), (25.1, 86), (25.8, 88)]):
        add_stereo(pt, 0.65, sfx_glass_ping(note), gain=0.24, pan=-0.4 + idx * 0.2)

    # Act 4 (28.0 - 35.0s): Dramatic pause "别抄了。" -> Printer eject slam -> Highlight on A4 paper
    add_stereo(28.00, 0.18, tight_snare, gain=0.35, pan=0.0)  # clean stop accent
    add_stereo(28.95, 0.60, sfx_printer_slide(), gain=0.58, pan=0.0)  # CRISP PAPER EJECT!
    add_stereo(29.00, 0.45, kick, gain=0.78, pan=0.0)                 # MASSIVE DROP RE-ENTRY!
    add_stereo(32.10, 0.48, sfx_marker_swipe(), gain=0.52, pan=0.1)   # highlight directly on A4 sheet
    add_stereo(33.40, 0.15, sfx_ui_click(1650), gain=0.42, pan=0.3)   # print button click

    # Act 5 (35.0 - 38.0s): 3D Flip Callback + Brand Lockup Warm Chord
    add_stereo(35.05, 0.45, sfx_whoosh(up=False), gain=0.42, pan=0.0)
    add_stereo(35.25, 0.45, kick, gain=0.58, pan=0.0)
    # Warm Dmaj9 resolution chord on SproutEd lockup (36.0 - 38.0s)
    add_stereo(35.85, 2.15, make_pad_chord([50, 62, 66, 69, 73, 76], 0.12, 1.2), gain=0.34, pan=0.0)
    add_stereo(35.95, 1.4, sfx_glass_ping(74), gain=0.24, pan=-0.25)
    add_stereo(36.12, 1.4, sfx_glass_ping(81), gain=0.24, pan=0.25)
    add_stereo(36.28, 1.6, sfx_glass_ping(86), gain=0.28, pan=0.0)

    # Soft limiter & normalize to -1.2 dBFS
    peak = max(max(abs(x) for x in L), max(abs(x) for x in R), 1e-6)
    target = 0.87
    scale = target / peak

    out_dir = os.path.join(os.path.dirname(__file__), "..", "public")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "audio.wav")

    with wave.open(out_path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        buf = bytearray(N_SAMPLES * 4)
        for i in range(N_SAMPLES):
            lv = max(-1.0, min(1.0, math.tanh(L[i] * scale * 1.05)))
            rv = max(-1.0, min(1.0, math.tanh(R[i] * scale * 1.05)))
            struct.pack_into("<hh", buf, i * 4, int(lv * 32767), int(rv * 32767))
        wf.writeframes(buf)

    print(f"Generated {out_path} ({DURATION}s, {SR}Hz stereo, peak_pre={peak:.3f})")


if __name__ == "__main__":
    build_track()
