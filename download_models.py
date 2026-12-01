"""Download the local text-to-speech models (Kokoro 1.0 and Supertonic 3) into ./models.

Usage:  python download_models.py            (both)
        python download_models.py kokoro     (only one)
"""
import sys

from backend import tts_service


def main() -> None:
    wanted = sys.argv[1:] or list(tts_service.ENGINES)
    for engine_id in wanted:
        engine = tts_service.ENGINES[engine_id]
        print(f"Preparing {engine.name} ...")
        engine.load()  # downloads missing files, then loads once to verify them
        engine.unload()
        print(f"  OK: {engine.name}")


if __name__ == "__main__":
    main()
