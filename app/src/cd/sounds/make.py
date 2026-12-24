# Makes the sounds in this folder again: python3 make.py [another folder]. It needs numpy and ffmpeg, and gets a few recordings from the internet.
# All of them click the way the wheel of an iPod does. According to Rockbox (firmware/target/arm/ipod/piezo.c) that is about four turns of a square wave at 1 kHz,
# put on a small ceramic disc: gone in four thousandths of a second. What is bigger than a click has a body behind it: a log drum and a box drum, from the VSCO 2 Community
# Edition and the Versilian Community Sample Library, which are in the public domain (CC0). Nothing here is a recording of Apple's.
import os, subprocess, sys, tempfile, urllib.parse, urllib.request, numpy as np
SR, OUT, HERE = 48000, sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__)), tempfile.mkdtemp()
VCSL, VSCO = 'https://raw.githubusercontent.com/sgossner/VCSL/master/Idiophones/Struck Idiophones/', 'https://raw.githubusercontent.com/sgossner/VSCO-2-CE/master/VSCO 1 Percussion/'
LOG, BOX = VSCO + 'varWood/log_drum/slitdrum%s.wav', VCSL + 'Cajon/Cajon_hit2_%s.wav'
db = lambda v: 10 ** (v / 20)
ffmpeg = lambda *how, **more: subprocess.run(['ffmpeg', '-v', 'error', '-y', *how], check=True, **more)
RAW = ['-f', 'f32le', '-ar', str(SR), '-ac', '2']

