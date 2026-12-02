# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""Reel Navidad Look Studio: música original sintetizada en código (sin samples, sin canciones con derechos).

    MOTION_REEL_SKILL=<skill> uv run reel-navidad/audio/score.py

120 bpm, 4/4, 40 beats = 20.0 s, Re mayor. Celesta + glockenspiel (campanitas), cascabeles de trineo,
bajo redondo, bombo suave y chasquidos. Cada cambio de escena cae en un golpe de bombo + cambio de acorde:
3 s (b6) entra el groove, 5 s (b10), 7 s (b14), 10 s (b20), 13 s (b26), 15 s (b30), 17 s (b34 cierre).

Escribe <film>/audio/music.wav y <film>/beats.json (rejilla diseñada: offset 0, periodo 0.5 s,
verificada midiendo el stem de batería).
"""
import json
import os
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal


def _skill_dir():
    if os.environ.get("MOTION_REEL_SKILL"):
        return Path(os.environ["MOTION_REEL_SKILL"])
    found = sorted((Path.home() / ".claude/plugins").glob("**/skills/motion-reel/scripts/dsp.py"))
    if found:
        return found[-1].parent.parent
    sys.exit("set MOTION_REEL_SKILL to the folder that holds the motion-reel SKILL.md")


sys.path.insert(0, str(_skill_dir() / "scripts"))
from dsp import *  # noqa: E402,F403
import dsp  # noqa: E402

HERE = Path(__file__).resolve().parent
FILM = HERE.parent
BPM = 120
BEAT = 60 / BPM
DUR = 20.0
N = int(SR * DUR)
seed(24122026)


def T(beats):
    return beats * BEAT


# ---------------------------------------------------------------- instruments

def celesta(note, length=1.8, bright=1.0):
    """Placa metálica con resonador: fundamental casi pura, 2º parcial corto, golpe inarmónico."""
    f = hz(note)
    n = int(length * SR)
    t = tvec(n)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.95)
    x += 0.28 * np.sin(2 * np.pi * 2 * f * t + 0.4) * np.exp(-t / 0.32)
    x += 0.10 * bright * np.sin(2 * np.pi * 3.0 * f * t + 1.1) * np.exp(-t / 0.11)
    x += 0.07 * bright * np.sin(2 * np.pi * 5.93 * f * t) * np.exp(-t / 0.022)
    x *= 1 - np.exp(-t / 0.0012)
    return x * np.clip((length - t) / 0.08, 0, 1)


def glock(note, length=2.2):
    f = hz(note)
    n = int(length * SR)
    t = tvec(n)
    parts = [(1.0, 1.0, 1.3), (2.76, 0.32, 0.32), (5.40, 0.14, 0.11), (8.93, 0.06, 0.045)]
    x = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / d) for r, a, d in parts)
    x *= 1 - np.exp(-t / 0.0006)
    return x * np.clip((length - t) / 0.1, 0, 1)


def sleigh(intensity=1.0, length=0.32):
    """Cascabeles: racimo de campanitas pequeñas con desfase aleatorio + ruido del sacudón."""
    n = int(length * SR)
    t = tvec(n)
    x = np.zeros(n)
    nb = int(9 + 7 * intensity)
    for _ in range(nb):
        s = int(abs(dsp.rng.normal(0, 0.010 * (0.6 + intensity))) * SR)
        if s >= n - 10:
            continue
        tt = t[: n - s]
        f0 = dsp.rng.uniform(4200, 7600)
        dec = dsp.rng.uniform(0.035, 0.10)
        b = (np.sin(2 * np.pi * f0 * tt) + 0.55 * np.sin(2 * np.pi * f0 * 1.47 * tt + 1.0)
             + 0.3 * np.sin(2 * np.pi * f0 * 2.09 * tt + 2.0)) * np.exp(-tt / dec)
        x[s:] += b * dsp.rng.uniform(0.3, 1.0)
    x /= nb ** 0.5
    x += filt(dsp.rng.standard_normal(n), "highpass", 6500) * np.exp(-t / 0.025) * 0.35
    x *= 1 - np.exp(-t / 0.0008)
    return filt(x, "highpass", 3000)


def snap():
    n = int(0.16 * SR)
    t = tvec(n)
    x = filt(dsp.rng.standard_normal(n), "bandpass", [1700, 4300]) * np.exp(-t / 0.011)
    x += 0.35 * np.sin(2 * np.pi * 1480 * t) * np.exp(-t / 0.007)
    return x * (1 - np.exp(-t / 0.0004))


def sbass(note, length, decay=None):
    """Bajo redondo y suave: seno + armónicos bajos, saturación leve, envolvente de pulsación.
    decay (s): nota final que se apaga sola en vez de sostenerse."""
    f = hz(note)
    n = int(length * SR)
    t = tvec(n)
    x = np.sin(2 * np.pi * f * t) + 0.30 * np.sin(2 * np.pi * 2 * f * t) + 0.08 * np.sin(2 * np.pi * 3 * f * t)
    x = np.tanh(1.25 * x) / np.tanh(1.25)
    x = filt(x, "lowpass", 1000)
    if decay:
        return x * (1 - np.exp(-t / 0.005)) * np.exp(-t / decay) * np.clip((length - t) / 0.2, 0, 1)
    return x * adsr(n, 0.005, 0.28, 0.55, 0.06)


def soft_kick():
    """Bombo redondo con cola completa (el kick de dsp.py se corta a 0.42 s y hace clic)."""
    n = int(0.6 * SR)
    t = tvec(n)
    f = 46 + 95 * np.exp(-t / 0.03) + 20 * np.exp(-t / 0.12)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.22) * (1 - np.exp(-t / 0.0015))
    click = filt(dsp.rng.standard_normal(n) * np.exp(-t / 0.0025), "bandpass", [1500, 5000]) * 0.08
    x = np.tanh(1.5 * (body + click)) / np.tanh(1.5)
    x = filt(x, "lowpass", 2500)
    return x * np.clip((n / SR - t) / 0.1, 0, 1)


# ---------------------------------------------------------------- harmony (beat -> voicing, bass root)

V = {
    "Dmaj7": ["F#3", "A3", "C#4", "E4"],
    "Bm7": ["B3", "D4", "F#4", "A4"],
    "Gmaj7": ["G3", "B3", "D4", "F#4"],
    "A7sus4": ["G3", "A3", "D4", "E4"],
    "A7": ["G3", "A3", "C#4", "E4"],
    "F#m7": ["F#3", "A3", "C#4", "E4"],
    "Em7": ["E3", "G3", "B3", "D4"],
    "Dmaj9": ["F#3", "A3", "C#4", "E4"],
}
HARMONY = [(0, "Dmaj7"), (4, "Bm7"), (6, "Gmaj7"), (10, "A7sus4"), (12, "A7"), (14, "Dmaj7"), (18, "F#m7"),
           (20, "Bm7"), (24, "Gmaj7"), (26, "Em7"), (30, "A7sus4"), (32, "A7"), (34, "Dmaj9"), (40, None)]

# melodía (nota, beat, duración en beats): motivo propio en Re mayor
MELODY = [
    # S1 luces (b0-6): Dmaj7 -> Bm7
    ("A5", 0.0, 0.5), ("D6", 0.5, 0.5), ("C#6", 1.0, 0.5), ("A5", 1.5, 0.5), ("F#5", 2.0, 1.0),
    ("E5", 3.0, 0.5), ("F#5", 3.5, 0.5), ("D5", 4.0, 1.0), ("F#5", 5.0, 0.5), ("A5", 5.5, 0.5),
    # S2 pregunta (b6-10): Gmaj7
    ("B5", 6.0, 1.5), ("A5", 7.5, 0.5), ("F#5", 8.0, 1.0), ("G5", 9.0, 0.5), ("A5", 9.5, 0.5),
    # S3 4 piezas (b10-14): A7sus4 -> A7
    ("D6", 10.0, 1.0), ("E6", 11.0, 0.5), ("D6", 11.5, 0.5), ("C#6", 12.0, 1.0), ("B5", 13.0, 0.5), ("G5", 13.5, 0.5),
    # S4 pieza 1 (b14-20): Dmaj7 -> F#m7 (vuelve el motivo)
    ("A5", 14.0, 0.5), ("D6", 14.5, 0.5), ("C#6", 15.0, 0.5), ("A5", 15.5, 0.5), ("F#5", 16.0, 1.0),
    ("E5", 17.0, 0.5), ("F#5", 17.5, 0.5), ("A5", 18.0, 1.0), ("C#6", 19.0, 0.5), ("E6", 19.5, 0.5),
    # S5 pieza 2 (b20-26): Bm7 -> Gmaj7
    ("D6", 20.0, 1.5), ("C#6", 21.5, 0.5), ("B5", 22.0, 1.0), ("A5", 23.0, 0.5), ("F#5", 23.5, 0.5),
    ("B5", 24.0, 1.0), ("D6", 25.0, 0.5), ("F#6", 25.5, 0.5),
    # S6 pieza 3 (b26-30): Em7
    ("E6", 26.0, 1.0), ("D6", 27.0, 0.5), ("B5", 27.5, 0.5), ("G5", 28.0, 1.0), ("A5", 29.0, 0.5), ("B5", 29.5, 0.5),
    # S7 pieza 4 (b30-34): A7sus4 -> A7
    ("D6", 30.0, 1.0), ("E6", 31.0, 0.5), ("D6", 31.5, 0.5), ("C#6", 32.0, 1.0), ("E6", 33.0, 0.5), ("G6", 33.5, 0.5),
    # S8 cierre (b34-40): Dmaj9, remate descendente
    ("F#6", 34.0, 2.0), ("E6", 36.0, 0.5), ("C#6", 36.5, 0.5), ("A5", 37.0, 0.5), ("F#5", 37.5, 0.5), ("D6", 38.0, 2.0),
]

# glockenspiel en cada golpe de escena (dobla la nota de la melodía)
GLOCK = [("A5", 0.0), ("B5", 6.0), ("D6", 10.0), ("A5", 14.0), ("D6", 20.0), ("E6", 26.0), ("D6", 30.0),
         ("F#6", 34.0), ("D6", 38.0)]

BASS = [
    ("G2", 6, 1.4), ("D3", 7.5, 0.45), ("G2", 8, 0.9), ("B2", 9, 0.45), ("G#2", 9.5, 0.45),
    ("A2", 10, 1.4), ("E2", 11.5, 0.45), ("A2", 12, 0.9), ("C#3", 13, 0.45), ("C#3", 13.5, 0.45),
    ("D3", 14, 1.4), ("A2", 15.5, 0.45), ("D3", 16, 0.9), ("E3", 17, 0.45), ("E2", 17.5, 0.45),
    ("F#2", 18, 1.4), ("C#3", 19.5, 0.45),
    ("B2", 20, 1.4), ("F#2", 21.5, 0.45), ("B2", 22, 0.9), ("A2", 23, 0.45), ("A2", 23.5, 0.45),
    ("G2", 24, 1.4), ("D3", 25.5, 0.45),
    ("E2", 26, 1.4), ("B2", 27.5, 0.45), ("E2", 28, 0.9), ("G2", 29, 0.45), ("G#2", 29.5, 0.45),
    ("A2", 30, 1.4), ("E2", 31.5, 0.45), ("A2", 32, 0.9), ("E2", 33, 0.45), ("C#3", 33.5, 0.45),
    ("D2", 34, 5.6),
]


def chord_at(b):
    cur = None
    for hb, name in HARMONY:
        if b >= hb:
            cur = name
    return cur


def main():
    bells, keys_b, pad_b, bass_b, drums, sleighs = (Bus(DUR, BPM) for _ in range(6))

    # ---- campanitas: celesta melodía + glock en los golpes
    for note, b, d in MELODY:
        g = 0.42 if d >= 1 else 0.34
        bells.add(celesta(note, max(1.2, T(d) + 1.0)), b, g, pan=0.12)
    for note, b in GLOCK:
        bells.add(glock(note, 2.4 if b >= 34 else 1.8), b, 0.22 if b < 34 else 0.3, pan=-0.18)

    # ---- teclado eléctrico (FM) y pad: acordes en cada cambio + síncopa en el "y" del 2
    for (hb, name), (nb, _) in zip(HARMONY[:-1], HARMONY[1:]):
        notes = V[name]
        span = nb - hb
        keys_b.add(keys(notes, T(min(span, 2.5)) + 0.6), hb, 0.30, pan=-0.1)
        if span >= 2 and hb < 34:
            keys_b.add(keys(notes, T(1.0) + 0.3), hb + 1.5, 0.16, pan=0.1)
        if span >= 4 and hb < 34:
            keys_b.add(keys(notes, T(1.0) + 0.3), hb + 3.5, 0.14, pan=0.1)
        lo = [nt[:-1] + str(int(nt[-1]) - 1) for nt in notes]
        pad_b.add(pad_chord(lo + notes[:2], T(span) + 0.35, (700, 1300), attack=0.12, release=0.35,
                            voices=5, detune=0.07), hb, 0.55)

    # ---- bajo (entra con el golpe de 3 s)
    for note, b, d in BASS:
        bass_b.add(sbass(note, T(d), decay=None if b < 34 else 0.9), b, 0.62 if b < 34 else 0.75)

    # ---- batería suave: bombo en 1 y 3 (cada 2 beats), chasquido en 2 y 4, desde b6
    for b in range(6, 34, 2):
        drums.add(soft_kick(), b, 0.85)
    drums.add(soft_kick(), 34, 1.0)
    for b in range(7, 34, 2):
        drums.add(snap(), b, 0.30, pan=0.08)

    # ---- cascabeles: suaves en la intro, redoble hacia el golpe de 3 s, corcheas en el groove
    for b in np.arange(0, 5, 1.0):
        sleighs.add(sleigh(0.5), b, 0.10, pan=0.25)
    for k, b in enumerate(np.arange(5.0, 6.0, 0.125)):
        sleighs.add(sleigh(0.4 + k * 0.08), b, 0.05 + 0.012 * k, pan=0.25)
    for b in np.arange(6, 34, 0.5):
        on = abs(b - round(b)) < 1e-6
        back = on and int(round(b)) % 2 == 1
        sleighs.add(sleigh(1.0 if back else 0.7), b, 0.16 if back else (0.11 if on else 0.08), pan=0.25)
    sleighs.add(sleigh(1.3, 0.6), 34, 0.2, pan=0.25)
    sleighs.add(sleigh(0.6), 35, 0.08, pan=0.25)

    # ---- mezcla del bed
    kick_t = [T(b) for b in range(6, 35, 2)]
    pump = sidechain(kick_t, bass_b.x.shape[1], 0.22, 0.12)
    ir = reverb_ir(2.2, 0.55, seed_=7)
    wet_src = bells.x * 0.5 + keys_b.x * 0.25 + sleighs.x * 0.15
    wet = np.stack([signal.fftconvolve(wet_src[c], ir[c])[: wet_src.shape[1]] for c in range(2)])
    air = np.stack([filt(ch, "highpass", 3500) for ch in bells.x])   # a touch of sparkle on the bells
    bed = (bells.x * 0.9 + air * 0.45 + keys_b.x * 1.0 * pump + pad_b.x * 0.18 * pump + bass_b.x * 0.85
           + drums.x * 0.75 + sleighs.x * 2.3 + wet * 0.32)
    bed = np.stack([filt(ch, "highpass", 30) for ch in bed])[:, :N]
    parts = {"bells": bells.x * 0.9, "keys": keys_b.x * 1.0, "pad": pad_b.x * 0.18, "bass": bass_b.x * 0.85,
             "drums": drums.x * 0.75, "sleigh": sleighs.x * 2.3, "reverb": wet * 0.32}
    ref = np.sqrt(np.mean(bed ** 2)) + 1e-12
    print("stem rms vs mix (dB):", ", ".join(f"{k} {20 * np.log10(np.sqrt(np.mean(v[:, :N] ** 2)) / ref + 1e-12):+.1f}"
                                         for k, v in parts.items()))
    bed /= np.abs(bed).max() + 1e-9
    bed *= 0.5
    fade = int(0.35 * SR)
    bed[:, -fade:] *= np.linspace(1, 0, fade) ** 2
    sf.write(HERE / "music.wav", bed.T, SR, subtype="PCM_24")
    stems = HERE / "stems"
    stems.mkdir(exist_ok=True)
    for name, bus in (("bells", bells), ("bass", bass_b), ("drums", drums), ("sleigh", sleighs)):
        y = bus.x[:, :N]
        sf.write(stems / f"{name}.wav", (y / (np.abs(y).max() + 1e-9) * 0.5).T, SR, subtype="PCM_16")

    # ---- rejilla: diseñada (la síntesis coloca cada nota en la muestra exacta); verificada midiendo
    grid_src = drums.x[:, :N].mean(axis=0)
    measured = measure_beats(grid_src[int(T(6) * SR):], SR, BPM, n_beats=28)
    beats = [round(i * BEAT, 5) for i in range(41)]
    grid = {
        "bpm": BPM, "period": BEAT, "offset": 0.0, "beats": beats, "designed_bpm": BPM,
        "downbeats": beats[2::4],
        "sections": {"luces": [0, 6], "pregunta": [6, 10], "piezas": [10, 14], "p1": [14, 20], "p2": [20, 26],
                     "p3": [26, 30], "p4": [30, 34], "cierre": [34, 40]},
        "measured_check": {"bpm": measured["bpm"], "offset_from_b6_ms": round(measured["offset"] * 1000, 2),
                           "fit_residual_ms": measured["fit_residual_ms"]},
        "source": "reel-navidad/audio/score.py (synthesized on the grid; drum stem measured as a check)",
    }
    (FILM / "beats.json").write_text(json.dumps(grid, indent=1))
    print(f"music.wav {DUR}s @ {BPM} bpm; measured check: {measured['bpm']} bpm, "
          f"offset {measured['offset'] * 1000:.1f} ms from b6, fit rms {measured['fit_residual_ms']} ms")


if __name__ == "__main__":
    main()
