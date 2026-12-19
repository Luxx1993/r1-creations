#!/usr/bin/env python3
"""Build the shipped page of diktat r1 from src/index.src.html.

- /*FONTS*/   → Manrope 300/400/700 and IBM Plex Mono 400 as base64 (src/fonts, from unisono-desktop/fonts, SIL OFL)
- /*UNISONO*/ → the provider modules and the dictation/archive/vault logic of unisono-desktop (src/unisono, commit in
               src/unisono/SOURCE), unchanged, plus a small shim for the two helpers they take from the Unisono page.
Writes index.html and index-v<APP_VERSION>.html (the install QR points to the versioned file), and the same two
files under en/ for the English version (language from the path).

  python3 tools/bundle.py                       build
  python3 tools/bundle.py --update ../unisono-desktop   copy the modules again from a Unisono checkout first
"""
import base64, pathlib, re, shutil, subprocess, sys

root = pathlib.Path(__file__).resolve().parent.parent
MODULES = [  # order as in unisono-desktop/index.html
    "apis/common.js", "apis/gladia.js", "apis/elevenlabs.js", "apis/assembly.js", "apis/mistral.js",
    "apis/dictation-engines.js", "apis/llm.js", "dictation-core.js", "archive-core.js", "key-vault-core.js"]

if len(sys.argv) > 2 and sys.argv[1] == "--update":
    src = pathlib.Path(sys.argv[2]) / "js"
    for m in MODULES:
        shutil.copy(src / m, root / "src/unisono" / pathlib.Path(m).name)
    sha = subprocess.run(["git", "-C", sys.argv[2], "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()
    (root / "src/unisono/SOURCE").write_text(sha + "\n")
    print("modules copied from", sys.argv[2], sha[:7])

page = (root / "src/index.src.html").read_text(encoding="utf-8")
fonts = [("Manrope", 300, "manrope-latin-300-normal"), ("Manrope", 400, "manrope-latin-400-normal"),
         ("Manrope", 700, "manrope-latin-700-normal"), ("IBM Plex Mono", 400, "ibm-plex-mono-latin-400-normal")]
css = "\n".join(
    f'@font-face {{ font-family: "{fam}"; font-weight: {w}; font-style: normal; font-display: swap; '
    f'src: url(data:font/woff2;base64,{base64.b64encode((root / "src/fonts" / (f + ".woff2")).read_bytes()).decode()}) format("woff2"); }}'
    for fam, w, f in fonts)

sha = (root / "src/unisono/SOURCE").read_text().strip()
shim = """window.Unisono = window.Unisono || {};
// Aus unisono-desktop/js/state.js (dort mit der Seite verbunden): Sprecher 0 → A, 25 → Z, 26 → AA.
window.Unisono.speakerLetter = function (index) { var s = '', n = index + 1; while (n > 0) { s = String.fromCharCode(65 + ((n - 1) % 26)) + s; n = Math.floor((n - 1) / 26); } return s; };
// Preise braucht nur die Modell-Auswahlliste der Unisono-Seite.
window.Unisono.prices = { chatLabel: function (p, id) { return id; } };"""
scripts = [f"<script>\n/* Unisono-Module aus Luxx1993/unisono-desktop@{sha[:7]} (unverändert, siehe src/unisono) */\n{shim}\n</script>"]
for m in MODULES:
    code = (root / "src/unisono" / pathlib.Path(m).name).read_text(encoding="utf-8")
    scripts.append(f"<script>\n/* unisono-desktop/js/{m} */\n{code}\n</script>")
out = page.replace("/*FONTS*/", css).replace("/*UNISONO*/", "\n".join(scripts))
ver = re.search(r"APP_VERSION = '([\d.]+)'", page).group(1)
# The English version is the same file under en/ (the page takes its language from the path).
(root / "en").mkdir(exist_ok=True)
for name in ("index.html", f"index-v{ver}.html", f"en/index.html", f"en/index-v{ver}.html"):
    (root / name).write_text(out, encoding="utf-8")
print(f"wrote index.html, index-v{ver}.html and the same under en/ ({len(out) // 1024} KB, Unisono {sha[:7]})")
