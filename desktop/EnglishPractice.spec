# PyInstaller recipe for the Windows app. Build from the project folder:
#     pyinstaller desktop/EnglishPractice.spec --noconfirm
# Output: dist/EnglishPractice/EnglishPractice.exe (a folder build: starts fast, no unpacking)
from pathlib import Path

from PyInstaller.utils.hooks import collect_all, collect_submodules

ROOT = Path(SPECPATH).parent

datas = [
    (str(ROOT / "frontend"), "frontend"),
    (str(ROOT / "backend" / "curriculum.json"), "backend"),
]
binaries = []
hiddenimports = collect_submodules("uvicorn") + collect_submodules("backend")

# Kokoro speaks through espeak-ng (a DLL plus its language data) and phonemizer;
# Supertonic and kokoro-onnx load their own files at run time.
for package in ("espeakng_loader", "phonemizer", "kokoro_onnx", "supertonic"):
    d, b, h = collect_all(package)
    datas += d
    binaries += b
    hiddenimports += h

a = Analysis(
    [str(ROOT / "desktop" / "launcher.py")],
    pathex=[str(ROOT)],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    excludes=["tkinter", "matplotlib", "PyQt5", "PyQt6", "PySide2", "PySide6", "IPython", "pytest", "ollama"],
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="EnglishPractice",
    console=False,
    upx=False,
)
coll = COLLECT(exe, a.binaries, a.datas, name="EnglishPractice", upx=False)
