/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LogicDifficulty } from '../../shared/types';
import { createSeededRng } from '../../shared/game/logic/gridUtils';
import { LOGIC_COLOR_IDS, type LogicColorId } from '../../shared/game/logic/logicPalette';

export interface RotationTemplate {
  id: string;
  cells: readonly (readonly [number, number])[];
  landmark: readonly [number, number];
}

export interface RotationOption {
  id: string;
  displayOrder: number;
  templateId: string;
  cells: readonly (readonly [number, number])[];
  landmark: readonly [number, number];
  angle: number;
  mirrored: boolean;
  color: LogicColorId;
}

export interface RotationRound {
  id: string;
  targetTemplateId: string;
  targetCells: readonly (readonly [number, number])[];
  targetLandmark: readonly [number, number];
  targetColor: LogicColorId;
  correctAngle: number;
  options: RotationOption[];
  correctId: string;
}

export const ROTATION_TEMPLATES: readonly RotationTemplate[] = [
  {
    id: 'l-tetro',
    cells: [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
    ],
    landmark: [1, 2],
  },
  {
    id: 'f-pento',
    cells: [
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
      [1, 2],
    ],
    landmark: [2, 0],
  },
  {
    id: 'p-pento',
    cells: [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
      [0, 2],
    ],
    landmark: [0, 2],
  },
  {
    id: 'n-pento',
    cells: [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 2],
      [1, 3],
    ],
    landmark: [0, 0],
  },
  {
    id: 'y-pento',
    cells: [
      [0, 0],
      [0, 1],
      [0, 2],
      [0, 3],
      [1, 1],
    ],
    landmark: [1, 1],
  },
  {
    id: 'hook-6',
    cells: [
      [0, 0],
      [1, 0],
      [1, 1],
      [2, 1],
      [1, 2],
      [1, 3],
    ],
    landmark: [2, 1],
  },
];

function rotatePoint90(x: number, y: number, quarterTurns: number): [number, number] {
  const k = ((quarterTurns % 4) + 4) % 4;
  if (k === 0) return [x, y];
  if (k === 1) return [-y, x];
  if (k === 2) return [-x, -y];
  return [y, -x];
}

function normalizePoints(pts: readonly (readonly [number, number])[]): string {
  const minX = Math.min(...pts.map(p => p[0]));
  const minY = Math.min(...pts.map(p => p[1]));
  return pts
    .map(([x, y]) => `${x - minX},${y - minY}`)
    .sort()
    .join('|');
}

function mirrorXPoints(pts: readonly (readonly [number, number])[]): [number, number][] {
  return pts.map(([x, y]) => [-x, y]);
}

export function isChiralTemplate(template: RotationTemplate): boolean {
  const mirrored = mirrorXPoints(template.cells);
  const rotatedKeys = new Set<string>();
  for (let k = 0; k < 4; k += 1) {
    rotatedKeys.add(normalizePoints(template.cells.map(([x, y]) => rotatePoint90(x, y, k))));
  }
  // Must have 4 distinct 90° orientations (no rotational symmetry) and never match any mirror rotation.
  if (rotatedKeys.size !== 4) return false;
  for (let k = 0; k < 4; k += 1) {
    const mirrorKey = normalizePoints(mirrored.map(([x, y]) => rotatePoint90(x, y, k)));
    if (rotatedKeys.has(mirrorKey)) return false;
  }
  return true;
}

export function areTemplatesDistinct(templates: readonly RotationTemplate[]): boolean {
  const seen = new Set<string>();
  for (const t of templates) {
    const family: string[] = [];
    for (const mirror of [false, true]) {
      const base = mirror ? mirrorXPoints(t.cells) : t.cells;
      for (let k = 0; k < 4; k += 1) {
        family.push(normalizePoints(base.map(([x, y]) => rotatePoint90(x, y, k))));
      }
    }
    for (const key of family) {
      if (seen.has(key)) return false;
    }
    for (const key of family) seen.add(key);
  }
  return true;
}

function pickFrom<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)]!;
}

function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [next[i], next[j]] = [next[j]!, next[i]!];
  }
  return next;
}

