"""Cuts a recording at its hit, levels it and saves it for Khelo. Needs ffmpeg.

python3 tools/trim_sound.py INPUT NAME START LENGTH FADE     (win-1 starting at 0.2 s, 1.5 s long)
"""
import array
import subprocess
import sys
import tempfile
import wave

RATE = 44100
LEAD = 530
LOUDEST = 24000

source, name, start, length, fade = sys.argv[1], sys.argv[2], *map(float, sys.argv[3:6])
work = f"{tempfile.mkdtemp()}/{name}.wav"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(start), "-t", str(length + 0.2), "-i", source, "-ac", "1", "-ar", str(RATE), work], check=True)
with wave.open(work) as recording:
    samples = array.array("h", recording.readframes(recording.getnframes()))
peak = max(map(abs, samples))
hit = next(i for i, sample in enumerate(samples) if abs(sample) > peak * 0.1)
samples = samples[max(0, hit - LEAD):][:int(length * RATE)]
peak = max(map(abs, samples))
total, tail = len(samples), int(fade * RATE)
shaped = array.array("h", (int(s * LOUDEST / peak * min(1, i / 130) * min(1, (total - i) / tail)) for i, s in enumerate(samples)))
with wave.open(work, "wb") as result:
    result.setnchannels(1)
    result.setsampwidth(2)
    result.setframerate(RATE)
    result.writeframes(shaped.tobytes())
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", work, "-map_metadata", "-1", "-b:a", "96k", f"web/sounds/{name}.mp3"], check=True)
print(f"web/sounds/{name}.mp3, {total / RATE:.2f} s")
