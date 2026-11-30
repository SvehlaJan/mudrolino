"""Core helpers for automated batch audio splitting, mastering, QA, and HTML review."""

from dataclasses import dataclass
import html
import json
import math
import os
import re
import shutil
import subprocess

from audio_split_core import SESSION_PROFILE, silences_to_segments

AUDIO_EXTENSIONS = {
    ".aac",
    ".aiff",
    ".caf",
    ".flac",
    ".m4a",
    ".mp3",
    ".ogg",
    ".opus",
    ".wav",
    ".webm",
}

DEFAULT_NOISE_DB = -32
DEFAULT_SILENCE_DUR = 0.6
DEFAULT_TARGET_LUFS = -16.0
MIN_CLEAN_CLIP_SEC = 0.18
MIN_CLIP_BYTES = 1500

NOISE_GRID = (-32, -35, -29, -38, -26, -41, -24)
UP_DUR_GRID = (0.60, 0.70, 0.80, 0.95, 1.10, 0.50, 0.45, 0.40, 0.35)
DOWN_DUR_GRID = (0.60, 0.50, 0.45, 0.40, 0.35, 0.70, 0.80, 0.95, 1.10)

CATEGORY_MAX_DURATION_SEC = {
    "letters": 2.2,
    "syllables": 2.2,
    "numbers": 2.2,
    "words": 3.0,
    "praise": 3.0,
    "phrases": 4.5,
}


@dataclass(frozen=True)
class InboxMatchResult:
    matched: dict[str, str]
    conflicts: dict[str, list[str]]
    unmatched: list[str]
    missing_sessions: list[str]


@dataclass(frozen=True)
class SplitAttempt:
    segments: list[tuple[float, float]]
    noise: str
    silence_dur: float
    matched: bool
    attempts_tried: int
    has_short_segment: bool = False


def _find_binary(name: str, env_var: str) -> str | None:
    override = os.environ.get(env_var)
    if override:
        resolved = shutil.which(override) if not os.path.sep in override else (override if os.path.isfile(override) and os.access(override, os.X_OK) else None)
        return resolved
    found = shutil.which(name)
    if found:
        return found
    for prefix in ("/opt/homebrew/bin", "/usr/local/bin"):
        candidate = os.path.join(prefix, name)
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate
    return None


def resolve_ffmpeg_tools() -> tuple[str, str]:
    """Resolves portable ffmpeg/ffprobe binaries across macOS Homebrew and Linux."""
    ffmpeg_bin = _find_binary("ffmpeg", "FFMPEG_BIN")
    ffprobe_bin = _find_binary("ffprobe", "FFPROBE_BIN")
    if not ffmpeg_bin or not ffprobe_bin:
        raise RuntimeError(
            "Both 'ffmpeg' and 'ffprobe' are required.\n"
            "  macOS:         brew install ffmpeg\n"
            "  Debian/Ubuntu: sudo apt install ffmpeg"
        )
    return ffmpeg_bin, ffprobe_bin


def normalize_stem(file_path: str) -> str:
    stem, _ext = os.path.splitext(os.path.basename(file_path))
    return re.sub(r"[\s_]+", "-", stem.strip().lower())


def match_inbox_files(inbox_files: list[str], session_names: list[str]) -> InboxMatchResult:
    """Matches inbox audio files cleanly against known session names without ambiguity."""
    ordered_sessions = sorted(session_names, key=lambda name: (-len(name), name))
    hits: dict[str, list[str]] = {}
    unmatched: list[str] = []

    for path in sorted(inbox_files):
        base = os.path.basename(path)
        if base.startswith("."):
            continue
        _stem, ext = os.path.splitext(base)
        if ext.lower() not in AUDIO_EXTENSIONS:
            continue
        norm = normalize_stem(base)
        target = next(
            (name for name in ordered_sessions if norm == name or norm.startswith(f"{name}-")),
            None,
        )
        if target is None:
            unmatched.append(path)
        else:
            hits.setdefault(target, []).append(path)

    matched: dict[str, str] = {}
    conflicts: dict[str, list[str]] = {}
    for name, files in sorted(hits.items()):
        if len(files) == 1:
            matched[name] = files[0]
        else:
            conflicts[name] = sorted(files)

    missing_sessions = [
        name for name in session_names if name not in matched and name not in conflicts
    ]
    return InboxMatchResult(
        matched=matched,
        conflicts=conflicts,
        unmatched=sorted(unmatched),
        missing_sessions=missing_sessions,
    )


