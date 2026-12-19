#!/usr/bin/env python3
"""Music bed and sound effects for the diktat r1 video.

    python3 music.py out/        -> out/music.wav, out/sfx.wav (44.1 kHz stereo, 66 s)

The music is written here note by note (MIDI via mido) and played by FluidSynth with the MuseScore General
SoundFont: sampled grand piano, tine electric piano, slow strings, fingered bass and a standard drum kit (MIT licence).
pedalboard and numpy do the mix: EQ, compression, a shared reverb, side-chain ducking under the kick and a limiter.
No bells or chimes. Needs:
    apt install fluidsynth musescore-general-soundfont
    pip install mido pedalboard

100 BPM, one bar = 2.4 s; the video's scene cuts sit on this grid (timeline.json). F major.
  bars  0-1   intro (hook): rolled piano chords, a string swell
  bars  2-9   groove (record ... clean up): bass, kick, shaker, broken piano chords; e-piano and side stick from bar 6
  bars 10-14  build (meetings, copy): claps, hi-hats, strings, a snare fill into the lift
  bars 15-21  lift (Android, Unisono Web): the piano melody
  bars 22-23  breakdown (your keys): drums out, muffled, the end of the melody once more, quietly
  bar  24     build (light or dark): kick on every beat, snare roll, reversed cymbal
  bar  25     final Fadd9 on the end card (60 s), ringing out to 66 s
The sound effects are synthesised with numpy and placed on the events in timeline.json.
"""
import json, os, subprocess, sys, tempfile
import numpy as np
import mido
from pedalboard import (Pedalboard, Chorus, Compressor, Delay, HighpassFilter, HighShelfFilter, Limiter,
                        LowpassFilter, LowShelfFilter, Reverb)
from pedalboard.io import AudioFile

SR = 44100
BPM = 100
BEAT = 60 / BPM          # 0.6 s
BAR = 4 * BEAT           # 2.4 s
HERE = os.path.dirname(os.path.abspath(__file__))
TL = json.load(open(os.path.join(HERE, 'timeline.json')))
DUR = TL['duration']
N = int(DUR * SR)
NT = int((DUR + 3) * SR)  # working length, with room for tails
SF = os.environ.get('SOUNDFONT', '/usr/share/sounds/sf3/MuseScore_General.sf3')
rng = np.random.default_rng(7)


# ---------- harmony ----------
# voicing around middle C (MIDI note numbers) and bass root
CH = {
    'Fmaj9': ([53, 57, 60, 64, 67], 41), 'Fmaj7': ([53, 57, 60, 64], 41), 'F': ([53, 57, 60, 65], 41),
    'Am7': ([55, 57, 60, 64], 45), 'Dm7': ([53, 57, 60, 62], 38), 'Dm9': ([53, 57, 60, 64], 38),
    'Bbmaj7': ([53, 57, 58, 62], 34), 'Gm7': ([53, 55, 58, 62], 43), 'C': ([52, 55, 60, 62], 36),
    'C/E': ([52, 55, 60, 64], 40), 'Csus': ([53, 55, 60, 65], 36), 'Fadd9': ([53, 57, 60, 67], 41),
}
# one entry per bar; a pair splits the bar into halves
PROG = (['Fmaj9', 'Bbmaj7']                                  # 0-1   intro
        + ['Fmaj7', 'Am7', 'Dm7', 'Bbmaj7'] * 2               # 2-9   groove
        + ['Gm7', 'C', 'Am7', 'Dm7', ['Bbmaj7', 'Csus']]      # 10-14 build
        + ['F', 'C/E', 'Dm7', 'Bbmaj7', 'F', 'C/E', 'Gm7']    # 15-21 lift
        + ['Dm9', 'Bbmaj7', ['Csus', 'C']]                    # 22-24 breakdown, build
        + ['Fadd9'])                                          # 25    end card (60 s)
FINAL = 25
assert len(PROG) == FINAL + 1 and FINAL * BAR == 60.0


def chords(b):
    """[(name, start beat within the bar, length in beats)] for bar b."""
    p = PROG[b]
    return [(p, 0, 4)] if isinstance(p, str) else [(p[0], 0, 2), (p[1], 2, 2)]


