import json
import re
import subprocess
import sys
from pathlib import Path

import imageio_ffmpeg

GAP_MS = 350


def get_audio_duration_ms(ffmpeg_exe: str, audio_path: Path) -> int:
    proc = subprocess.run(
        [ffmpeg_exe, "-i", str(audio_path)],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+)\.(\d+)", proc.stderr)
    if not m:
        raise RuntimeError(f"ไม่สามารถอ่านความยาวไฟล์เสียงได้: {audio_path}")
    h, mn, s = int(m.group(1)), int(m.group(2)), int(m.group(3))
    frac_ms = int(round(float(f"0.{m.group(4)}") * 1000))
    return ((h * 3600) + (mn * 60) + s) * 1000 + frac_ms


def main():
    if len(sys.argv) < 4:
        print("Usage: python assemble-audio-parts.py <scenes.json> <parts-dir> <output-prefix> [voice-tag]")
        sys.exit(1)

    scenes_path = Path(sys.argv[1]).resolve()
    parts_root = Path(sys.argv[2]).resolve()
    out_prefix = sys.argv[3]
    voice_tag = sys.argv[4] if len(sys.argv) >= 5 else "bella"

    out_dir = Path("video-recordings").resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    scenes = json.loads(scenes_path.read_text(encoding="utf-8"))
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()

    silence_mp3 = parts_root / "_silence.mp3"
    subprocess.run(
        [
            ffmpeg_exe,
            "-y",
            "-f",
            "lavfi",
            "-i",
            "anullsrc=r=44100:cl=mono",
            "-t",
            f"{GAP_MS / 1000:.3f}",
            "-q:a",
            "9",
            "-acodec",
            "libmp3lame",
            str(silence_mp3),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=True,
    )

    timings = []
    concat_entries = []
    current_start_ms = 0

    for idx, scene in enumerate(scenes):
        sub_dir = parts_root / f"{idx:02d}-{scene['id']}"
        mp3_files = sorted(sub_dir.glob("*.mp3"))
        if not mp3_files:
            raise FileNotFoundError(f"No .mp3 found in {sub_dir}")
        part_mp3 = mp3_files[-1]
        dur_ms = get_audio_duration_ms(ffmpeg_exe, part_mp3)

        timings.append(
            {
                **scene,
                "startMs": current_start_ms,
                "audioDurationMs": dur_ms,
                "totalDurationMs": dur_ms + GAP_MS,
            }
        )
        current_start_ms += dur_ms + GAP_MS

        concat_entries.append(f"file '{part_mp3.as_posix()}'")
        concat_entries.append(f"file '{silence_mp3.as_posix()}'")
        print(f"  ✓ [{idx+1}/{len(scenes)}] {scene['id']}: {dur_ms/1000:.2f}s ({part_mp3.name})")

    concat_list = parts_root / "concat.txt"
    concat_list.write_text("\n".join(concat_entries), encoding="utf-8")

    final_mp3 = out_dir / f"{out_prefix}-{voice_tag}-voiceover.mp3"
    subprocess.run(
        [
            ffmpeg_exe,
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(concat_list),
            "-ar",
            "44100",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "192k",
            str(final_mp3),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=True,
    )

    timings_path = out_dir / f"{out_prefix}-timings.json"
    timings_path.write_text(
        json.dumps(
            {
                "provider": "elevenlabs-mcp",
                "voice": voice_tag,
                "totalDurationMs": current_start_ms,
                "scenes": timings,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    print(f"\n✅ รวมเสียง ElevenLabs Bella เสร็จแล้ว ({current_start_ms/1000:.1f} วินาที)")
    print(f"🔊 {final_mp3}")
    print(f"⏱️ {timings_path}\n")


if __name__ == "__main__":
    main()
