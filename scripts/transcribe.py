#!/usr/bin/env python3
"""Auto-transcription for MuseTube (faster-whisper, fully local).

Usage: transcribe.py <audio.wav> <out.vtt>
Prints one JSON line: {"status": "ok", "cues": N} / {"status": "empty", "cues": 0}
Model via env MUSETUBE_WHISPER_MODEL (default "small"), Japanese language.
"""
import json
import os
import sys


def fmt(t: float) -> str:
    h = int(t // 3600)
    m = int((t % 3600) // 60)
    s = t % 60
    return f"{h:02d}:{m:02d}:{s:06.3f}"


def main() -> None:
    audio, out_vtt = sys.argv[1], sys.argv[2]
    from faster_whisper import WhisperModel

    model_name = os.environ.get("MUSETUBE_WHISPER_MODEL", "small")
    # Thin server CPU: cap ctranslate2 threads (queue work is also niced).
    try:
        cpu_threads = max(1, int(os.environ.get("MUSETUBE_WHISPER_THREADS", "2")))
    except ValueError:
        cpu_threads = 2
    model = WhisperModel(model_name, device="cpu", compute_type="int8",
                         cpu_threads=cpu_threads, num_workers=1)
    # VAD mode via env: "on" (default) filters non-speech; "off" retries
    # without filtering (rescues quiet/buried speech the VAD dropped);
    # "sensitive" keeps filtering but with a shorter silence tolerance.
    vad_mode = os.environ.get("MUSETUBE_WHISPER_VAD", "on").lower()
    if vad_mode == "off":
        segments, _info = model.transcribe(audio, language="ja", vad_filter=False)
    elif vad_mode == "sensitive":
        segments, _info = model.transcribe(
            audio, language="ja", vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 300, "speech_pad_ms": 400})
    else:
        segments, _info = model.transcribe(audio, language="ja", vad_filter=True)
    cues = []
    for seg in segments:
        text = (seg.text or "").strip()
        if text:
            cues.append((seg.start, seg.end, text))
    if not cues:
        print(json.dumps({"status": "empty", "cues": 0}))
        return
    with open(out_vtt, "w", encoding="utf-8") as f:
        f.write("WEBVTT\n\n")
        for i, (start, end, text) in enumerate(cues, 1):
            f.write(f"{i}\n{fmt(start)} --> {fmt(max(end, start + 0.5))}\n{text}\n\n")
    print(json.dumps({"status": "ok", "cues": len(cues)}))


if __name__ == "__main__":
    main()