# the hook, in 8ths: (bar, position, length, MIDI note); C5 = 72
MELODY = [
    (14, 7, 1, 69),
    (15, 0, 3, 72), (15, 3, 1, 69), (15, 4, 2, 72), (15, 6, 2, 74),
    (16, 0, 3, 72), (16, 3, 1, 67), (16, 4, 1, 72), (16, 5, 1, 74), (16, 6, 2, 76),
    (17, 0, 3, 77), (17, 3, 1, 76), (17, 4, 2, 74), (17, 6, 2, 72),
    (18, 0, 4, 74), (18, 4, 2, 72), (18, 6, 2, 69),
    (19, 0, 3, 72), (19, 3, 1, 69), (19, 4, 2, 72), (19, 6, 2, 74),
    (20, 0, 3, 72), (20, 3, 1, 67), (20, 4, 1, 72), (20, 5, 1, 74), (20, 6, 2, 76),
    (21, 0, 3, 77), (21, 3, 1, 76), (21, 4, 4, 74),
]
ECHO = [(22, 0, 3, 77), (22, 3, 1, 76), (22, 4, 4, 74), (23, 0, 4, 74), (23, 4, 2, 72), (23, 6, 2, 69)]


# ---------- parts (MIDI) ----------
class Part:
    def __init__(self, program, drums=False):
        self.program, self.drums, self.notes, self.ccs = program, drums, [], []

    def note(self, beat, dur, pitch, vel, human=0.0):
        """Add a note at `beat` (from the start), `dur` beats long. `human` = timing spread in seconds."""
        if human:
            beat += rng.normal(0, human) / BEAT
            vel += rng.normal(0, 4)
        self.notes.append((max(0.0, beat), dur, int(pitch), int(np.clip(vel, 1, 127))))

    def cc(self, beat, num, val):
        self.ccs.append((max(0.0, beat), num, int(np.clip(val, 0, 127))))

    def ramp(self, b0, b1, v0, v1, num=11, steps=24):
        for i in range(steps + 1):
            self.cc(b0 + (b1 - b0) * i / steps, num, v0 + (v1 - v0) * i / steps)


def render(part, tmp, name):
    """Write the part as a MIDI file, play it with FluidSynth (its own reverb and chorus off), return (2, NT)."""
    ch, tpb = (9 if part.drums else 0), 480
    ev = [(0, -1, mido.Message('program_change', channel=ch, program=part.program))]
    for b, d, p, v in part.notes:
        t0 = round(b * tpb)
        ev.append((t0, 1, mido.Message('note_on', channel=ch, note=p, velocity=v)))
        ev.append((max(t0 + 1, round((b + d) * tpb)), 0, mido.Message('note_off', channel=ch, note=p, velocity=0)))
    for b, num, v in part.ccs:
        ev.append((round(b * tpb), 0, mido.Message('control_change', channel=ch, control=num, value=v)))
    # a last event after the end, so the render covers all tails
    ev.append((round((DUR + 2.5) / BEAT * tpb), 2, mido.Message('control_change', channel=ch, control=7, value=100)))
    ev.sort(key=lambda e: (e[0], e[1]))
    mid = mido.MidiFile(ticks_per_beat=tpb)
    tr = mido.MidiTrack()
    mid.tracks.append(tr)
    tr.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(BPM)))
    last = 0
    for t, _, m in ev:
        tr.append(m.copy(time=t - last))
        last = t
    mpath, wpath = os.path.join(tmp, name + '.mid'), os.path.join(tmp, name + '.wav')
    mid.save(mpath)
    subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.5', '-r', str(SR), '-O', 'float',
                    '-T', 'wav', '-F', wpath, SF, mpath], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with AudioFile(wpath) as f:
        assert f.samplerate == SR
        a = f.read(f.frames)
    out = np.zeros((2, NT))
    n = min(NT, a.shape[1])
    out[:, :n] = a[:, :n]
    return out