def build_candidate_grid(
    initial_count: int,
    expected_count: int,
    base_noise: int = DEFAULT_NOISE_DB,
    base_dur: float = DEFAULT_SILENCE_DUR,
) -> list[tuple[str, float]]:
    """Orders nearby silence detection tweaks outward from the default profile."""
    dur_grid = UP_DUR_GRID if initial_count > expected_count else DOWN_DUR_GRID
    pairs = []
    for n_idx, noise_val in enumerate(NOISE_GRID):
        for d_idx, dur_val in enumerate(dur_grid):
            if noise_val == base_noise and math.isclose(dur_val, base_dur):
                continue
            pairs.append((n_idx + d_idx, d_idx, n_idx, f"{noise_val}dB", dur_val))
    pairs.sort()
    return [(noise_str, dur_val) for _, _, _, noise_str, dur_val in pairs]


def _has_short_segment(segments: list[tuple[float, float]]) -> bool:
    return any((end - start) < MIN_CLEAN_CLIP_SEC for start, end in segments)


def autotune_split(
    detect_fn,
    total_duration: float,
    expected_count: int,
    *,
    min_speech_duration: float = SESSION_PROFILE.min_speech_duration,
    noise: str | None = None,
    silence_dur: float | None = None,
) -> SplitAttempt:
    """Finds split parameters matching expected_count segments, preferring clean clip lengths."""
    default_noise = noise if noise is not None else f"{DEFAULT_NOISE_DB}dB"
    default_dur = float(silence_dur) if silence_dur is not None else DEFAULT_SILENCE_DUR

    def run_probe(cand_noise: str, cand_dur: float) -> list[tuple[float, float]]:
        silences = detect_fn(cand_noise, cand_dur)
        return silences_to_segments(
            silences, total_duration, min_speech_duration=min_speech_duration
        )

    initial_segments = run_probe(default_noise, default_dur)
    initial_short = _has_short_segment(initial_segments)
    if noise is not None or silence_dur is not None:
        return SplitAttempt(
            segments=initial_segments,
            noise=default_noise,
            silence_dur=default_dur,
            matched=len(initial_segments) == expected_count,
            attempts_tried=1,
            has_short_segment=initial_short,
        )

    if len(initial_segments) == expected_count and not initial_short:
        return SplitAttempt(
            segments=initial_segments,
            noise=default_noise,
            silence_dur=default_dur,
            matched=True,
            attempts_tried=1,
            has_short_segment=False,
        )

    fallback = (
        SplitAttempt(
            segments=initial_segments,
            noise=default_noise,
            silence_dur=default_dur,
            matched=True,
            attempts_tried=1,
            has_short_segment=True,
        )
        if len(initial_segments) == expected_count
        else None
    )

    attempts_tried = 1
    for cand_noise, cand_dur in build_candidate_grid(len(initial_segments), expected_count):
        cand_segments = run_probe(cand_noise, cand_dur)
        attempts_tried += 1
        if len(cand_segments) != expected_count:
            continue
        short = _has_short_segment(cand_segments)
        if not short:
            return SplitAttempt(
                segments=cand_segments,
                noise=cand_noise,
                silence_dur=cand_dur,
                matched=True,
                attempts_tried=attempts_tried,
                has_short_segment=False,
            )
        if fallback is None:
            fallback = SplitAttempt(
                segments=cand_segments,
                noise=cand_noise,
                silence_dur=cand_dur,
                matched=True,
                attempts_tried=attempts_tried,
                has_short_segment=True,
            )

    if fallback is not None:
        return SplitAttempt(
            segments=fallback.segments,
            noise=fallback.noise,
            silence_dur=fallback.silence_dur,
            matched=True,
            attempts_tried=attempts_tried,
            has_short_segment=fallback.has_short_segment,
        )

    return SplitAttempt(
        segments=initial_segments,
        noise=default_noise,
        silence_dur=default_dur,
        matched=False,
        attempts_tried=attempts_tried,
        has_short_segment=initial_short,
    )


def parse_loudnorm_input_i(stderr: str) -> float | None:
    """Extracts measured integrated loudness (LUFS) from ffmpeg loudnorm JSON output."""
    match = re.search(r'"input_i"\s*:\s*"([^"]+)"', stderr)
    if not match:
        return None
    try:
        value = float(match.group(1))
    except ValueError:
        return None
    return value if math.isfinite(value) else None


