"""Pure-Python clip-to-closeup region mapping and <=320px review width clamping.

Intentionally imports zero Blender (`bpy`) modules so Node/Vitest tests and CLI tools
can verify close-up region routing and review width constraints without launching Blender.
"""
import argparse
import json
from typing import Literal

CloseupRegion = Literal['head', 'hands', 'hem', 'front_upper']

MAX_REVIEW_WIDTH = 320
PANEL_COUNT = 3
DEFAULT_REVIEW_WIDTH = 318
DEFAULT_PANEL_HEIGHT = 136
DEFAULT_CLOSEUP_REGION: CloseupRegion = 'front_upper'

CLIP_CLOSEUP_REGIONS: dict[str, CloseupRegion] = {
    # Hands / props / arm gestures
    'clap': 'hands',
    'march': 'hands',
    'wiggle': 'hands',
    'high_five': 'hands',
    'search': 'hands',
    'wave': 'hands',
    # Head / facial expressions / headwear
    'listen': 'head',
    'rule_surprise': 'head',
    'perfect_crown': 'head',
    'think': 'head',
    'bow': 'head',
    'flex': 'head',
    'sleepy_yawn': 'head',
    'peekaboo': 'head',
    # Lower torso / t-shirt hem / gait / legs
    'jump': 'hem',
    'walk': 'hem',
    'finale': 'hem',
}

FULL_BODY_PANELS: dict[str, dict[str, object]] = {
    'front': {
        'target_z': 1.155,
        'ortho_scale': 2.60,
        'camera_offset': [0.0, -5.0, 0.28],
    },
    'three-quarter': {
        'target_z': 1.155,
        'ortho_scale': 2.60,
        'camera_offset': [-2.0, -5.0, 0.35],
    },
}

CLOSEUP_REGION_PRESETS: dict[CloseupRegion, dict[str, object]] = {
    'head': {
        'target_z': 1.55,
        'ortho_scale': 1.05,
        'camera_offset': [0.0, -5.0, 0.10],
    },
    'hands': {
        'target_z': 1.08,
        'ortho_scale': 1.25,
        'camera_offset': [0.0, -5.0, 0.10],
    },
    'hem': {
        'target_z': 0.72,
        'ortho_scale': 1.15,
        'camera_offset': [0.0, -5.0, 0.10],
    },
    'front_upper': {
        'target_z': 1.25,
        'ortho_scale': 1.55,
        'camera_offset': [0.0, -5.0, 0.10],
    },
}


def select_closeup_region(clip_name: str) -> CloseupRegion:
    """Return the clip-appropriate close-up camera region."""
    return CLIP_CLOSEUP_REGIONS.get(clip_name, DEFAULT_CLOSEUP_REGION)


def clamp_review_width(width: int) -> int:
    """Clamp total 3-panel review grid width to <= 320px and divisible by 3."""
    if width <= 0:
        raise ValueError('Review width must be positive')
    clamped = min(MAX_REVIEW_WIDTH, int(width))
    return max(PANEL_COUNT, (clamped // PANEL_COUNT) * PANEL_COUNT)


def panel_dimensions(width: int) -> tuple[int, int, int]:
    """Return (total_width, panel_width, panel_height) preserving the 106x136 aspect ratio."""
    total_width = clamp_review_width(width)
    panel_width = total_width // PANEL_COUNT
    default_panel_width = DEFAULT_REVIEW_WIDTH // PANEL_COUNT
    panel_height = max(2, round(panel_width * DEFAULT_PANEL_HEIGHT / default_panel_width))
    return total_width, panel_width, panel_height


def describe() -> dict[str, object]:
    return {
        'maxReviewWidth': MAX_REVIEW_WIDTH,
        'panelCount': PANEL_COUNT,
        'defaultWidth': DEFAULT_REVIEW_WIDTH,
        'defaultPanelHeight': DEFAULT_PANEL_HEIGHT,
        'defaultRegion': DEFAULT_CLOSEUP_REGION,
        'clipRegions': dict(CLIP_CLOSEUP_REGIONS),
        'fullBodyPanels': FULL_BODY_PANELS,
        'regions': CLOSEUP_REGION_PRESETS,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--describe', action='store_true', help='Print JSON region & width specification')
    args = parser.parse_args()
    if args.describe:
        print(json.dumps(describe(), indent=2))
        return
    parser.print_help()


if __name__ == '__main__':
    main()
