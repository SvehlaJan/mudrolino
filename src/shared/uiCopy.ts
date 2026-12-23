/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Keyed UI copy for the home screen, game catalog, game shell and the
// newer parent cards. Every locale translates every key (uiCopy.verify.ts checks
// it). Other UI text uses Slovak-keyed `t()` from src/shared/i18n.ts.

const SK_COPY = {
  'home.title': 'Mudrolíno',
  'home.subtitle': 'Vyber si hru a poďme na to!',
  'home.companionGreet': 'Zamávaj medvedíkovi',

  'game.replayPrompt': 'Zopakovať zadanie',
  'game.companionReplay': 'Medvedík zopakuje zadanie',
  'game.promptSection': 'Zadanie',
  'game.replayingInstruction': 'Prehrávam zadanie…',
  'game.answerGroup': 'Možnosti odpovede',
  'game.playArea': 'Hracia plocha',
  'game.continue': 'Pokračovať',
  'game.playAgain': 'Hrať znova',
  'game.home': 'Domov',
  'game.retryError': 'Skúsiť znova',
  'game.progress': 'Postup v hre',
  'game.retryPrompt': 'Skús ešte raz',
  'game.piece.settledLabel': 'Uložené',
  'game.successTitle': 'Výborne!',
  'game.failureTitle': 'Nevadí, poďme ďalej',
  'game.completionTitle': 'Koniec hry',
  'game.taps': 'klepnutí',
  'game.paused': 'Hra je pozastavená.',
  'game.parentPause': 'Rodičovská prestávka',
  'game.unlock': 'Odomknúť',

  'game.retry.detail': 'Nevadí, počúvaj ešte raz.',
  'game.failure.detail': 'Správnu odpoveď si ukážeme spolu.',
  'game.error.title': 'Niečo sa nepodarilo.',
  'game.error.detail': 'Skúsime to ešte raz?',
  'game.error.emptyPool': 'Žiadne položky na hranie.',

  'category.literacy': 'Písmená a slová',
  'category.numeracy': 'Čísla a počítanie',
  'category.logic': 'Logika a myslenie',

  'game.alphabet.title': 'Čítaj písmenká',
  'game.alphabet.description': 'Spoznávaj písmenká hravou formou',

  'game.syllables.title': 'Čítaj slabiky',
  'game.syllables.description': 'Spájaj písmenká do slabík',

  'game.numbers.title': 'Čítaj čísla',
  'game.numbers.description': 'Počítaj s kamarátmi',

  'game.counting.title': 'Spočítaj predmety',
  'game.counting.description': 'Koľko jabĺčok vidíš?',

  'game.compare.title': 'Viac alebo Menej',
  'game.compare.description': 'Kde je viac predmetov?',
  'game.compare.instruction': 'Kde je viac?',

  'game.addition.title': 'Sčítaj',
  'game.addition.description': 'Koľko je to dokopy?',

  'game.words.title': 'Čítaj slová',
  'game.words.description': 'Prečítaj slovo a nájdi obrázok',

  'game.first-letter.title': 'Prvé písmenko',
  'game.first-letter.description': 'Počúvaj slovo a nájdi prvé písmenko',

  'game.assembly.title': 'Skladaj slabiky',
  'game.assembly.description': 'Poskladaj slovo zo slabík',

  'game.complete-syllable.title': 'Doplň slabiku',
  'game.complete-syllable.description': 'Vyber slabiku, ktorá chýba',

  'game.complete-letter.title': 'Doplň písmeno',
  'game.complete-letter.description': 'Doplň písmenko v slove',

  'game.patterns.title': 'Dokonči rad',
  'game.patterns.description': 'Nájdi obrázok, ktorý patrí ďalej',

  'game.odd-one-out.title': 'Čo nepatrí?',
  'game.odd-one-out.description': 'Nájdi obrázok, ktorý sa odlišuje',

  'game.matrices.title': 'Čo patrí do okienka?',
  'game.matrices.description': 'Doplň chýbajúci dielik v tabuľke',

  'game.maze.title': 'Bludisko',
  'game.maze.description': 'Nájdi cestu do cieľa',

  'game.mirror.title': 'Zrkadlo',
  'game.mirror.description': 'Doplň druhú polovicu obrázka',

  'game.code-path.title': 'Naviguj medvedíka',
  'game.code-path.description': 'Poskladaj postup šípok do cieľa',

  'game.rotation.title': 'Otoč diel',
  'game.rotation.description': 'Nájdi správne otočený tvar',

  'game.rule-switch.title': 'Zmeň pravidlo!',
  'game.rule-switch.description': 'Vyber rovnakú farbu alebo tvar podľa pravidla',

  'game.detective.title': 'Detektív',
  'game.detective.description': 'Nájdi toho, kto spĺňa všetky indície',

  'game.sequence.title': 'Zoraď postupnosť',
  'game.sequence.description': 'Ulož obrázky do správneho poradia',

  'parent.share.title': 'Odporučiť priateľom',
  'parent.share.description': 'Pošlite odkaz na Mudrolíno ďalším rodičom.',
  'parent.share.message': 'Mudrolíno – hravé učenie písmen, slabík, čísel a logiky pre predškolákov.',
  'parent.share.copied': 'Odkaz je skopírovaný. Vložte ho do správy.',
  'parent.share.manual': 'Skopírujte tento odkaz:',

  'parent.backup.title': 'Záloha',
  'parent.backup.description': 'Vlastné slová, pochvaly, nahrávky a nastavenia sú uložené iba v tomto zariadení. Uložte si zálohu a obnovte ju v novom telefóne či tablete.',
  'parent.backup.persisted': 'Prehliadač tieto údaje chráni pred automatickým vymazaním.',
  'parent.backup.notPersisted': 'Prehliadač môže údaje pri nedostatku miesta vymazať. Pridajte si aplikáciu na plochu a ukladajte si zálohu.',
  'parent.backup.export': 'Uložiť zálohu',
  'parent.backup.preparing': 'Pripravujem zálohu…',
  'parent.backup.saveFile': 'Odoslať alebo uložiť súbor zálohy',
  'parent.backup.exported': 'Záloha je uložená.',
  'parent.backup.exportFailed': 'Zálohu sa nepodarilo vytvoriť. Skúste to znova.',
  'parent.backup.import': 'Obnoviť zo zálohy',
  'parent.backup.fileLabel': 'Súbor zálohy',
  'parent.backup.summary': 'Záloha z {date}: nahrávky {recordings}, vlastné slová {words}, vlastné pochvaly {praises}.',
  'parent.backup.mergeHint': 'Údaje zo zálohy sa spoja s týmto zariadením. Ak je rovnaká položka na oboch miestach, zostane novšia.',
  'parent.backup.confirm': 'Obnoviť',
  'parent.backup.cancel': 'Zrušiť',
  'parent.backup.restoring': 'Obnovujem zálohu…',
  'parent.backup.restored': 'Záloha je obnovená.',
  'parent.backup.invalid': 'Tento súbor nie je záloha Mudrolína.',
  'parent.backup.restoreFailed': 'Zálohu sa nepodarilo obnoviť. Skúste to znova.',

  'parent.about.title': 'O aplikácii',
  'parent.about.version': 'Verzia',
  'parent.privacy.title': 'Súkromie',
  'parent.privacy.local': 'Nastavenia, vlastné slová a nahrávky zostávajú iba v tomto zariadení. Mikrofón sa používa len na nahrávanie vášho hlasu.',
  'parent.privacy.feedback': 'Spätná väzba sa posiela cez službu Web3Forms spolu s verziou aplikácie, typom prehliadača a veľkosťou obrazovky.',
  'parent.privacy.errors': 'Keď aplikácia narazí na chybu, odošle technické hlásenie bez osobných údajov (Sentry, servery v EÚ).',
  'parent.privacy.analytics': 'Návštevnosť meriame anonymne a bez cookies (Vercel Web Analytics).',
} as const;