def compute_linear_gain_db(
    measured_i: float | None,
    target_lufs: float = DEFAULT_TARGET_LUFS,
    min_gain: float = -12.0,
    max_gain: float = 18.0,
) -> float:
    if measured_i is None or not math.isfinite(measured_i):
        return 0.0
    raw = target_lufs - measured_i
    clamped = max(min_gain, min(max_gain, raw))
    return round(clamped, 2)


def build_master_filter(gain_db: float) -> str:
    return (
        f"highpass=f=80,volume={gain_db:.2f}dB,"
        "alimiter=limit=0.84:attack=5:release=50,"
        "afade=t=in:d=0.005,areverse,afade=t=in:d=0.010,areverse"
    )


def probe_duration(path: str, ffprobe_bin: str) -> float:
    result = subprocess.run(
        [
            ffprobe_bin,
            "-v",
            "quiet",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            path,
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    return float(result.stdout.strip())


def detect_silences_with(path: str, ffmpeg_bin: str, *, noise: str, min_dur: float) -> list[tuple[float, float]]:
    result = subprocess.run(
        [
            ffmpeg_bin,
            "-i",
            path,
            "-af",
            f"silencedetect=noise={noise}:d={min_dur}",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", result.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", result.stderr)]
    return list(zip(starts, ends))


def measure_take_lufs(path: str, ffmpeg_bin: str, *, target_lufs: float = DEFAULT_TARGET_LUFS) -> float | None:
    result = subprocess.run(
        [
            ffmpeg_bin,
            "-i",
            path,
            "-af",
            f"highpass=f=80,loudnorm=I={target_lufs:.1f}:TP=-1.5:LRA=11:print_format=json",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    return parse_loudnorm_input_i(result.stderr)


def extract_clip(
    src: str,
    start: float,
    end: float,
    dest: str,
    total_duration: float,
    ffmpeg_bin: str,
    *,
    master_filter: str | None = None,
) -> None:
    export_start = max(0.0, start - SESSION_PROFILE.padding)
    export_end = min(total_duration, end + SESSION_PROFILE.padding)
    duration = max(0.01, export_end - export_start)

    command = [
        ffmpeg_bin,
        "-y",
        "-ss",
        f"{export_start:.3f}",
        "-t",
        f"{duration:.3f}",
        "-i",
        src,
        "-vn",
    ]
    if master_filter:
        command.extend(["-ac", "1", "-af", master_filter])
    command.extend(["-c:a", "libmp3lame", "-q:a", "2", "-ar", "44100", dest])
    subprocess.run(command, capture_output=True, check=True)


def evaluate_clip_qa(category: str, duration: float, size_bytes: int) -> list[str]:
    warnings: list[str] = []
    if duration < MIN_CLEAN_CLIP_SEC:
        warnings.append("too-short")
    max_duration = CATEGORY_MAX_DURATION_SEC.get(category, 3.5)
    if duration > max_duration:
        warnings.append("too-long")
    if size_bytes < MIN_CLIP_BYTES:
        warnings.append("near-empty")
    return warnings


def render_review_html(report: dict) -> str:
    """Renders a self-contained QA review page for listening to extracted takes."""
    takes = report.get("takes", [])
    summary = report.get("summary", {})
    e = html.escape

    take_blocks = []
    for take in takes:
        status = take.get("status", "unknown")
        badge_class = {
            "ready": "badge-ready",
            "mismatch": "badge-mismatch",
            "conflict": "badge-conflict",
        }.get(status, "badge-muted")

        meta_parts = []
        if take.get("input_file"):
            meta_parts.append(f"Zdroj: <code>{e(take['input_file'])}</code>")
        if "detected_segments" in take and "expected_segments" in take:
            meta_parts.append(
                f"Segmenty: <strong>{take['detected_segments']}/{take['expected_segments']}</strong>"
            )
        if take.get("noise") and take.get("silence_dur") is not None:
            meta_parts.append(f"Split: <code>{e(str(take['noise']))} / {take['silence_dur']:.2f}s</code>")
        if take.get("measured_lufs") is not None and take.get("applied_gain_db") is not None:
            meta_parts.append(
                f"Hlasitosť: <code>{take['measured_lufs']:.1f} LUFS ({take['applied_gain_db']:+.2f} dB)</code>"
            )
        elif take.get("mastering_disabled"):
            meta_parts.append("Mastering: vypnutý")

        conflict_html = ""
        if take.get("conflict_files"):
            files_list = ", ".join(f"<code>{e(f)}</code>" for f in take["conflict_files"])
            conflict_html = f'<p class="alert">Viacero nahrávok pre tento blok: {files_list}</p>'

        rows = []
        for clip in take.get("clips", []):
            warnings = clip.get("warnings", [])
            qa_badges = (
                "".join(f'<span class="qa qa-warn">{e(w)}</span>' for w in warnings)
                if warnings
                else '<span class="qa qa-ok">OK</span>'
            )
            hint_html = f'<span class="hint">{e(clip["hint"])}</span>' if clip.get("hint") else ""
            audio_html = (
                f'<audio controls preload="none" src="{e(clip["preview_rel"])}" data-take="{e(take["name"])}"></audio>'
                if clip.get("preview_rel")
                else '<span class="qa qa-warn">chýba</span>'
            )
            dur_text = f'{clip["duration"]:.2f}s' if clip.get("duration") is not None else "—"
            rows.append(
                "<tr>"
                f'<td class="num">{clip["index"]:02d}</td>'
                f'<td><strong>{e(clip["label"])}</strong> {hint_html}<div class="path">{e(clip["path"])}</div></td>'
                f'<td class="dur">{dur_text}</td>'
                f"<td>{qa_badges}</td>"
                f"<td>{audio_html}</td>"
                "</tr>"
            )

        play_btn = (
            f'<button class="play-btn" type="button" onclick="playTake(\'{e(take["name"])}\')">Prehrať celý blok</button>'
            if rows
            else ""
        )
        table_html = (
            f'<table><thead><tr><th>#</th><th>Text a cieľ</th><th>Dĺžka</th><th>QA</th><th>Náhľad</th></tr></thead><tbody>{"".join(rows)}</tbody></table>'
            if rows
            else ""
        )
        take_blocks.append(
            f'<section class="card" data-take-card="{e(take["name"])}">'
            '<div class="card-head">'
            f'<div><h2>{e(take["name"])} <span class="badge {badge_class}">{e(status.upper())}</span></h2>'
            f'<p class="meta">{" · ".join(meta_parts)}</p></div>'
            f"{play_btn}</div>"
            f"{conflict_html}{table_html}"
            "</section>"
        )

    return f"""<!doctype html>
<html lang="sk">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>Mudrolíno — Kontrola nahrávok</title>
  <style>
    body {{ font-family: system-ui, -apple-system, sans-serif; background: #F4F1EA; color: #2D2622; margin: 0; padding: 24px; line-height: 1.45; }}
    .wrap {{ max-width: 1080px; margin: 0 auto; }}
    h1 {{ margin: 0 0 6px; font-size: 1.6rem; }}
    .sub {{ color: #6B5D55; margin: 0 0 18px; }}
    .stats {{ display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 20px; }}
    .stat {{ background: #fff; border: 1px solid #E4DDD0; border-radius: 10px; padding: 8px 14px; font-size: 0.92rem; }}
    .card {{ background: #fff; border: 1px solid #E4DDD0; border-radius: 14px; padding: 16px 18px; margin-bottom: 18px; box-shadow: 0 2px 6px rgba(0,0,0,0.03); }}
    .card-head {{ display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }}
    .card-head h2 {{ margin: 0 0 4px; font-size: 1.15rem; display: flex; align-items: center; gap: 8px; }}
    .meta {{ margin: 0; font-size: 0.88rem; color: #6B5D55; }}
    .badge {{ font-size: 0.72rem; font-weight: 700; padding: 2px 8px; border-radius: 999px; letter-spacing: 0.04em; }}
    .badge-ready {{ background: #DCFCE7; color: #166534; }}
    .badge-mismatch {{ background: #FEE2E2; color: #991B1B; }}
    .badge-conflict {{ background: #FEF3C7; color: #92400E; }}
    .badge-muted {{ background: #E5E7EB; color: #374151; }}
    .play-btn {{ background: #F53D4C; color: #fff; border: none; border-radius: 9px; padding: 8px 14px; font-weight: 600; cursor: pointer; }}
    .play-btn:hover {{ background: #DC2F3E; }}
    table {{ width: 100%; border-collapse: collapse; margin-top: 8px; }}
    th, td {{ text-align: left; padding: 7px 8px; border-top: 1px solid #F0EAE0; vertical-align: middle; }}
    th {{ font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; color: #7C6E66; border-top: none; }}
    tr.is-playing {{ background: #FFF5F5; }}
    .num {{ width: 32px; color: #7C6E66; font-variant-numeric: tabular-nums; }}
    .dur {{ width: 62px; font-variant-numeric: tabular-nums; }}
    .hint {{ color: #6B5D55; font-style: italic; font-size: 0.88rem; margin-left: 6px; }}
    .path {{ font-size: 0.76rem; color: #8C7D74; font-family: ui-monospace, monospace; }}
    .qa {{ display: inline-block; font-size: 0.72rem; font-weight: 600; padding: 2px 7px; border-radius: 999px; margin-right: 4px; }}
    .qa-ok {{ background: #DCFCE7; color: #166534; }}
    .qa-warn {{ background: #FEF3C7; color: #92400E; }}
    .alert {{ background: #FEF3C7; border-left: 4px solid #D97706; padding: 8px 12px; border-radius: 6px; font-size: 0.9rem; }}
    audio {{ height: 32px; width: 250px; }}
  </style>
</head>
<body>
  <div class="wrap">
    <h1>Mudrolíno — Kontrola nahrávok</h1>
    <p class="sub">Klávesy: <code>Space</code> prehrať/pozastaviť, <code>n</code>/<code>→</code> ďalší klip, <code>p</code>/<code>←</code> predošlý klip. Po kontrole spustite <code>npm run audio:process -- --apply</code>.</p>
    <div class="stats">
      <div class="stat">Pripravené bloky: <strong>{summary.get("ready", 0)}</strong></div>
      <div class="stat">Nezhody segmentov: <strong>{summary.get("mismatch", 0)}</strong></div>
      <div class="stat">Konflikty súborov: <strong>{summary.get("conflict", 0)}</strong></div>
      <div class="stat">Varovania klipov: <strong>{summary.get("warnings", 0)}</strong></div>
      <div class="stat">Chýbajúce bloky v inboxe: <strong>{summary.get("missing_sessions", 0)}</strong></div>
    </div>
    {"".join(take_blocks) if take_blocks else '<div class="card">Žiadne spracované nahrávky zatiaľ nie sú k dispozícii.</div>'}
  </div>
  <script>
    const allAudios = () => Array.from(document.querySelectorAll('audio'));
    let activeAudio = null;
    function markActive(audio) {{
      document.querySelectorAll('tr.is-playing').forEach(el => el.classList.remove('is-playing'));
      if (audio) audio.closest('tr')?.classList.add('is-playing');
      activeAudio = audio;
    }}
    function stopOthers(except) {{
      allAudios().forEach(a => {{ if (a !== except && !a.paused) {{ a.pause(); a.currentTime = 0; }} }});
    }}
    allAudios().forEach(audio => {{
      audio.addEventListener('play', () => {{ stopOthers(audio); markActive(audio); }});
    }});
    function playTake(takeName) {{
      const list = allAudios().filter(a => a.dataset.take === takeName);
      if (!list.length) return;
      let idx = 0;
      const step = () => {{
        if (idx >= list.length) {{ markActive(null); return; }}
        const current = list[idx++];
        current.onended = () => {{ current.onended = null; step(); }};
        current.currentTime = 0;
        current.play();
      }};
      step();
    }}
    function playAdjacent(delta) {{
      const list = allAudios();
      if (!list.length) return;
      const idx = activeAudio ? list.indexOf(activeAudio) : -1;
      const next = list[Math.max(0, Math.min(list.length - 1, idx + delta))];
      if (next) {{ next.currentTime = 0; next.play(); next.scrollIntoView({{ block: 'nearest' }}); }}
    }}
    document.addEventListener('keydown', e => {{
      if (e.target && ['INPUT', 'TEXTAREA', 'BUTTON'].includes(e.target.tagName)) return;
      if (e.code === 'Space') {{
        e.preventDefault();
        const target = activeAudio || allAudios()[0];
        if (!target) return;
        if (target.paused) target.play(); else target.pause();
      }} else if (e.key === 'n' || e.key === 'ArrowRight') {{
        e.preventDefault();
        playAdjacent(1);
      }} else if (e.key === 'p' || e.key === 'ArrowLeft') {{
        e.preventDefault();
        playAdjacent(-1);
      }}
    }});
  </script>
</body>
</html>
"""
