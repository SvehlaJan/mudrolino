/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  ROTATION_TEMPLATES,
  areTemplatesDistinct,
  buildRotationRound,
  isChiralTemplate,
} from './rotationLogic';

describe('rotationLogic (500-seed chiral rotation uniqueness invariants)', () => {
  it('ensures every rotation template is strictly chiral and pairwise distinct', () => {
    expect(ROTATION_TEMPLATES.length).toBeGreaterThanOrEqual(5);
    expect(areTemplatesDistinct(ROTATION_TEMPLATES)).toBe(true);
    for (const template of ROTATION_TEMPLATES) {
      expect(isChiralTemplate(template), `template ${template.id} must be strictly chiral`).toBe(true);
    }
  });

  it('builds unique valid rounds across easy, medium, and hard tiers for 500 seeds', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const easy = buildRotationRound('easy', seed % 5, seed + 1);
      expect(easy.options).toHaveLength(3);
      expect(easy.options.some(opt => opt.mirrored)).toBe(false);
      const easyCorrect = easy.options.filter(opt => !opt.mirrored && opt.templateId === easy.targetTemplateId);
      expect(easyCorrect).toHaveLength(1);
      expect(easyCorrect[0]!.id).toBe(easy.correctId);
      expect([90, 180]).toContain(easyCorrect[0]!.angle);

      const medium = buildRotationRound('medium', seed % 5, seed + 101);
      expect(medium.options).toHaveLength(4);
      const mediumMirrors = medium.options.filter(opt => opt.mirrored && opt.templateId === medium.targetTemplateId);
      expect(mediumMirrors.length).toBeGreaterThanOrEqual(1);
      const mediumCorrect = medium.options.filter(opt => !opt.mirrored && opt.templateId === medium.targetTemplateId);
      expect(mediumCorrect).toHaveLength(1);
      expect(mediumCorrect[0]!.id).toBe(medium.correctId);
      expect([90, 180, 270]).toContain(mediumCorrect[0]!.angle);

      const hard = buildRotationRound('hard', seed % 5, seed + 1001);
      expect(hard.options).toHaveLength(4);
      expect(hard.options.some(opt => opt.mirrored && opt.templateId === hard.targetTemplateId)).toBe(true);
      const hardCorrect = hard.options.filter(opt => !opt.mirrored && opt.templateId === hard.targetTemplateId);
      expect(hardCorrect).toHaveLength(1);
      expect(hardCorrect[0]!.id).toBe(hard.correctId);
      expect(hardCorrect[0]!.angle % 45).toBe(0);
      expect(hardCorrect[0]!.angle).not.toBe(0);
    }
  });
});