def compose():
    piano, melody, ep, strings, bass = Part(0), Part(0), Part(4), Part(49), Part(33)
    drums, crash = Part(0, drums=True), Part(0, drums=True)
    KICK, STICK, SNARE, CLAP, HH, OHH, CRASH, SHAKER = 36, 37, 38, 39, 42, 46, 49, 82
    kicks = []  # seconds, for the side-chain

    def kick(beat, vel):
        drums.note(beat, 0.25, KICK, vel)
        kicks.append(beat * BEAT)

    for b in range(FINAL):
        t = b * 4  # bar start in beats
        for name, off, ln in chords(b):
            v, root = CH[name]
            s = t + off
            # piano: sustain pedal per chord (up just before, down just after the change)
            piano.cc(s - 0.03, 64, 0)
            piano.cc(s + 0.08, 64, 127)
            if b < 2:  # intro: soft rolled chords, a pickup into the groove
                for i, m in enumerate([root + 12] + v):
                    piano.note(s + i * 0.04 + 0.05, 3.9, m, 52 + 4 * i, human=0.004)
                if b == 1:
                    piano.note(t + 3, 0.5, 69, 50, 0.004)
                    piano.note(t + 3.5, 0.5, 72, 55, 0.004)
            elif b < 15:  # broken chords in 8ths, an octave up once the e-piano is in
                tones = sorted(v + [v[1] + 12]) if b < 6 else sorted(m + 12 for m in v + [v[1] + 12])
                pat = [0, 2, 3, 4, 1, 3, 2, 4]
                for i in range(int(ln * 2)):
                    if b == 14 and off == 2 and i >= 3:
                        break  # room for the pickup note of the melody
                    acc = 10 if i % 4 == 0 else (4 if i % 2 == 0 else 0)
                    piano.note(s + i * 0.5, 0.5, tones[pat[(i + off * 2) % 8]], (40 if b < 6 else 46) + acc, human=0.006)
            elif b in (22, 23):  # breakdown: held chords, soft
                for m in [root + 12] + v:
                    piano.note(s + 0.02, 3.9, m, 44, human=0.004)
            elif b == 24:  # build: chords on every beat, getting louder
                for q in range(int(ln)):
                    for m in v:
                        piano.note(s + q, 0.9, m, 46 + 6 * (off + q), human=0.004)

            # e-piano: syncopated comping (1, 2&, 3&) from bar 6, held chords in the breakdown and build
            if 6 <= b <= 21:
                hits = [(0, 1.4, 62), (1.5, 0.9, 50), (2.5, 1.4, 56)] if ln == 4 else [(0, 1.4, 60)]
                for q, d, vel in hits:
                    for m in v:
                        ep.note(s + q, d, m, vel + (6 if b >= 15 else 0), human=0.005)
            elif b in (22, 23, 24):
                for m in v:
                    ep.note(s, ln - 0.1, m, 48 if b < 24 else 58, human=0.004)

            # strings: long notes (low root, two upper chord tones), swells via expression (CC 11)
            if b < 2 or b >= 10:
                strings.note(s, ln, root + 12, 60)
                strings.note(s, ln, root + 24, 64)
                for m in v[2:]:
                    strings.note(s, ln, m + 12, 70)

            # bass: from bar 2, locked to the kick (1, 2&, 3), octave pop on 4
            if 2 <= b <= 21:
                pat = ([(0, 1.4, 0, 90), (1.5, 0.45, 0, 70), (2, 1.9, 0, 84)] if b < 6 else
                       [(0, 0.9, 0, 92), (1.5, 0.45, 0, 72), (2, 0.9, 0, 86), (3, 0.4, 12, 70), (3.5, 0.45, 0, 76)])
                if ln == 2:
                    pat = [(0, 0.9, 0, 90), (1, 0.45, 0, 74), (1.5, 0.45, 0, 78)]
                for q, d, o, vel in pat:
                    bass.note(s + q, d, root + o, vel, human=0.003)
            elif b in (22, 23):
                bass.note(s, 3.8, root, 78)
            elif b == 24:
                for i in range(int(ln * 2)):
                    if off == 2 and i == 3:
                        break  # silence before the final chord
                    bass.note(s + i * 0.5, 0.45, root, 70 + 4 * (off * 2 + i))

        # drums
        if 2 <= b <= 21:
            if b == 14:
                kick(t, 92)
                kick(t + 1.5, 70)
                for i in range(8):  # snare fill over beats 3 and 4
                    drums.note(t + 2 + i * 0.25, 0.2, SNARE, 40 + 7 * i)
            else:
                kick(t, 96)
                kick(t + 1.5, 70)
                kick(t + 2, 88)
                if b >= 15 and b % 2 == 0:
                    kick(t + 3.5, 66)
            for i in range(8 if b == 14 else 16):  # shaker 16ths, accent on the off-beat 8ths
                drums.note(t + i * 0.25, 0.2, SHAKER, [34, 22, 46, 22][i % 4] + (6 if b >= 10 else 0), human=0.003)
            if 6 <= b <= 9:
                for q in (1, 3):
                    drums.note(t + q, 0.2, STICK, 62, human=0.003)
            if 10 <= b <= 21 and b != 14:
                for q in (1, 3):
                    drums.note(t + q, 0.25, CLAP, 82 if b >= 15 else 74, human=0.003)
                    drums.note(t + q, 0.25, SNARE, 50 if b >= 15 else 40)
                for i in range(8):
                    if i % 2:
                        drums.note(t + i * 0.5, 0.2, HH, 62 if b >= 15 else 54, human=0.003)
                    elif b >= 15:
                        drums.note(t + i * 0.5, 0.2, HH, 40, human=0.003)
                if b >= 15 and b % 2 == 1:
                    drums.note(t + 3.5, 0.4, OHH, 52)
        elif b in (22, 23):
            for i in range(16):
                drums.note(t + i * 0.25, 0.2, SHAKER, [26, 16, 32, 16][i % 4], human=0.003)
        elif b == 24:
            for q in range(4):
                kick(t + q, 76 + 6 * q)
            steps = [i * 0.25 for i in range(8)] + [2 + i * 0.125 for i in range(14)]
            for i, st in enumerate(steps):  # snare roll, 16ths then 32nds, stops 1/4 beat before 60 s
                drums.note(t + st, 0.12, SNARE, 30 + int(68 * i / (len(steps) - 1)))

    # end card: rolled Fadd9 over a low F, held strings and e-piano, one kick and a soft crash
    t = FINAL * 4
    piano.cc(t - 0.03, 64, 0)
    piano.cc(t + 0.08, 64, 127)
    for i, m in enumerate([29, 41, 48, 53, 57, 60, 67, 72, 77]):
        piano.note(t + i * 0.06, 9.5, m, 70 - 2 * i)
    for m in CH['Fadd9'][0]:
        ep.note(t, 8, m, 54)
        strings.note(t, 9, m + 12, 72)
    strings.note(t, 9, 53, 60)
    bass.note(t, 6, 29, 92)
    kick(t, 100)
    drums.note(t, 2, CRASH, 62)

    # melody: piano, doubled an octave below; a quiet echo of its last phrase in the breakdown
    for b, p8, l8, m in MELODY:
        melody.note(b * 4 + p8 * 0.5, l8 * 0.5 * 0.95, m, 84 if p8 % 4 == 0 else 74, human=0.005)
        melody.note(b * 4 + p8 * 0.5, l8 * 0.5 * 0.95, m - 12, 58, human=0.005)
    for b, p8, l8, m in ECHO:
        melody.note(b * 4 + p8 * 0.5, l8 * 0.5 * 0.95, m, 56, human=0.005)

    # crash at the lift (36 s); the reversed crashes are made from a single hit
    drums.note(15 * 4, 2, CRASH, 70)
    crash.note(0, 4, CRASH, 96)

    # string dynamics (expression, in beats): swell in the intro, soft build, full lift, swell into the end card
    strings.ramp(0, 7.5, 30, 92)
    strings.ramp(40, 56, 40, 80)
    strings.ramp(56, 60, 80, 100)
    strings.ramp(88, 92, 80, 64)
    strings.ramp(96, 100, 64, 110)
    return dict(piano=piano, melody=melody, ep=ep, strings=strings, bass=bass, drums=drums, crash=crash), kicks