export type UiCopyKey = keyof typeof SK_COPY;

// Czech DRAFT (2026-10-14): written without native review; the user reviews it.
const CS_COPY: Record<UiCopyKey, string> = {
  'home.title': 'Mudrolíno',
  'home.subtitle': 'Vyber si hru a jdeme na to!',
  'home.companionGreet': 'Zamávat medvídkovi',

  'game.replayPrompt': 'Zopakovat zadání',
  'game.companionReplay': 'Medvídek zopakuje zadání',
  'game.promptSection': 'Zadání',
  'game.replayingInstruction': 'Přehrávám zadání…',
  'game.answerGroup': 'Možnosti odpovědi',
  'game.playArea': 'Hrací plocha',
  'game.continue': 'Pokračovat',
  'game.playAgain': 'Hrát znovu',
  'game.home': 'Domů',
  'game.retryError': 'Zkusit znovu',
  'game.progress': 'Postup ve hře',
  'game.retryPrompt': 'Zkus to ještě jednou',
  'game.piece.settledLabel': 'Uloženo',
  'game.successTitle': 'Výborně!',
  'game.failureTitle': 'Nevadí, jdeme dál',
  'game.completionTitle': 'Konec hry',
  'game.taps': 'klepnutí',
  'game.paused': 'Hra je pozastavená.',
  'game.parentPause': 'Rodičovská přestávka',
  'game.unlock': 'Odemknout',

  'game.retry.detail': 'Nevadí, poslouchej ještě jednou.',
  'game.failure.detail': 'Správnou odpověď si ukážeme spolu.',
  'game.error.title': 'Něco se nepovedlo.',
  'game.error.detail': 'Zkusíme to ještě jednou?',
  'game.error.emptyPool': 'Žádné položky na hraní.',

  'category.literacy': 'Písmena a slova',
  'category.numeracy': 'Čísla a počítání',
  'category.logic': 'Logika a myšlení',

  'game.alphabet.title': 'Čti písmenka',
  'game.alphabet.description': 'Poznávej písmenka hravou formou',

  'game.syllables.title': 'Čti slabiky',
  'game.syllables.description': 'Spojuj písmenka do slabik',

  'game.numbers.title': 'Čti čísla',
  'game.numbers.description': 'Počítej s kamarády',

  'game.counting.title': 'Spočítej předměty',
  'game.counting.description': 'Kolik jablíček vidíš?',

  'game.compare.title': 'Víc nebo míň',
  'game.compare.description': 'Kde je víc předmětů?',
  'game.compare.instruction': 'Kde je více?',

  'game.addition.title': 'Sčítej',
  'game.addition.description': 'Kolik je to dohromady?',

  'game.words.title': 'Čti slova',
  'game.words.description': 'Přečti slovo a najdi obrázek',

  'game.first-letter.title': 'První písmenko',
  'game.first-letter.description': 'Poslouchej slovo a najdi první písmenko',

  'game.assembly.title': 'Skládej slabiky',
  'game.assembly.description': 'Poskládej slovo ze slabik',

  'game.complete-syllable.title': 'Doplň slabiku',
  'game.complete-syllable.description': 'Vyber slabiku, která chybí',

  'game.complete-letter.title': 'Doplň písmeno',
  'game.complete-letter.description': 'Doplň písmenko ve slově',

  'game.patterns.title': 'Dokonči řadu',
  'game.patterns.description': 'Najdi obrázek, který patří dál',

  'game.odd-one-out.title': 'Co nepatří?',
  'game.odd-one-out.description': 'Najdi obrázek, který se odlišuje',

  'game.matrices.title': 'Co patří do okénka?',
  'game.matrices.description': 'Doplň chybějící dílek v tabulce',

  'game.maze.title': 'Bludiště',
  'game.maze.description': 'Najdi cestu do cíle',

  'game.mirror.title': 'Zrcadlo',
  'game.mirror.description': 'Doplň druhou polovinu obrázku',

  'game.code-path.title': 'Naviguj medvídka',
  'game.code-path.description': 'Poskládej postup šipek do cíle',

  'game.rotation.title': 'Otoč díl',
  'game.rotation.description': 'Najdi správně otočený tvar',

  'game.rule-switch.title': 'Změň pravidlo!',
  'game.rule-switch.description': 'Vyber stejnou barvu nebo tvar podle pravidla',

  'game.detective.title': 'Detektiv',
  'game.detective.description': 'Najdi toho, kdo splňuje všechny stopy',

  'game.sequence.title': 'Seřaď posloupnost',
  'game.sequence.description': 'Ulož obrázky do správného pořadí',

  'parent.share.title': 'Doporučit přátelům',
  'parent.share.description': 'Pošlete odkaz na Mudrolíno dalším rodičům.',
  'parent.share.message': 'Mudrolíno – hravé učení písmen, slabik, čísel a logiky pro předškoláky.',
  'parent.share.copied': 'Odkaz je zkopírovaný. Vložte ho do zprávy.',
  'parent.share.manual': 'Zkopírujte tento odkaz:',

  'parent.backup.title': 'Záloha',
  'parent.backup.description': 'Vlastní slova, pochvaly, nahrávky a nastavení jsou uložené jen v tomto zařízení. Uložte si zálohu a obnovte ji v novém telefonu nebo tabletu.',
  'parent.backup.persisted': 'Prohlížeč tato data chrání před automatickým smazáním.',
  'parent.backup.notPersisted': 'Prohlížeč může data při nedostatku místa smazat. Přidejte si aplikaci na plochu a ukládejte si zálohu.',
  'parent.backup.export': 'Uložit zálohu',
  'parent.backup.preparing': 'Připravuji zálohu…',
  'parent.backup.saveFile': 'Odeslat nebo uložit soubor zálohy',
  'parent.backup.exported': 'Záloha je uložená.',
  'parent.backup.exportFailed': 'Zálohu se nepodařilo vytvořit. Zkuste to znovu.',
  'parent.backup.import': 'Obnovit ze zálohy',
  'parent.backup.fileLabel': 'Soubor zálohy',
  'parent.backup.summary': 'Záloha z {date}: nahrávky {recordings}, vlastní slova {words}, vlastní pochvaly {praises}.',
  'parent.backup.mergeHint': 'Data ze zálohy se spojí s tímto zařízením. Pokud je stejná položka na obou místech, zůstane novější.',
  'parent.backup.confirm': 'Obnovit',
  'parent.backup.cancel': 'Zrušit',
  'parent.backup.restoring': 'Obnovuji zálohu…',
  'parent.backup.restored': 'Záloha je obnovená.',
  'parent.backup.invalid': 'Tento soubor není záloha Mudrolína.',
  'parent.backup.restoreFailed': 'Zálohu se nepodařilo obnovit. Zkuste to znovu.',

  'parent.about.title': 'O aplikaci',
  'parent.about.version': 'Verze',
  'parent.privacy.title': 'Soukromí',
  'parent.privacy.local': 'Nastavení, vlastní slova a nahrávky zůstávají jen v tomto zařízení. Mikrofon se používá jen k nahrávání vašeho hlasu.',
  'parent.privacy.feedback': 'Zpětná vazba se posílá přes službu Web3Forms spolu s verzí aplikace, typem prohlížeče a velikostí obrazovky.',
  'parent.privacy.errors': 'Když aplikace narazí na chybu, odešle technické hlášení bez osobních údajů (Sentry, servery v EU).',
  'parent.privacy.analytics': 'Návštěvnost měříme anonymně a bez cookies (Vercel Web Analytics).',
};

const COPY_BY_LOCALE: Record<string, Partial<Record<UiCopyKey, string>>> = {
  sk: SK_COPY,
  cs: CS_COPY,
};

/** Returns the copy for `key` in `locale`, falling back to Slovak when the locale has no override. */
export function getUiCopy(locale: string, key: UiCopyKey): string {
  const localeCopy = COPY_BY_LOCALE[locale];
  return localeCopy?.[key] ?? SK_COPY[key];
}

/** Like `getUiCopy`, replacing `{name}` placeholders with the given values. */
export function formatUiCopy(locale: string, key: UiCopyKey, values: Record<string, string | number>): string {
  return getUiCopy(locale, key).replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
}
