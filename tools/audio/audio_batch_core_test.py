import os
import unittest
from unittest.mock import patch

from audio_batch_core import (
    autotune_split,
    build_master_filter,
    compute_linear_gain_db,
    evaluate_clip_qa,
    match_inbox_files,
    parse_loudnorm_input_i,
    render_review_html,
    resolve_ffmpeg_tools,
)


class AudioBatchCoreTests(unittest.TestCase):
    def test_match_inbox_files_handles_exact_suffixes_conflicts_and_dotfiles(self):
        sessions = ["sk-01-phrases", "cs-03-letters-1", "cs-03-letters-10", "sk-02-words"]
        inbox = [
            "/tmp/inbox/.DS_Store",
            "/tmp/inbox/._sk-01-phrases.m4a",
            "/tmp/inbox/notes.txt",
            "/tmp/inbox/SK_01 phrases_v2.wav",
            "/tmp/inbox/cs-03-letters-10.m4a",
            "/tmp/inbox/cs-03-letters-1-a.m4a",
            "/tmp/inbox/sk-02-words.m4a",
            "/tmp/inbox/sk-02-words-retake.m4a",
            "/tmp/inbox/mystery.m4a",
        ]
        result = match_inbox_files(inbox, sessions)
        self.assertEqual(
            result.matched,
            {
                "cs-03-letters-1": "/tmp/inbox/cs-03-letters-1-a.m4a",
                "cs-03-letters-10": "/tmp/inbox/cs-03-letters-10.m4a",
                "sk-01-phrases": "/tmp/inbox/SK_01 phrases_v2.wav",
            },
        )
        self.assertEqual(
            result.conflicts,
            {"sk-02-words": ["/tmp/inbox/sk-02-words-retake.m4a", "/tmp/inbox/sk-02-words.m4a"]},
        )
        self.assertEqual(result.unmatched, ["/tmp/inbox/mystery.m4a"])
        self.assertEqual(result.missing_sessions, [])

    def test_autotune_split_searches_up_and_down_and_respects_manual_override(self):
        def too_many_at_default(noise, dur):
            # Default 0.6s gives 3 segments (2 silences); >=0.8s collapses internal breath to 2 segments.
            return [(0.8, 1.45), (2.2, 3.0)] if dur < 0.75 else [(2.2, 3.0)]

        up_result = autotune_split(too_many_at_default, 3.6, 2)
        self.assertTrue(up_result.matched)
        self.assertEqual(len(up_result.segments), 2)
        self.assertGreaterEqual(up_result.silence_dur, 0.75)

        def too_few_at_default(noise, dur):
            # Default 0.6s misses a short 0.45s gap between two clips; 0.4s catches it cleanly.
            return [] if dur > 0.45 else [(0.9, 1.35)]

        down_result = autotune_split(too_few_at_default, 2.2, 2)
        self.assertTrue(down_result.matched)
        self.assertEqual(len(down_result.segments), 2)
        self.assertLessEqual(down_result.silence_dur, 0.45)

        manual_override = autotune_split(too_many_at_default, 3.6, 2, silence_dur=0.6)
        self.assertFalse(manual_override.matched)
        self.assertEqual(manual_override.attempts_tried, 1)

    def test_autotune_split_refuses_to_guess_when_no_grid_point_matches(self):
        unmatched = autotune_split(lambda _n, _d: [], 2.0, 4)
        self.assertFalse(unmatched.matched)
        self.assertEqual(len(unmatched.segments), 1)
        self.assertGreater(unmatched.attempts_tried, 1)

    def test_loudnorm_parsing_gain_clamping_and_filter_chain(self):
        stderr = '[Parsed_loudnorm_1 @ 0x1] {\n\t"input_i" : "-23.40",\n\t"input_tp" : "-4.10"\n}'
        measured = parse_loudnorm_input_i(stderr)
        self.assertEqual(measured, -23.4)
        self.assertEqual(compute_linear_gain_db(measured), 7.4)
        self.assertEqual(compute_linear_gain_db(-50.0), 18.0)
        self.assertEqual(compute_linear_gain_db(0.0), -12.0)
        self.assertEqual(compute_linear_gain_db(parse_loudnorm_input_i('"input_i" : "-inf"')), 0.0)
        self.assertIn("volume=7.40dB", build_master_filter(7.4))
        self.assertIn("highpass=f=80", build_master_filter(7.4))

    def test_evaluate_clip_qa_checks_duration_and_byte_bounds(self):
        self.assertEqual(evaluate_clip_qa("letters", 0.55, 12000), [])
        self.assertEqual(evaluate_clip_qa("syllables", 0.14, 12000), ["too-short"])
        self.assertEqual(evaluate_clip_qa("letters", 2.5, 12000), ["too-long"])
        self.assertEqual(evaluate_clip_qa("phrases", 3.2, 24000), [])
        self.assertEqual(evaluate_clip_qa("words", 0.5, 900), ["near-empty"])

    def test_resolve_ffmpeg_tools_checks_homebrew_paths_and_errors_helpfully(self):
        with patch.dict(os.environ, {"PATH": ""}, clear=False):
            with patch("audio_batch_core.shutil.which", return_value=None):
                with patch("audio_batch_core.os.path.isfile", return_value=False):
                    with self.assertRaises(RuntimeError) as ctx:
                        resolve_ffmpeg_tools()
                    self.assertIn("brew install ffmpeg", str(ctx.exception))
                    self.assertIn("sudo apt install ffmpeg", str(ctx.exception))

    def test_render_review_html_escapes_content_and_embeds_player(self):
        markup = render_review_html({
            "summary": {"ready": 1, "mismatch": 0, "conflict": 0, "warnings": 0, "missing_sessions": 0},
            "takes": [{
                "name": "sk-01-phrases",
                "status": "ready",
                "input_file": "sk-01-phrases.m4a",
                "detected_segments": 1,
                "expected_segments": 1,
                "noise": "-32dB",
                "silence_dur": 0.6,
                "measured_lufs": -18.5,
                "applied_gain_db": 2.5,
                "clips": [{
                    "index": 1,
                    "path": "sk/phrases/kde-je-viac.mp3",
                    "label": "Kde <script>?",
                    "hint": "test & hint",
                    "duration": 1.12,
                    "bytes": 18000,
                    "warnings": [],
                    "preview_rel": "sk-01-phrases/001.mp3",
                }],
            }],
        })
        self.assertIn("Kde &lt;script&gt;?", markup)
        self.assertNotIn("<script>?", markup)
        self.assertIn('src="sk-01-phrases/001.mp3"', markup)
        self.assertIn("playTake('sk-01-phrases')", markup)


if __name__ == "__main__":
    unittest.main()
