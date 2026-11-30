#!/usr/bin/env python3
"""
Automated batch processor for Mudrolíno voice recordings.

Reads planned takes from tools/audio/sessions/<take>.tsv, matches audio files
dropped into tools/audio/inbox/, auto-tunes silence splitting, applies gentle
whole-take loudness mastering, runs duration/size QA checks, builds
tools/audio/_new/review.html, and (with --apply) installs ready takes into
public/audio/ + syncs pending-recordings.json + runs `npm run test:audio`.
"""

import argparse
import glob
import json
import os
import shutil
import subprocess
import sys
import tempfile

from audio_batch_core import (
    DEFAULT_TARGET_LUFS,
    autotune_split,
    build_master_filter,
    compute_linear_gain_db,
    detect_silences_with,
    evaluate_clip_qa,
    extract_clip,
    match_inbox_files,
    measure_take_lufs,
    probe_duration,
    render_review_html,
    resolve_ffmpeg_tools,
)

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
AUDIO_ROOT = os.path.join(REPO_ROOT, "public", "audio")


def load_session_tsv(path: str) -> list[dict]:
    items = []
    with open(path, encoding="utf-8") as handle:
        for line in handle:
            raw = line.rstrip("\n")
            if not raw:
                continue
            parts = raw.split("\t")
            clip_path = parts[0]
            label = parts[1] if len(parts) > 1 and parts[1] else clip_path
            hint = parts[2] if len(parts) > 2 and parts[2] else None
            category = clip_path.split("/")[1] if "/" in clip_path else "unknown"
            items.append({
                "path": clip_path,
                "label": label,
                "hint": hint,
                "category": category,
            })
    return items


def discover_sessions(sessions_dir: str, *, locale: str | None, takes: list[str] | None) -> dict[str, list[dict]]:
    session_files = sorted(glob.glob(os.path.join(sessions_dir, "*.tsv")))
    requested = set(takes or [])
    discovered: dict[str, list[dict]] = {}
    for path in session_files:
        name = os.path.splitext(os.path.basename(path))[0]
        if locale and not name.startswith(f"{locale}-"):
            continue
        if requested and name not in requested:
            continue
        items = load_session_tsv(path)
        if items:
            discovered[name] = items
    return discovered


