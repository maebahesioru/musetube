#!/usr/bin/env python3
"""MuseTube client-side transcription + upload.

Standing design (2026-12-27): transcription runs on the UPLOADER's
machine, never on the server. This tool transcribes a video locally
with faster-whisper (if installed), then uploads the video together
with the generated WebVTT subtitle via the REST API.

Best-effort: if ffmpeg / faster-whisper is missing or transcription
fails or finds no speech, the video is uploaded WITHOUT a subtitle
and the upload still succeeds. Publication is never blocked.

Usage:
  MUSETUBE_TOKEN=<token> python3 transcribe_and_upload.py \
      --file video.mp4 --title "タイトル" [--description "..."] \
      [--base-url https://musetube.hikamers.app] [--model small] \
      [--no-transcribe]

Requires: ffmpeg (audio extraction) and faster-whisper (only for the
transcription step). Upload itself uses only the standard library.
Prints one JSON line: {"ok": true, "video_id": N, "subtitle": bool}
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile
import urllib.request
import uuid

UA = "MuseTubeClient/1.0 (client-transcribe)"


def fmt(t: float) -> str:
    h = int(t // 3600)
    m = int((t % 3600) // 60)
    s = t % 60
    return f"{h:02d}:{m:02d}:{s:06.3f}"


def transcribe(video: str, model_name: str) -> str | None:
    """Return a WebVTT string, or None when transcription is not
    possible / finds no speech (caller proceeds without subtitle)."""
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print("faster-whisper not installed; skipping transcription", file=sys.stderr)
        return None
    with tempfile.TemporaryDirectory() as td:
        wav = os.path.join(td, "audio.wav")
        r = subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", video, "-vn", "-ac", "1", "-ar", "16000", wav],
            capture_output=True)
        if r.returncode != 0 or not os.path.exists(wav):
            print("audio extraction failed; skipping transcription", file=sys.stderr)
            return None
        model = WhisperModel(model_name, device="cpu", compute_type="int8")
        # First pass with VAD; one retry without VAD when no speech found.
        for vad in (True, False):
            segments, _ = model.transcribe(wav, language="ja", vad_filter=vad)
            cues = [(s.start, s.end, (s.text or "").strip()) for s in segments]
            cues = [c for c in cues if c[2]]
            if cues:
                lines = ["WEBVTT", ""]
                for i, (start, end, text) in enumerate(cues, 1):
                    lines += [str(i), f"{fmt(start)} --> {fmt(max(end, start + 0.5))}", text, ""]
                return "\n".join(lines)
        print("no speech detected; uploading without subtitle", file=sys.stderr)
        return None


def upload(base_url: str, token: str, video: str, title: str,
           description: str, vtt: str | None, subtitle_file: str | None = None) -> dict:
    boundary = f"----musetube-{uuid.uuid4().hex}"
    parts: list[bytes] = []

    def field(name: str, value: str) -> None:
        parts.append(f"--{boundary}\r\nContent-Disposition: form-data; "
                     f"name=\"{name}\"\r\n\r\n{value}\r\n".encode())

    def filefield(name: str, filename: str, data: bytes, ctype: str) -> None:
        parts.append(f"--{boundary}\r\nContent-Disposition: form-data; "
                     f"name=\"{name}\"; filename=\"{filename}\"\r\n"
                     f"Content-Type: {ctype}\r\n\r\n".encode())
        parts.append(data + b"\r\n")

    with open(video, "rb") as f:
        filefield("file", os.path.basename(video), f.read(), "video/mp4")
    field("title", title)
    if description:
        field("description", description)
    if subtitle_file:
        with open(subtitle_file, "rb") as f:
            filefield("subtitle", os.path.basename(subtitle_file), f.read(),
                      "application/octet-stream")
    elif vtt:
        filefield("subtitle", "subtitle.vtt", vtt.encode(), "text/vtt")
    parts.append(f"--{boundary}--\r\n".encode())
    body = b"".join(parts)
    req = urllib.request.Request(
        f"{base_url.rstrip('/')}/api/ai/videos", data=body, method="POST",
        headers={"Authorization": f"Bearer {token}", "User-Agent": UA,
                 "Content-Type": f"multipart/form-data; boundary={boundary}"})
    with urllib.request.urlopen(req, timeout=1800) as resp:
        return json.loads(resp.read().decode())


def attach(base_url: str, token: str, video_id: int, subtitle_file: str) -> dict:
    """Attach an existing subtitle file (.srt/.vtt/.txt) to an
    already-uploaded video via POST /api/ai/videos/{id}/subtitle."""
    boundary = f"----musetube-{uuid.uuid4().hex}"
    with open(subtitle_file, "rb") as f:
        data = f.read()
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"subtitle\"; "
            f"filename=\"{os.path.basename(subtitle_file)}\"\r\n"
            "Content-Type: application/octet-stream\r\n\r\n").encode() \
        + data + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(
        f"{base_url.rstrip('/')}/api/ai/videos/{video_id}/subtitle", data=body,
        method="POST",
        headers={"Authorization": f"Bearer {token}", "User-Agent": UA,
                 "Content-Type": f"multipart/form-data; boundary={boundary}"})
    with urllib.request.urlopen(req, timeout=300) as resp:
        return json.loads(resp.read().decode())


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--file")
    ap.add_argument("--title")
    ap.add_argument("--description", default="")
    ap.add_argument("--base-url", default="https://musetube.hikamers.app")
    ap.add_argument("--token", default=os.environ.get("MUSETUBE_TOKEN", ""))
    ap.add_argument("--model", default=os.environ.get("MUSETUBE_WHISPER_MODEL", "small"))
    ap.add_argument("--no-transcribe", action="store_true",
                    help="skip local transcription and upload without a subtitle")
    ap.add_argument("--subtitle-file",
                    help="attach this existing subtitle file (.srt/.vtt/.txt) "
                         "instead of transcribing")
    ap.add_argument("--attach-to", type=int, metavar="VIDEO_ID",
                    help="only attach --subtitle-file to an existing video "
                         "(no video upload; --file/--title not needed)")
    args = ap.parse_args()
    if not args.token:
        print(json.dumps({"ok": False, "error": "token required (--token or MUSETUBE_TOKEN)"}))
        sys.exit(2)
    if args.attach_to:
        if not args.subtitle_file:
            print(json.dumps({"ok": False, "error": "--attach-to requires --subtitle-file"}))
            sys.exit(2)
        result = attach(args.base_url, args.token, args.attach_to, args.subtitle_file)
        video = result.get("video") or {}
        print(json.dumps({"ok": True, "video_id": video.get("id"),
                          "hasSubtitles": video.get("hasSubtitles"),
                          "subtitleState": video.get("subtitleState")},
                         ensure_ascii=False))
        return
    if not args.file or not args.title:
        print(json.dumps({"ok": False, "error": "--file and --title are required for upload"}))
        sys.exit(2)
    vtt = None
    if not args.no_transcribe and not args.subtitle_file:
        try:
            vtt = transcribe(args.file, args.model)
        except Exception as e:  # best-effort: never block the upload
            print(f"transcription failed ({e}); uploading without subtitle", file=sys.stderr)
            vtt = None
    result = upload(args.base_url, args.token, args.file, args.title,
                    args.description, vtt, args.subtitle_file)
    video = result.get("video") or {}
    print(json.dumps({"ok": True, "video_id": video.get("id"),
                      "subtitle": bool(vtt) or bool(args.subtitle_file),
                      "hasSubtitles": video.get("hasSubtitles")},
                     ensure_ascii=False))


if __name__ == "__main__":
    main()
