/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BookOpen, ChevronDown, ExternalLink, Lightbulb } from 'lucide-react';
import type { GameId } from '../shared/types';
import { useT } from '../shared/hooks/useT';
import { cn, uiTokens } from '../shared/ui';
import {
  ALL_PUBLICATION_IDS,
  CORE_PUBLICATION_IDS,
  PUBLICATIONS,
  getGameGuide,
  getGamePublications,
  type Publication,
} from './gameGuideData';

function PublicationListItem({ publication }: { publication: Publication }) {
  const t = useT();
  return (
    <li className="rounded-2xl border border-border-subtle/70 bg-bg-light/55 p-3.5">
      <a
        href={publication.url}
        target="_blank"
        rel="noopener noreferrer"
        className="group inline-flex items-start gap-1.5 text-sm font-bold leading-snug text-focus underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus sm:text-base"
      >
        <span>{publication.title}</span>
        <ExternalLink size={15} className="mt-0.5 shrink-0 opacity-80 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </a>
      <p className="mt-1 text-xs font-semibold text-text-muted sm:text-sm">
        {publication.authors} ({publication.year}) · {publication.venue}
      </p>
      <p className="mt-1.5 text-xs font-medium leading-relaxed text-text-main/90 sm:text-sm">
        {t(publication.takeaway)}
      </p>
    </li>
  );
}

/**
 * Pedagogical explanation, parent tip, and verified research references for one game,
 * rendered directly below the game's settings on /settings/games/:gameId.
 */
export function GameGuideSection({ gameId }: { gameId: GameId }) {
  const t = useT();
  const guide = getGameGuide(gameId);
  const publications = getGamePublications(gameId);

  return (
    <section
      aria-labelledby="game-guide-heading"
      data-testid="game-guide-section"
      className={cn(uiTokens.card, 'space-y-4')}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-blue/25 text-text-main">
            <BookOpen size={20} aria-hidden="true" />
          </div>
          <h2 id="game-guide-heading" className="text-lg font-extrabold text-text-main sm:text-xl">
            {t('O hre a ako rozvíja dieťa')}
          </h2>
        </div>
        <span className="inline-flex items-center rounded-full bg-selected-surface px-3 py-1 text-xs font-extrabold text-focus sm:text-sm">
          {t('Odporúčaný vek: {age}', { age: t(guide.ageRange) })}
        </span>
      </div>

      <div className="space-y-2">
        <p className="text-base font-bold text-text-main">{t(guide.skill)}</p>
        <p className="text-sm font-medium leading-relaxed text-text-muted sm:text-base">{t(guide.develops)}</p>
      </div>

      <div className="rounded-2xl bg-accent-blue/12 p-3.5 sm:p-4">
        <div className="flex items-center gap-2 text-sm font-extrabold text-text-main">
          <Lightbulb size={18} className="shrink-0 text-amber-600" aria-hidden="true" />
          <span>{t('Tip pre rodiča')}</span>
        </div>
        <p className="mt-1.5 text-sm font-medium leading-relaxed text-text-main/90">{t(guide.parentTip)}</p>
      </div>

      <div className="space-y-2.5">
        <h3 className="text-sm font-extrabold uppercase tracking-wide text-text-muted">
          {t('Odborné zdroje a publikácie')}
        </h3>
        <ul className="space-y-2.5">
          {publications.map(pub => (
            <PublicationListItem key={pub.id} publication={pub} />
          ))}
        </ul>
      </div>
    </section>
  );
}

/**
 * Collapsible overarching learning principles + complete verified bibliography
 * displayed on /settings/games.
 */
export function MethodologyOverviewSection() {
  const t = useT();
  const corePublications = CORE_PUBLICATION_IDS.map(id => PUBLICATIONS[id]);
  const allPublications = ALL_PUBLICATION_IDS.map(id => PUBLICATIONS[id]);

  return (
    <details
      data-testid="parent-methodology-details"
      className={cn(uiTokens.card, 'group')}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus [&::-webkit-details-marker]:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent-blue/25 text-text-main">
            <BookOpen size={20} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="block text-base font-extrabold leading-tight text-text-main sm:text-lg">
              {t('Ako Mudrolíno učí a zoznam publikácií')}
            </span>
            <span className="mt-0.5 block text-xs font-medium text-text-muted sm:text-sm">
              {t('Pedagogické princípy, ŠVP a {count} overených vedeckých zdrojov', { count: allPublications.length })}
            </span>
          </div>
        </div>
        <ChevronDown
          size={22}
          className="shrink-0 text-text-muted transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>

      <div className="mt-4 space-y-4 border-t border-border-subtle/70 pt-4">
        <div className="space-y-2 text-sm font-medium leading-relaxed text-text-muted sm:text-base">
          <p>
            {t('Všetky hry v Mudrolíne vychádzajú z poznatkov vývinovej psychológie a pedagogiky: dieťa sa učí aktívnym skúšaním bez časového stresu, trestov a rušivých efektov.')}
          </p>
          <p>
            {t('Pri logických úlohách má dieťa najskôr dva samostatné pokusy a jemná vizuálna nápoveda sa zapne až po tretej chybe, aby malo priestor pravidlo objaviť samo.')}
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-text-muted sm:text-sm">
            {t('Hlavné metodické východiská')}
          </h3>
          <ul className="space-y-2.5">
            {corePublications.map(pub => (
              <PublicationListItem key={pub.id} publication={pub} />
            ))}
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-text-muted sm:text-sm">
            {t('Všetky citované publikácie ({count})', { count: allPublications.length })}
          </h3>
          <ul className="space-y-2.5">
            {allPublications.map(pub => (
              <PublicationListItem key={pub.id} publication={pub} />
            ))}
          </ul>
        </div>
      </div>
    </details>
  );
}
