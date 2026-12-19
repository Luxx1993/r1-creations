#!/usr/bin/env python3
"""Music bed and sound effects for the diktat r1 video, synthesised from scratch (numpy only, no samples).

    python3 music.py out/        -> out/music.wav, out/sfx.wav (44.1 kHz stereo, 66 s)

100 BPM, one bar = 2.4 s. The video's scene cuts sit on this grid (timeline.json), so section changes in the
music land on cuts. Key F major: Fmaj7 - Am7 - Dm9 - Bbmaj7, a lift from 36 s (phone and web), a breakdown and
build over the keys and theme scenes, and a final Fadd9 on the end card at 60 s.
"""
import json, os, sys
import numpy as np

SR = 44100
BAR, BEAT, SIX = 2.4, 0.6, 0.15
HERE = os.path.dirname(os.path.abspath(__file__))
TL = json.load(open(os.path.join(HERE, 'timeline.json')))
DUR = TL['duration']
N = int(DUR * SR)
rng = np.random.default_rng(7)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def track():
    return np.zeros((2, N + SR * 4))


def add(buf, t, sig, pan=0.0, gain=1.0):
    """Mix a mono signal into a stereo buffer at time t (s), equal-power pan -1..1."""
    i = int(t * SR)
    if i >= buf.shape[1]:
        return
    sig = sig[: buf.shape[1] - i]
    a = (pan + 1) * np.pi / 4
    buf[0, i:i + len(sig)] += sig * np.cos(a) * gain
    buf[1, i:i + len(sig)] += sig * np.sin(a) * gain


def env_adsr(n, a, r, sustain_len):
    """Attack a, hold to sustain_len, release r (seconds)."""
    t = np.arange(n) / SR
    e = np.clip(t / max(a, 1e-4), 0, 1)
    e *= np.where(t > sustain_len, np.exp(-(t - sustain_len) / max(r, 1e-4)), 1.0)
    return e


def saw(f, n, cutoff, detune=0.0, phase=None):
    """Band-limited saw by additive synthesis, with a soft 2-pole low-pass at `cutoff` (Hz, scalar or per-sample)."""
    t = np.arange(n) / SR
    f = f * 2 ** (detune / 1200)
    ph = rng.uniform(0, 2 * np.pi) if phase is None else phase
    out = np.zeros(n)
    k = 1
    while k * f < min(9000, SR / 2 - 1000):
        lp = 1 / np.sqrt(1 + (k * f / cutoff) ** 4)
        if np.max(lp) < 0.01:
            break
        out += np.sin(2 * np.pi * k * f * t + ph * k) * lp / k
        k += 1
    return out


# ---------- chords ----------
CH = {
    'F': [53, 57, 60, 64], 'Am': [57, 60, 64, 67], 'Dm': [50, 53, 57, 60, 64], 'Bb': [53, 57, 58, 62],
    'C': [55, 60, 62, 64], 'Csus': [55, 60, 65, 67], 'Fadd9': [53, 57, 60, 67, 72],
}
BASS = {'F': 41, 'Am': 45, 'Dm': 38, 'Bb': 34, 'C': 36, 'Csus': 36, 'Fadd9': 29}
PROG = ['F', 'Am', 'Dm', 'Bb'] * 3 + ['F', 'Am', 'Dm'] + ['Bb', 'C', 'Am', 'Dm', 'Bb', 'C', 'F'] + ['Dm', 'Bb', 'Csus']
# bars 0..24, bar 25 (60 s) = final Fadd9
FINAL_BAR = 25
assert len(PROG) == FINAL_BAR


def bar_t(b):
    return b * BAR


# ---------- instruments ----------
def pad(buf, t, chord, length, cutoff, gain=0.11):
    n = int((length + 1.6) * SR)
    e = env_adsr(n, 0.5, 0.9, length)
    for m in chord:
        for d, pan in ((-7, -0.6), (0, 0), (7, 0.6)):
            add(buf, t, saw(hz(m), n, cutoff, d) * e, pan, gain / len(chord))


def pluck(f, length=0.5, bright=2600.0, decay=0.22):
    n = int(length * SR)
    tt = np.arange(n) / SR
    out = np.zeros(n)
    k = 1
    while k * f < 8000:
        amp = (1 / k) * (1 / np.sqrt(1 + (k * f / bright) ** 4)) * (1.0 if k % 2 else 0.45)
        out += np.sin(2 * np.pi * k * f * tt) * amp * np.exp(-tt / (decay / (1 + 0.35 * (k - 1))))
        k += 1
    return out * np.clip(tt / 0.003, 0, 1)


def bell(f, length=2.6):
    n = int(length * SR)
    tt = np.arange(n) / SR
    idx = 2.2 * np.exp(-tt / 0.35)
    s = np.sin(2 * np.pi * f * tt + idx * np.sin(2 * np.pi * f * 3.5 * tt))
    s += 0.3 * np.sin(2 * np.pi * f * 2 * tt) * np.exp(-tt / 0.4)
    return s * np.exp(-tt / 0.9) * np.clip(tt / 0.002, 0, 1)


