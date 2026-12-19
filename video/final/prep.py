#!/usr/bin/env python3
"""Prepares the inputs of compose.html: every clip as 30 fps JPG frames in out/clips/<name>/, plus the settings
close-up with a transparent background (out/settings-key.png) for the provider marquee behind the R1.

    python3 prep.py --web ../web/out --android ../android/out

Inputs: ../3d/out (r1-intro-clean.mp4, r1-theme-clean.mp4, r1-end.mp4, stills/03-settings.png),
the Unisono Web captures (web-history.mp4 + web-note-open.png, web-archive.mp4 + web-transcript.png) and the
Android clip (android-note.mp4). The web clips get their still appended with a short cross-fade.
"""
import argparse, os, shutil, subprocess
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
D3 = os.path.join(HERE, '..', '3d', 'out')
OUT = os.path.join(HERE, 'out')


def ff(*args):
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *args], check=True)


def frames(src, name):
    d = os.path.join(OUT, 'clips', name)
    shutil.rmtree(d, ignore_errors=True)
    os.makedirs(d)
    ff('-i', src, '-vf', 'fps=30', '-q:v', '2', os.path.join(d, '%04d.jpg'))
    print(name, len(os.listdir(d)), 'frames')


def with_still(clip, still, offset, still_len, dst):
    """Clip, then a cross-fade (0.4 s at `offset`) to a still that stays for `still_len` seconds."""
    ff('-i', clip, '-loop', '1', '-t', str(still_len), '-framerate', '25', '-i', still, '-filter_complex',
       f'[0:v]fps=25,format=yuv420p[a];[1:v]scale=1920:1080,fps=25,format=yuv420p[b];'
       f'[a][b]xfade=transition=fade:duration=0.4:offset={offset}', '-c:v', 'libx264', '-crf', '14', dst)


def key_settings():
    """Make the background around the R1 transparent: flood fill from the edges, so dark screen pixels stay."""
    im = Image.open(os.path.join(D3, 'stills', '03-settings.png')).convert('RGB')
    m = im.copy()
    w, h = m.size
    for xy in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (w // 2, h - 1)]:
        ImageDraw.floodfill(m, xy, (255, 0, 255), thresh=10)
    a = np.asarray(m).astype(int)
    bg = (a[..., 0] == 255) & (a[..., 1] == 0) & (a[..., 2] == 255)
    im.putalpha(Image.fromarray(((~bg) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)))
    im.save(os.path.join(OUT, 'settings-key.png'))


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--web', required=True, help='folder with the capture.mjs output')
    ap.add_argument('--android', required=True, help='folder with android-note.mp4')
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    tmp = os.path.join(OUT, 'tmp')
    os.makedirs(tmp, exist_ok=True)
    with_still(os.path.join(a.web, 'web-history.mp4'), os.path.join(a.web, 'web-note-open.png'), 6.1, 2.62, os.path.join(tmp, 'web-note.mp4'))
    with_still(os.path.join(a.web, 'web-archive.mp4'), os.path.join(a.web, 'web-transcript.png'), 5.0, 2.6, os.path.join(tmp, 'web-convo.mp4'))
    for name, src in [('r1-intro-clean', os.path.join(D3, 'r1-intro-clean.mp4')), ('r1-theme-clean', os.path.join(D3, 'r1-theme-clean.mp4')),
                      ('r1-end', os.path.join(D3, 'r1-end.mp4')), ('android-note', os.path.join(a.android, 'android-note.mp4')),
                      ('web-note', os.path.join(tmp, 'web-note.mp4')), ('web-convo', os.path.join(tmp, 'web-convo.mp4'))]:
        frames(src, name)
    key_settings()
    shutil.rmtree(tmp)
    print('ready: node render.mjs')
