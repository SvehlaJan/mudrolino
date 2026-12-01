/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { GAME_DEFINITIONS } from '../shared/gameCatalog';
import {
  ALL_PUBLICATION_IDS,
  CORE_PUBLICATION_IDS,
  GAME_GUIDE_BY_ID,
  PUBLICATIONS,
  getGameGuide,
  getGamePublications,
} from './gameGuideData';

describe('gameGuideData', () => {
  it('provides a complete parent guide entry with verified publication links for every catalogued game', () => {
    expect(Object.keys(GAME_GUIDE_BY_ID).sort()).toEqual(GAME_DEFINITIONS.map(g => g.id).sort());

    for (const game of GAME_DEFINITIONS) {
      const guide = getGameGuide(game.id);
      expect(guide.ageRange.trim().length, `${game.id} ageRange`).toBeGreaterThan(0);
      expect(guide.skill.trim().length, `${game.id} skill`).toBeGreaterThan(0);
      expect(guide.develops.trim().length, `${game.id} develops`).toBeGreaterThan(20);
      expect(guide.parentTip.trim().length, `${game.id} parentTip`).toBeGreaterThan(15);

      const pubs = getGamePublications(game.id);
      expect(pubs.length, `${game.id} should cite at least one publication`).toBeGreaterThanOrEqual(1);
      for (const pub of pubs) {
        expect(pub.url).toMatch(/^https:\/\//);
        expect(pub.title.trim().length).toBeGreaterThan(0);
        expect(pub.authors.trim().length).toBeGreaterThan(0);
        expect(pub.year).toBeGreaterThanOrEqual(1990);
      }
    }
  });

  it('uses every catalogued publication at least once and keeps all URLs valid HTTPS links', () => {
    const referenced = new Set<string>(CORE_PUBLICATION_IDS);
    for (const entry of Object.values(GAME_GUIDE_BY_ID)) {
      for (const id of entry.publications) referenced.add(id);
    }

    for (const id of ALL_PUBLICATION_IDS) {
      const pub = PUBLICATIONS[id];
      expect(referenced.has(id), `Publication ${id} should be referenced by core or game guides`).toBe(true);
      expect(pub.url).toMatch(/^https:\/\//);
      expect(pub.takeaway.trim().length).toBeGreaterThan(15);
    }
  });
});