const EASY_ANGLES = [90, 180] as const;
const MEDIUM_ANGLES = [90, 180, 270] as const;
const HARD_ANGLES = [45, 90, 135, 180, 225, 270, 315] as const;

export function buildRotationRound(
  difficulty: LogicDifficulty,
  roundIndex: number,
  seedOffset = 0,
): RotationRound {
  const seed = (roundIndex + 1) * 4423 + seedOffset * 179 + difficulty.length * 509;
  const rng = createSeededRng(seed);

  const templatePool =
    difficulty === 'easy'
      ? ROTATION_TEMPLATES.slice(0, 4)
      : ROTATION_TEMPLATES;
  const targetTemplate = templatePool[(roundIndex + seedOffset) % templatePool.length]!;
  const targetColor = LOGIC_COLOR_IDS[(roundIndex + seedOffset) % LOGIC_COLOR_IDS.length]!;

  const anglePool =
    difficulty === 'easy'
      ? EASY_ANGLES
      : difficulty === 'medium'
        ? MEDIUM_ANGLES
        : HARD_ANGLES;
  const correctAngle = pickFrom(anglePool, rng);

  const otherTemplates = shuffled(
    ROTATION_TEMPLATES.filter(t => t.id !== targetTemplate.id),
    rng,
  );

  const rawOptions: Omit<RotationOption, 'displayOrder'>[] = [
    {
      id: `correct-${targetTemplate.id}`,
      templateId: targetTemplate.id,
      cells: targetTemplate.cells,
      landmark: targetTemplate.landmark,
      angle: correctAngle,
      mirrored: false,
      color: targetColor,
    },
  ];

  if (difficulty === 'easy') {
    for (let i = 0; i < 2; i += 1) {
      const other = otherTemplates[i]!;
      rawOptions.push({
        id: `dist-${other.id}-${i}`,
        templateId: other.id,
        cells: other.cells,
        landmark: other.landmark,
        angle: pickFrom(EASY_ANGLES, rng),
        mirrored: false,
        color: targetColor,
      });
    }
  } else if (difficulty === 'medium') {
    rawOptions.push({
      id: `mirror-${targetTemplate.id}`,
      templateId: targetTemplate.id,
      cells: targetTemplate.cells,
      landmark: targetTemplate.landmark,
      angle: pickFrom(MEDIUM_ANGLES, rng),
      mirrored: true,
      color: targetColor,
    });
    for (let i = 0; i < 2; i += 1) {
      const other = otherTemplates[i]!;
      rawOptions.push({
        id: `dist-${other.id}-${i}`,
        templateId: other.id,
        cells: other.cells,
        landmark: other.landmark,
        angle: pickFrom(MEDIUM_ANGLES, rng),
        mirrored: false,
        color: targetColor,
      });
    }
  } else {
    rawOptions.push({
      id: `mirror-${targetTemplate.id}-a`,
      templateId: targetTemplate.id,
      cells: targetTemplate.cells,
      landmark: targetTemplate.landmark,
      angle: pickFrom(HARD_ANGLES, rng),
      mirrored: true,
      color: targetColor,
    });
    const otherA = otherTemplates[0]!;
    const otherB = otherTemplates[1]!;
    rawOptions.push({
      id: `dist-${otherA.id}`,
      templateId: otherA.id,
      cells: otherA.cells,
      landmark: otherA.landmark,
      angle: pickFrom(HARD_ANGLES, rng),
      mirrored: false,
      color: targetColor,
    });
    rawOptions.push({
      id: `dist-${otherB.id}`,
      templateId: otherB.id,
      cells: otherB.cells,
      landmark: otherB.landmark,
      angle: pickFrom(HARD_ANGLES, rng),
      mirrored: true,
      color: targetColor,
    });
  }

  const options: RotationOption[] = shuffled(rawOptions, rng).map((opt, idx) => ({
    ...opt,
    displayOrder: idx + 1,
  }));

  return {
    id: `rotation-${difficulty}-${roundIndex}-${seedOffset}`,
    targetTemplateId: targetTemplate.id,
    targetCells: targetTemplate.cells,
    targetLandmark: targetTemplate.landmark,
    targetColor,
    correctAngle,
    options,
    correctId: `correct-${targetTemplate.id}`,
  };
}
