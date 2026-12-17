import argparse
import asyncio
import json
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
VOCAB_JSON = ROOT / "src" / "data" / "vocab.json"
LISTENING_JSON = ROOT / "src" / "data" / "listening.json"
VOCAB_AUDIO_DIR = ROOT / "public" / "audio" / "vocab"
LISTENING_AUDIO_DIR = ROOT / "public" / "audio" / "listening"

US_VOICE = "en-US-JennyNeural"
GB_VOICE = "en-GB-SoniaNeural"
MIN_BYTES = 1001
MAX_RETRIES = 3


async def synthesize_clip(
    sem: asyncio.Semaphore, text: str, voice: str, dest: Path, force: bool = False
) -> None:
    if not force and dest.exists() and dest.stat().st_size >= MIN_BYTES:
        return

    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = dest.with_suffix(".mp3.tmp")

    async with sem:
        last_err = None
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                communicate = edge_tts.Communicate(text=text, voice=voice)
                await communicate.save(str(tmp_path))
                if tmp_path.exists() and tmp_path.stat().st_size >= MIN_BYTES:
                    tmp_path.replace(dest)
                    return
                raise RuntimeError(f"Generated file too small for {dest.name}")
            except Exception as exc:
                last_err = exc
                if tmp_path.exists():
                    tmp_path.unlink(missing_ok=True)
                if attempt < MAX_RETRIES:
                    await asyncio.sleep(1.0 * attempt)
        raise RuntimeError(f"Failed to generate {dest}: {last_err}")


async def main(force: bool = False) -> None:
    vocab_items = json.loads(VOCAB_JSON.read_text(encoding="utf-8"))
    listening_items = json.loads(LISTENING_JSON.read_text(encoding="utf-8"))

    tasks_spec = []
    for item in vocab_items:
        vid = item["id"]
        tasks_spec.append((item["word"], US_VOICE, VOCAB_AUDIO_DIR / f"{vid}-word.mp3"))
        tasks_spec.append((item["example"], US_VOICE, VOCAB_AUDIO_DIR / f"{vid}-example.mp3"))

    for item in listening_items:
        lid = item["id"]
        tasks_spec.append((item["transcript"], US_VOICE, LISTENING_AUDIO_DIR / f"{lid}-us.mp3"))
        tasks_spec.append((item["transcript"], GB_VOICE, LISTENING_AUDIO_DIR / f"{lid}-gb.mp3"))

    sem = asyncio.Semaphore(4)
    await asyncio.gather(
        *(synthesize_clip(sem, text, voice, dest, force=force) for text, voice, dest in tasks_spec)
    )

    missing_or_small = [str(dest) for _, _, dest in tasks_spec if not dest.exists() or dest.stat().st_size < MIN_BYTES]
    if missing_or_small:
        raise RuntimeError(f"Missing or undersized audio files: {missing_or_small}")

    total_bytes = sum(dest.stat().st_size for _, _, dest in tasks_spec)
    print(f"Generated/verified {len(tasks_spec)} MP3 files. Total size: {total_bytes / 1024:.1f} KB ({total_bytes / (1024 * 1024):.2f} MB)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate TOEIC 350 MP3 audio clips.")
    parser.add_argument("--force", action="store_true", help="Regenerate existing MP3 files.")
    args = parser.parse_args()
    asyncio.run(main(force=args.force))