# ---------- mixing ----------
def fx(chain, x):
    return chain(x.astype(np.float32), SR).astype(np.float64)


def active_rms_db(x):
    """Loudness of the parts where the stem plays: mean power of 100 ms windows within 30 dB of the loudest."""
    w = int(0.1 * SR)
    m = x.mean(0)[: len(x[0]) // w * w].reshape(-1, w)
    p = (m ** 2).mean(1)
    p = p[p > p.max() * 1e-3]
    return 10 * np.log10(p.mean() + 1e-20)


def level(x, target_db):
    return x * 10 ** ((target_db - active_rms_db(x)) / 20)


def envelope(points):
    """Piecewise-linear curve over the working length from [(seconds, value), ...]."""
    return np.interp(np.arange(NT) / SR, [p[0] for p in points], [p[1] for p in points])


def place(x, t_end):
    """A working-length buffer with x placed so that it ends at t_end seconds."""
    out = np.zeros((2, NT))
    i = int(t_end * SR) - x.shape[1]
    out[:, max(0, i):i + x.shape[1]] = x[:, max(0, -i):]
    return out


def music(stems=None):
    parts, kicks = compose()
    with tempfile.TemporaryDirectory() as tmp:
        st = {k: render(p, tmp, k) for k, p in parts.items()}

    piano = fx(Pedalboard([HighpassFilter(90), LowShelfFilter(250, -2.0),
                           Compressor(threshold_db=-22, ratio=2.0, attack_ms=8, release_ms=150)]), st['piano'])
    melody = fx(Pedalboard([HighpassFilter(110), HighShelfFilter(6000, 1.5),
                            Compressor(threshold_db=-20, ratio=2.5, attack_ms=6, release_ms=120),
                            Delay(delay_seconds=0.45, feedback=0.22, mix=0.12)]), st['melody'])
    ep = fx(Pedalboard([HighpassFilter(160), LowpassFilter(5500),
                        Chorus(rate_hz=0.7, depth=0.22, centre_delay_ms=8, feedback=0.0, mix=0.35),
                        Compressor(threshold_db=-24, ratio=2.0, attack_ms=10, release_ms=150)]), st['ep'])
    strings = fx(Pedalboard([HighpassFilter(120), LowpassFilter(6500)]), st['strings'])
    bass = fx(Pedalboard([HighpassFilter(32), LowpassFilter(2600),
                          Compressor(threshold_db=-24, ratio=4.0, attack_ms=4, release_ms=90)]), st['bass'])
    drums = fx(Pedalboard([HighpassFilter(30), HighShelfFilter(7500, -2.5),
                           Compressor(threshold_db=-20, ratio=2.5, attack_ms=12, release_ms=120)]), st['drums'])
    n = int(2.4 * SR)
    hit = st['crash'][:, :n] * np.linspace(1, 0, n) ** 0.5
    rev = fx(Pedalboard([HighpassFilter(400), LowpassFilter(9000)]), hit[:, ::-1].copy())
    swell = place(rev * 0.35, 4.8) + place(rev, 36.0) + place(rev, 60.0)

    # loudness per stem (dBFS where it plays) before the bus
    piano, melody, ep = level(piano, -27), level(melody, -21), level(ep, -28)
    strings, bass, drums, swell = level(strings, -29), level(bass, -22), level(drums, -21), level(swell, -31)

    # breakdown (52.8-57.6 s): e-piano, strings and bass muffled, opening up through the build into 60 s
    muff = envelope([(0, 0), (52.75, 0), (52.85, 1), (57.6, 1), (59.9, 0), (NT / SR, 0)])
    lp = Pedalboard([LowpassFilter(700)])
    ep, strings, bass = (x * (1 - muff) + fx(lp, x) * muff for x in (ep, strings, bass))

    # side-chain: e-piano, strings and bass dip under each kick
    duck = np.ones(NT)
    tt = np.arange(int(0.45 * SR)) / SR
    shape = 1 - 0.35 * np.exp(-tt / 0.12)
    for k in kicks:
        i = int(k * SR)
        seg = duck[i:i + len(tt)]
        np.minimum(seg, shape[: len(seg)], out=seg)
    ep, strings, bass = ep * duck, strings * duck, bass * duck

    # one shared room: more on strings and melody, a little on drums
    send = piano * 0.25 + melody * 0.35 + ep * 0.25 + strings * 0.45 + drums * 0.08 + swell * 0.3
    wet = fx(Pedalboard([Reverb(room_size=0.78, damping=0.55, wet_level=1.0, dry_level=0.0, width=1.0),
                         HighpassFilter(250), LowpassFilter(7000)]), send)
    if stems is not None:
        stems.update(piano=piano, melody=melody, ep=ep, strings=strings, bass=bass, drums=drums, swell=swell, wet=wet * 0.6)
    mix = piano + melody + ep + strings + bass + drums + swell + wet * 0.6
    # gentle bus: the loudest peak goes 4 dB into the limiter, a light compressor glues the rest
    mix *= 10 ** ((3.0 - 20 * np.log10(np.abs(mix).max())) / 20)
    mix = fx(Pedalboard([Compressor(threshold_db=-18, ratio=1.8, attack_ms=30, release_ms=250),
                         Limiter(threshold_db=-1.0, release_ms=120)]), mix)
    mix = mix[:, :N]
    t = np.arange(N) / SR
    mix *= np.clip(t / 0.05, 0, 1) * np.clip((DUR - t) / 2.0, 0, 1)
    return mix / np.max(np.abs(mix)) * 0.89


# ---------- sound effects, placed on events from timeline.json ----------
def sfx_click():
    n = int(0.06 * SR)
    tt = np.arange(n) / SR
    s = np.sin(2 * np.pi * 2300 * tt) * np.exp(-tt / 0.006) + rng.standard_normal(n) * np.exp(-tt / 0.002) * 0.5
    s += np.sin(2 * np.pi * 900 * tt) * np.exp(-tt / 0.012) * 0.5
    return s * 0.5


def sfx_tick():
    n = int(0.03 * SR)
    tt = np.arange(n) / SR
    return (np.sin(2 * np.pi * 3200 * tt) * np.exp(-tt / 0.003) + rng.standard_normal(n) * np.exp(-tt / 0.0015) * 0.4) * 0.35


def pop(f0, f1, length, decay):
    """A soft, round 'pop': a sine that glides up from f0 to f1 within ~30 ms and dies away (no bell partials)."""
    n = int(length * SR)
    tt = np.arange(n) / SR
    ph = 2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-tt / 0.012)) / SR
    return (np.sin(ph) + 0.15 * np.sin(2 * ph)) * np.exp(-tt / decay) * np.clip(tt / 0.002, 0, 1)