def kick(level=1.0):
    n = int(0.45 * SR)
    tt = np.arange(n) / SR
    f = 46 + 90 * np.exp(-tt / 0.035)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-tt / 0.16)
    s += rng.standard_normal(n) * np.exp(-tt / 0.003) * 0.15
    return np.tanh(s * 1.4) * level


def hat(length=0.06, level=1.0):
    n = int(0.12 * SR)
    tt = np.arange(n) / SR
    x = rng.standard_normal(n)
    x = np.diff(np.diff(x, prepend=0), prepend=0)  # crude high-pass
    return x * np.exp(-tt / length) * 0.12 * level


def clap(level=1.0):
    n = int(0.4 * SR)
    tt = np.arange(n) / SR
    x = rng.standard_normal(n)
    x = x - np.convolve(x, np.ones(12) / 12, 'same')  # remove lows
    x = np.convolve(x, np.ones(3) / 3, 'same')        # remove the harshest highs
    e = np.exp(-tt / 0.09) + 0.5 * (np.exp(-np.abs(tt - 0.012) / 0.004) + np.exp(-np.abs(tt - 0.024) / 0.004))
    body = np.sin(2 * np.pi * 190 * tt) * np.exp(-tt / 0.05) * 0.4
    return (x * 0.35 + body) * e * level


def bass_note(m, length):
    n = int((length + 0.15) * SR)
    tt = np.arange(n) / SR
    f = hz(m)
    s = np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(4 * np.pi * f * tt) + 0.12 * np.sin(6 * np.pi * f * tt)
    e = np.clip(tt / 0.01, 0, 1) * np.where(tt > length, np.exp(-(tt - length) / 0.05), 1.0)
    return np.tanh(1.3 * s) * e


def noise_swell(length, peak_at_end=True):
    """Rising filtered noise (riser): gets louder and brighter towards the end."""
    n = int(length * SR)
    tt = np.arange(n) / SR
    k = tt / length
    x = rng.standard_normal(n)
    lo = np.convolve(x, np.ones(40) / 40, 'same')
    y = lo * (1 - k) + (x - lo) * k  # dark -> bright
    return y * (k ** 2.2 if peak_at_end else (1 - k) ** 2) * 0.5


def reverb(x, seconds=2.8, seed=3):
    """Stereo convolution reverb with an exponentially decaying noise tail (FFT)."""
    r = np.random.default_rng(seed)
    n = int(seconds * SR)
    tt = np.arange(n) / SR
    out = np.zeros_like(x)
    L = x.shape[1] + n
    nfft = 1 << (L - 1).bit_length()
    for c in range(2):
        ir = r.standard_normal(n) * np.exp(-tt / (seconds / 6.9))
        ir = np.convolve(ir, np.ones(6) / 6, 'same')  # darker tail
        ir[: int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR))
        y = np.fft.irfft(np.fft.rfft(x[c], nfft) * np.fft.rfft(ir, nfft), nfft)[: x.shape[1]]
        out[c] = y / np.sqrt(np.sum(ir ** 2)) * 0.08
    return out


def pingpong(x, d=0.45, fb=0.42, taps=5):
    """Dotted-8th echo that alternates left and right."""
    out = x.copy()
    mono = x.mean(0)
    s = int(d * SR)
    for i in range(1, taps + 1):
        out[(i + 1) % 2, s * i:] += mono[: -s * i] * fb ** i * 0.7
    return out