def main() -> None:
    parser = argparse.ArgumentParser(description="Batch split, master, QA, and install Mudrolíno audio takes.")
    parser.add_argument("--inbox", default=os.path.join(SCRIPT_DIR, "inbox"), help="Folder containing recorded take files")
    parser.add_argument("--sessions", default=os.path.join(SCRIPT_DIR, "sessions"), help="Folder containing <take>.tsv files")
    parser.add_argument("--out", default=os.path.join(SCRIPT_DIR, "_new"), help="Staging & review output folder")
    parser.add_argument("--locale", choices=["sk", "cs"], help="Process only one locale")
    parser.add_argument("--take", action="append", help="Process specific take name(s) (repeatable)")
    parser.add_argument("--noise", help="Manual noise threshold override (e.g. -35dB), disables auto-tune")
    parser.add_argument("--silence-dur", type=float, help="Manual minimum pause duration override in seconds")
    parser.add_argument("--target-lufs", type=float, default=DEFAULT_TARGET_LUFS, help="Target whole-take loudness in LUFS (default: -16.0)")
    parser.add_argument("--no-master", action="store_true", help="Skip highpass/gain/limiter mastering")
    parser.add_argument("--apply", action="store_true", help="Install all READY takes to public/audio/, sync pending list, and run test:audio")
    args = parser.parse_args()

    sessions = discover_sessions(args.sessions, locale=args.locale, takes=args.take)
    if not sessions:
        print(
            "No matching session `.tsv` files found.\n"
            "Run `npm run audio:sessions` first to generate take plans in tools/audio/sessions/."
        )
        return

    os.makedirs(args.inbox, exist_ok=True)
    os.makedirs(args.out, exist_ok=True)

    inbox_entries = [
        os.path.join(args.inbox, entry)
        for entry in sorted(os.listdir(args.inbox))
        if os.path.isfile(os.path.join(args.inbox, entry))
    ]
    match = match_inbox_files(inbox_entries, list(sessions.keys()))

    if not match.matched and not match.conflicts:
        print(
            f"Inbox is empty (or has no files matching planned takes): {args.inbox}\n"
            "Drop recordings named after a take (e.g. sk-01-phrases.m4a), then re-run `npm run audio:process`."
        )
        if match.unmatched:
            print("Unmatched files ignored:")
            for path in match.unmatched:
                print(f"  - {os.path.basename(path)}")
        return

    try:
        ffmpeg_bin, ffprobe_bin = resolve_ffmpeg_tools()
    except RuntimeError as error:
        sys.exit(str(error))

    report_takes = []
    ready_takes = []
    total_warnings = 0

    for name, files in match.conflicts.items():
        print(f"[CONFLICT] {name}: multiple inbox files match: {', '.join(os.path.basename(f) for f in files)}")
        report_takes.append({
            "name": name,
            "status": "conflict",
            "conflict_files": [os.path.basename(f) for f in files],
            "expected_segments": len(sessions[name]),
            "clips": [],
        })

    for name, src_path in match.matched.items():
        items = sessions[name]
        print(f"\n=== Processing {name} ({os.path.basename(src_path)}) -> expect {len(items)} clips ===")
        total_duration = probe_duration(src_path, ffprobe_bin)
        split = autotune_split(
            lambda n_db, s_dur: detect_silences_with(src_path, ffmpeg_bin, noise=n_db, min_dur=s_dur),
            total_duration,
            len(items),
            noise=args.noise,
            silence_dur=args.silence_dur,
        )

        measured_lufs = None
        applied_gain_db = 0.0
        master_filter = None
        if not args.no_master:
            measured_lufs = measure_take_lufs(src_path, ffmpeg_bin, target_lufs=args.target_lufs)
            applied_gain_db = compute_linear_gain_db(measured_lufs, target_lufs=args.target_lufs)
            master_filter = build_master_filter(applied_gain_db)

        review_dir = os.path.join(args.out, name)
        shutil.rmtree(review_dir, ignore_errors=True)
        os.makedirs(review_dir, exist_ok=True)

        extracted_clips = []
        tmp_dir = tempfile.mkdtemp(prefix=f"mudrolino_{name}_")
        try:
            for idx, (start, end) in enumerate(split.segments):
                out_name = f"{idx + 1:03d}.mp3"
                tmp_clip = os.path.join(tmp_dir, out_name)
                extract_clip(
                    src_path,
                    start,
                    end,
                    tmp_clip,
                    total_duration,
                    ffmpeg_bin,
                    master_filter=master_filter,
                )
                review_clip = os.path.join(review_dir, out_name)
                shutil.copy2(tmp_clip, review_clip)
                clip_dur = probe_duration(review_clip, ffprobe_bin)
                clip_bytes = os.path.getsize(review_clip)
                extracted_clips.append((review_clip, out_name, clip_dur, clip_bytes))
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)

        clip_records = []
        take_warnings = 0
        for idx, item in enumerate(items):
            if idx < len(extracted_clips):
                review_clip, out_name, clip_dur, clip_bytes = extracted_clips[idx]
                warnings = evaluate_clip_qa(item["category"], clip_dur, clip_bytes)
                if warnings:
                    take_warnings += 1
                    total_warnings += 1
                clip_records.append({
                    "index": idx + 1,
                    "path": item["path"],
                    "label": item["label"],
                    "hint": item["hint"],
                    "duration": clip_dur,
                    "bytes": clip_bytes,
                    "warnings": warnings,
                    "preview_file": review_clip,
                    "preview_rel": f"{name}/{out_name}",
                })
            else:
                take_warnings += 1
                total_warnings += 1
                clip_records.append({
                    "index": idx + 1,
                    "path": item["path"],
                    "label": item["label"],
                    "hint": item["hint"],
                    "duration": None,
                    "bytes": 0,
                    "warnings": ["missing-segment"],
                    "preview_file": None,
                    "preview_rel": None,
                })

        status = "ready" if split.matched else "mismatch"
        lufs_text = f"{measured_lufs:.1f} LUFS ({applied_gain_db:+.2f} dB)" if measured_lufs is not None else "raw"
        print(
            f"  status={status.upper()} segments={len(split.segments)}/{len(items)} "
            f"(noise={split.noise}, dur={split.silence_dur:.2f}s, tries={split.attempts_tried}, {lufs_text}, warnings={take_warnings})"
        )

        take_entry = {
            "name": name,
            "status": status,
            "input_file": os.path.basename(src_path),
            "detected_segments": len(split.segments),
            "expected_segments": len(items),
            "noise": split.noise,
            "silence_dur": split.silence_dur,
            "attempts_tried": split.attempts_tried,
            "measured_lufs": measured_lufs,
            "applied_gain_db": applied_gain_db,
            "mastering_disabled": args.no_master,
            "clips": clip_records,
        }
        report_takes.append(take_entry)
        if status == "ready":
            ready_takes.append(take_entry)

    report = {
        "summary": {
            "ready": sum(1 for t in report_takes if t["status"] == "ready"),
            "mismatch": sum(1 for t in report_takes if t["status"] == "mismatch"),
            "conflict": sum(1 for t in report_takes if t["status"] == "conflict"),
            "warnings": total_warnings,
            "missing_sessions": len(match.missing_sessions),
        },
        "missing_sessions": match.missing_sessions,
        "unmatched_files": [os.path.basename(p) for p in match.unmatched],
        "takes": report_takes,
    }

    report_path = os.path.join(args.out, "batch-report.json")
    with open(report_path, "w", encoding="utf-8") as handle:
        json.dump(report, handle, indent=2, ensure_ascii=False)

    review_html_path = os.path.join(args.out, "review.html")
    with open(review_html_path, "w", encoding="utf-8") as handle:
        handle.write(render_review_html(report))

    print(f"\nReview page: {review_html_path}")
    if match.unmatched:
        print(f"Unmatched inbox files skipped: {', '.join(report['unmatched_files'])}")
    if match.missing_sessions:
        print(f"Still not in inbox ({len(match.missing_sessions)}): {', '.join(match.missing_sessions[:8])}{' ...' if len(match.missing_sessions) > 8 else ''}")

    if args.apply:
        if not ready_takes:
            print("\nNo READY takes to install.")
        else:
            installed_count = 0
            for take in ready_takes:
                for clip in take["clips"]:
                    dest = os.path.join(AUDIO_ROOT, clip["path"])
                    os.makedirs(os.path.dirname(dest), exist_ok=True)
                    shutil.copy2(clip["preview_file"], dest)
                    installed_count += 1
            print(f"\nInstalled {installed_count} clip(s) across {len(ready_takes)} READY take(s) into public/audio/.")
            subprocess.run(["npm", "run", "--silent", "audio:sync-pending"], cwd=REPO_ROOT, check=True)
            subprocess.run(["npm", "run", "--silent", "test:audio"], cwd=REPO_ROOT, check=True)

    if report["summary"]["mismatch"] > 0 or report["summary"]["conflict"] > 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