def recording(url, kept={}):
    if url not in kept:
        file = f'{HERE}/{len(kept)}'; urllib.request.urlretrieve(urllib.parse.quote(url, safe=':/'), file)
        kept[url] = np.frombuffer(ffmpeg('-i', file, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-', stdout=subprocess.PIPE).stdout, np.float32).astype(float).reshape(-1, 2).T
    return kept[url]
def filt(x, lo, hi, order=2):  # as an analogue filter does it, so that nothing is heard before its stroke
    N = 2 ** int(np.ceil(np.log2(x.shape[1] + SR // 4))); f = np.fft.rfftfreq(N, 1 / SR); H = np.ones(len(f), complex)
    for c, high in ((lo, 1), (hi, 0)): s = 1j * f / c; H *= (s if high else 1) ** order / (1 + s if order == 1 else 1 + 2 ** .5 * s + s * s)
    return np.fft.irfft(np.fft.rfft(x, N, axis=1) * H, N, axis=1)[:, :x.shape[1]]
def tape(x, rate):  # below 1 it is lower and slower
    n = x.shape[1]; m = int(round(n / rate)); X = np.fft.rfft(x, axis=1); Y = np.zeros((2, m // 2 + 1), complex); k = min(X.shape[1], Y.shape[1]); Y[:, :k] = X[:, :k]
    return np.fft.irfft(Y, m, axis=1) * m / n
def hit(url, rate, lo, hi, keep):  # one stroke out of a recording, between two pitches, that dies away within `keep` seconds
    x = filt(tape(recording(url), rate), lo, hi); m = np.abs(x.mean(0)); on = np.where(m > .12 * m.max())[0][0]; pre = int(.002 * SR)
    x = x[:, max(0, on - pre):][:, :int(keep * 1.6 * SR)].copy(); t = np.arange(x.shape[1]) / SR
    x[:, :pre] *= np.linspace(0, 1, pre) ** 2; x *= np.where(t < keep * .35, 1, np.exp(-(t - keep * .35) / (keep * .22))); x[:, -200:] *= np.linspace(1, 0, 200)
    x = .4 * x + .6 * x.mean(0); return x / np.abs(x).max()
def click(f=1000, turns=4, rings=3600, hi=6500):  # `f`: how often a second the disc is pushed; `rings`: where it sounds loudest by itself, higher for something small
    t = np.arange(int(.08 * SR)) / SR; x = np.where(t < turns / f, np.sign(np.sin(2 * np.pi * f * t) + 1e-9) * (1 - .35 * t * f / turns), 0)
    N = 2 ** 14; s = 1j * np.fft.rfftfreq(N, 1 / SR) / rings; x = np.fft.irfft(np.fft.rfft(x, N) * (s / 2.2 + .35 * s * s) / (1 + s / 2.2 + s * s), N)[:len(t)]
    x = filt(np.tile(np.pad(x, (96, 0)), (2, 1)), 350, hi); return x / np.abs(x).max()
STROKE = .009  # where in a sound the first strokes fall, all of them together, so that they are one. A tick answers a hand, so there it is right at the start
def mix(d, *parts, stroke=STROKE):  # each: how loud, what, and how much after the first
    y = np.zeros((2, int(d * SR)))
    for g, x, *after in parts:
        w = int(.0015 * SR); e = np.convolve(x.mean(0) ** 2, np.ones(w) / w, 'same'); i = int((stroke + sum(after)) * SR) - np.where(e > .5 * e.max())[0][0]
        if i < 0: x, i = x[:, -i:], 0
        n = min(x.shape[1], y.shape[1] - i); y[:, i:i + n] += db(g) * x[:, :n]
    y[:, :48] *= np.linspace(0, 1, 48); return y

rng = np.random.default_rng(3)
def conv(a, b): N = 2 ** int(np.ceil(np.log2(len(a) + len(b)))); return np.fft.irfft(np.fft.rfft(a, N) * np.fft.rfft(b, N), N)[:len(a) + len(b) - 1]
def room(x, d=.075):  # the same small room around all of them
    n = int(d * 2.4 * SR); t = np.arange(n) / SR; ir = filt(rng.standard_normal((2, n)) * np.exp(-t / (d / 3)) * (1 - np.exp(-t / .005)), 180, 3200, 1); ir /= np.sqrt((ir ** 2).sum(1, keepdims=True))
    return np.pad(x, ((0, 0), (0, n - 1))) + db(-24) * np.stack([conv(x[c], ir[c]) for c in (0, 1)])
def loud(x):  # the loudest 60 ms as an ear hears it (A weighting)
    m = x.mean(0); f2 = np.fft.rfftfreq(len(m), 1 / SR) ** 2
    a = (12194 ** 2 * f2 ** 2) / ((f2 + 20.6 ** 2) * np.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2) + 1e-9) * 1.2589
    y = np.fft.irfft(np.fft.rfft(m) * a, len(m)); w = int(.06 * SR); return np.sqrt(np.convolve(y ** 2, np.ones(w) / w, 'full').max())
def at(level, x): x = room(x); return x * min(level / loud(x), .5 / np.abs(x).max())

def sounds():
    # a disc that comes to the front of the shelf: three that are nearly the same, so that a long run doesn't sound like a machine
    for k, f in enumerate((1000, 1012, 988), 1): yield f'tick{k}', at(.017, mix(.12, (0, click(f)), stroke=.003))
    # the case: both corners of its cover come loose, and shut together
    yield 'open', at(.021, mix(.45, (0, click(1150, 3, 3900)), (-3, click(900, 3, 3000, 5000), .045)))
    yield 'close', at(.027, mix(.45, (0, click(760, 3, 2600, 4200)), (0, hit(LOG % '3_p_1', 1, 110, 1800, .06))))
    # the disc, let go of and put down
    yield 'lift', at(.022, mix(.45, (0, click(1250, 3, 4200)), (-4, hit(LOG % '3_p_1', 1.6, 110, 1800, .05))))
    yield 'seat', at(.042, mix(.45, (0, click(1000, 4, 3400)), (1, hit(LOG % '3_mp_3', .9, 110, 1800, .08)), (-4, hit(BOX % 'mp_rr1', 1.25, 70, 1200, .06))))
    # the lid of the player: the biggest there is, so the lowest
    yield 'lid', at(.029, mix(.45, (0, click(840, 4, 2900, 4600)), (-2, hit(LOG % '3_p_1', .95, 110, 1800, .07))))
    yield 'shut', at(.050, mix(.45, (1, click(620, 3, 2200, 3600)), (2, hit(LOG % '1_mp_4', .92, 110, 1800, .10)), (-4, hit(BOX % 'mp_rr2', 1.05, 85, 1400, .10))))

PLAYED = .64  # what is left at the volume Seedee starts with; `level` above is what comes out then
if __name__ == '__main__':
    for name, x in sounds():
        b = np.where(np.abs(x).max(0) > np.abs(x).max() * db(-54))[0][-1] + 1; x = x[:, :b].copy(); x[:, -480:] *= np.cos(np.linspace(0, np.pi / 2, 480)) ** 2
        gain = np.abs(x).max() / .8; x /= gain
        ffmpeg(*RAW, '-i', '-', '-c:a', 'libmp3lame', '-b:a', '192k', f'{OUT}/{name}.mp3', input=x.T.astype(np.float32).tobytes())
        e = (np.frombuffer(ffmpeg('-i', f'{OUT}/{name}.mp3', *RAW, '-', stdout=subprocess.PIPE).stdout, np.float32).reshape(-1, 2).astype(float) ** 2).sum(1)  # as it comes out of the mp3
        print(f'{name:6} {b / SR:.3f} s, to be played at {gain / PLAYED:.3f}, its middle at {(e * np.arange(len(e))).sum() / e.sum() / SR:.5f}')