def music():
    pads, arps, bass, drums, bells, fx = (track() for _ in range(6))
    kicks = []
    for b, name in enumerate(PROG):
        t = bar_t(b)
        ch = CH[name]
        # pad: filter opens during the intro, darker in the breakdown
        cut = 700 + 900 * min(1, b / 2) if b < 2 else (1700 if b < 15 else 2100)
        if b == 22:
            cut = 1100
        pad(pads, t, ch, BAR, cut)
        # arp: 16ths over the chord an octave up, from bar 0 (dark) onwards
        tones = sorted(m + 12 for m in ch)[:4]
        tones = tones + [tones[0] + 12]
        pat = [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 1, 3, 2, 4, 3, 1]
        for i, p in enumerate(pat):
            tt = t + i * SIX
            bright = 900 + 900 * (tt / 4.8) if b < 2 else (2600 if b < 15 else 3300)
            if b == 22:
                bright = 1300
            acc = 1.0 if i % 4 == 0 else 0.7
            fade = min(1, tt / 3.0) if b < 2 else 1
            if b == 24 and i >= 12:
                continue  # little gap before the final hit
            add(arps, tt, pluck(hz(tones[p]), 0.6, bright), pan=0.35 * np.sin(i * 1.3), gain=0.1 * acc * fade)
        # bass from bar 2: 8ths on the root, rest before the downbeat of the next bar
        if 2 <= b <= 24 and b != 22:
            for i in range(8):
                if b == 24 and i >= 6:
                    break
                m = BASS[name] + (12 if i in (3, 6) else 0)
                add(bass, t + i * 0.3, bass_note(m, 0.24), gain=0.16)
        # drums
        if 2 <= b <= 21 or b in (23, 24):
            beats = [0, 2] if b < 10 else [0, 1, 2, 3]
            if b == 24:
                beats = [0, 1, 2]
            for q in beats:
                kicks.append(t + q * BEAT)
                add(drums, t + q * BEAT, kick(), gain=0.38)
        if 10 <= b <= 21:
            for q in (1, 3):
                add(drums, t + q * BEAT, clap(), pan=0.05, gain=0.32)
            for q in range(4):  # off-beat 8ths
                add(drums, t + q * BEAT + 0.3, hat(0.035), pan=0.3, gain=0.6 if b < 15 else 0.75)
            if b >= 15:
                for s16 in range(16):
                    if s16 % 2:
                        add(drums, t + s16 * SIX, hat(0.02, 0.5), pan=-0.3, gain=0.4)
        if b == 24:  # snare roll into the end card
            for k in range(16):
                tt = t + k * SIX / 1.0 if k < 8 else t + 8 * SIX + (k - 8) * SIX / 2
                if tt < t + BAR - 0.15:
                    add(drums, tt, clap(0.35 + 0.65 * k / 15), gain=0.22)
    # bell melody in the lift (bars 15-21) and the final note
    mel = [  # (bar, beat, midi)
        (15, 0, 81), (15, 1.5, 84), (15, 3, 79), (16, 0, 79), (16, 1.5, 76), (16, 2.5, 77),
        (17, 0, 76), (17, 1.5, 79), (17, 3, 72), (18, 0, 74), (18, 2, 77), (18, 3, 76),
        (19, 0, 81), (19, 1.5, 84), (19, 3, 86), (20, 0, 84), (20, 1.5, 79), (20, 2.5, 81), (21, 0, 77), (21, 2, 72),
    ]
    for b, q, m in mel:
        add(bells, bar_t(b) + q * BEAT, bell(hz(m)), pan=0.2, gain=0.07)
    # hook: a soft bell on the button press in the intro clip (2.6 s)
    add(bells, 2.55, bell(hz(77)), pan=0.15, gain=0.05)
    # risers into 4.8 (first beat), 36.0 (lift) and 60.0 (end card)
    for end, ln, g in ((4.8, 2.4, 0.11), (36.0, 2.4, 0.1), (60.0, 4.8, 0.18)):
        add(fx, end - ln, noise_swell(ln), gain=g)
    # final: Fadd9 pad, low bass, bell, kick and a soft noise wash
    tf = bar_t(FINAL_BAR)
    pad(pads, tf, CH['Fadd9'], 3.2, 1900, gain=0.14)
    add(bass, tf, bass_note(41, 2.6) * np.exp(-np.arange(int(2.75 * SR)) / SR / 1.6), gain=0.18)
    add(bass, tf, bass_note(29, 2.6) * np.exp(-np.arange(int(2.75 * SR)) / SR / 1.6), gain=0.12)
    for m, dt in ((84, 0), (89, 0.3), (91, 0.6)):
        add(bells, tf + dt, bell(hz(m), 3.5), pan=0.2 - 0.2 * dt, gain=0.06)
    add(drums, tf, kick(), gain=0.45)
    kicks.append(tf)
    add(fx, tf, noise_swell(2.4, peak_at_end=False), gain=0.16)

    # sidechain: pads and bass duck under each kick
    duck = np.ones(pads.shape[1])
    tt = np.arange(int(0.5 * SR)) / SR
    shape = 1 - 0.45 * np.exp(-tt / 0.13)
    for k in kicks:
        i = int(k * SR)
        seg = duck[i:i + len(shape)]
        np.minimum(seg, shape[: len(seg)], out=seg)
    pads *= duck
    bass *= duck

    arps = pingpong(arps)
    wet = reverb(pads * 0.6 + arps * 0.8 + bells * 1.4 + drums * 0.15 + fx * 0.5)
    mix = pads + arps + bass + drums + bells + fx + wet * 1.2
    mix = mix[:, :N]
    # fade in/out
    t = np.arange(N) / SR
    mix *= np.clip(t / 0.3, 0, 1) * np.clip((DUR - t) / 2.0, 0, 1)
    mix = np.tanh(mix * 1.6) / 1.6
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


def sfx_ping():
    return bell(hz(88), 1.6) * 0.4 + np.pad(bell(hz(93), 1.6), (int(0.09 * SR), 0))[: int(1.6 * SR)] * 0.3


def sfx_whoosh(length=0.7):
    n = int(length * SR)
    tt = np.arange(n) / SR
    k = tt / length
    x = rng.standard_normal(n)
    lo = np.convolve(x, np.ones(25) / 25, 'same')
    e = np.sin(np.pi * k) ** 2
    return (lo * 0.8 + (x - lo) * 0.25 * e) * e * 0.35


def sfx():
    buf = track()
    kinds = {'click': sfx_click, 'tick': sfx_tick, 'ping': sfx_ping, 'whoosh': sfx_whoosh}
    for ev in TL['sfx']:
        add(buf, ev['t'], kinds[ev['kind']](), pan=ev.get('pan', 0.0), gain=ev.get('gain', 1.0))
    buf = buf[:, :N] + reverb(buf[:, :N], 1.2, 9) * 0.8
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
