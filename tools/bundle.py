#!/usr/bin/env python3
"""Build the shipped page of diktat r1 test from src/index.src.html.

Embeds the Unisono fonts (src/fonts, from unisono-desktop/fonts, SIL OFL) as base64 and writes
index.html plus the versioned copy index-v<APP_VERSION>.html that the install QR points to.
  python3 tools/bundle.py
"""
import base64, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
src = (root / "src/index.src.html").read_text(encoding="utf-8")
fonts = [("Manrope", 300, "manrope-latin-300-normal"), ("Manrope", 400, "manrope-latin-400-normal"),
         ("Manrope", 700, "manrope-latin-700-normal"), ("IBM Plex Mono", 400, "ibm-plex-mono-latin-400-normal")]
css = "\n".join(
    f'@font-face {{ font-family: "{fam}"; font-weight: {w}; font-style: normal; font-display: swap; '
    f'src: url(data:font/woff2;base64,{base64.b64encode((root / "src/fonts" / (f + ".woff2")).read_bytes()).decode()}) format("woff2"); }}'
    for fam, w, f in fonts)
out = src.replace("/*FONTS*/", css)
ver = re.search(r"APP_VERSION = '([\d.]+)'", src).group(1)
for name in ("index.html", f"index-v{ver}.html"):
    (root / name).write_text(out, encoding="utf-8")
print(f"wrote index.html and index-v{ver}.html ({len(out) // 1024} KB)")