def sfx_ping():
    """'A note arrived': two soft pops a fifth apart (F5, C6)."""
    a, b = pop(560, 698, 0.2, 0.05), pop(800, 1047, 0.3, 0.07)
    out = np.zeros(int(0.4 * SR))
    out[: len(a)] += a * 0.5
    i = int(0.085 * SR)
    out[i:i + len(b)] += b * 0.45
    return out


def sfx_whoosh(length=0.7):
    n = int(length * SR)
    tt = np.arange(n) / SR
    k = tt / length
    x = rng.standard_normal(n)
    lo = np.convolve(x, np.ones(25) / 25, 'same')
    e = np.sin(np.pi * k) ** 2
    return (lo * 0.8 + (x - lo) * 0.25 * e) * e * 0.35


def add(buf, t, sig, pan=0.0, gain=1.0):
    """Mix a mono signal into a stereo buffer at time t (s), equal-power pan -1..1."""
    i = int(t * SR)
    sig = sig[: max(0, buf.shape[1] - i)]
    a = (pan + 1) * np.pi / 4
    buf[0, i:i + len(sig)] += sig * np.cos(a) * gain
    buf[1, i:i + len(sig)] += sig * np.sin(a) * gain


def sfx():
    buf = np.zeros((2, NT))
    kinds = {'click': sfx_click, 'tick': sfx_tick, 'ping': sfx_ping, 'whoosh': sfx_whoosh}
    for ev in TL['sfx']:
        add(buf, ev['t'], kinds[ev['kind']](), pan=ev.get('pan', 0.0), gain=ev.get('gain', 1.0))
    room = Pedalboard([Reverb(room_size=0.35, damping=0.6, wet_level=1.0, dry_level=0.0, width=0.8)])
    buf = (buf + fx(room, buf) * 0.25)[:, :N]
    return buf / max(1e-9, np.max(np.abs(buf))) * 0.7


def wav(path, x):
    x = np.clip(x, -1, 1)
    pcm = (x.T * 32767).astype('<i2').tobytes()
    with open(path, 'wb') as f:
        f.write(b'RIFF' + (36 + len(pcm)).to_bytes(4, 'little') + b'WAVEfmt ' + (16).to_bytes(4, 'little'))
        f.write((1).to_bytes(2, 'little') + (2).to_bytes(2, 'little') + SR.to_bytes(4, 'little'))
        f.write((SR * 4).to_bytes(4, 'little') + (4).to_bytes(2, 'little') + (16).to_bytes(2, 'little'))
        f.write(b'data' + len(pcm).to_bytes(4, 'little') + pcm)


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'out')
    os.makedirs(out, exist_ok=True)
    wav(os.path.join(out, 'music.wav'), music())
    wav(os.path.join(out, 'sfx.wav'), sfx())
    print('wrote', out)
