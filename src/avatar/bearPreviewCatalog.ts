import type { CompanionClipName } from './companionCelebration';

export type AvatarPreviewMode = 'agent' | 'redirect-home' | 'redirect-model' | 'catalog' | 'bear';
export type BearPreviewView = 'front' | 'three-quarter' | 'side' | 'back';
export type BearPreviewCategory = 'all' | 'new-v10' | 'props' | 'celebration' | 'games' | 'living';
export type BearClipGroup = 'celebration' | 'games' | 'living';

export interface BearClipMeta {
  name: CompanionClipName;
  title: string;
  group: BearClipGroup;
  isNewV10?: boolean;
  propLabel?: string;
  usage: string;
}

const CATALOG_QUERY_KEYS = [
  'asset',
  'item',
  'collection',
  'q',
  'category',
  'base',
  'format',
  'status',
  'history',
] as const;

/** Resolves which `/avatar-preview` surface should render while preserving `?agent=1` and human-catalog links. */
export function resolveAvatarPreviewMode(params: URLSearchParams, isDev: boolean): AvatarPreviewMode {
  if (params.get('agent') === '1') return 'agent';
  if (!isDev) return 'redirect-home';
  if (params.has('model')) return 'redirect-model';
  const view = params.get('view');
  const tab = params.get('tab');
  if (
    view === 'catalog' ||
    view === 'modular' ||
    tab === 'catalog' ||
    CATALOG_QUERY_KEYS.some((key) => params.has(key))
  ) {
    return 'catalog';
  }
  return 'bear';
}

export const BEAR_PREVIEW_VIEWS: readonly { id: BearPreviewView; label: string }[] = [
  { id: 'front', label: 'Spredu' },
  { id: 'three-quarter', label: '3/4' },
  { id: 'side', label: 'Zboku' },
  { id: 'back', label: 'Zozadu' },
];

/** Normalizes the `?view=` query parameter to a supported Bear Studio camera angle. */
export function resolveBearPreviewView(raw: string | null): BearPreviewView {
  if (raw === 'three-quarter' || raw === 'side' || raw === 'back') return raw;
  return 'front';
}

export const BEAR_PREVIEW_CATEGORIES: readonly { id: BearPreviewCategory; label: string }[] = [
  { id: 'all', label: 'Všetky' },
  { id: 'new-v10', label: 'Nové v10' },
  { id: 'props', label: 'Rekvizity' },
  { id: 'celebration', label: 'Oslavy' },
  { id: 'games', label: 'Hry a pomoc' },
  { id: 'living', label: 'Živý' },
];

export const BEAR_PREVIEW_CLIPS: readonly BearClipMeta[] = [
  {
    name: 'celebrate',
    title: 'Oslava úspechu',
    group: 'celebration',
    usage: 'Predvolená radosť po vyriešenom kole v každej minihre.',
  },
  {
    name: 'perfect_crown',
    title: 'Kráľovská korunka',
    group: 'celebration',
    isNewV10: true,
    propLabel: 'Korunka',
    usage: 'Záverečná odmena pri 100 % úspešnosti na konci celej hry.',
  },
  {
    name: 'happy_spin',
    title: 'Radostná otočka',
    group: 'celebration',
    isNewV10: true,
    usage: 'Rotujúca radosť po správnej odpovedi aj klepnutí na Domove.',
  },
  {
    name: 'high_five',
    title: 'Ťapnutie',
    group: 'celebration',
    isNewV10: true,
    usage: 'Rýchle povzbudivé ťapnutie po kole a pri interakcii na Domove.',
  },
  {
    name: 'finale',
    title: 'Veľké finále',
    group: 'celebration',
    usage: 'Slávnostné ukončenie hry po odohraní všetkých kôl.',
  },
  {
    name: 'wave',
    title: 'Zamávanie',
    group: 'celebration',
    usage: 'Uvítanie na Domovskej obrazovke a priateľská oslava kola.',
  },
  {
    name: 'clap',
    title: 'Potlesk',
    group: 'celebration',
    usage: 'Ocenenie správneho riešenia a reakcia na dotyk na Domove.',
  },
  {
    name: 'jump',
    title: 'Radostný skok',
    group: 'celebration',
    usage: 'Oslava kola aj parabolický preskok medvedíka medzi obrazovkami.',
  },
  {
    name: 'flex',
    title: 'Superhrdina',
    group: 'celebration',
    propLabel: 'Maska',
    usage: 'Hrdinská póza s tvarovanou maskou pri oslavách kola.',
  },
  {
    name: 'bow',
    title: 'Úklon s klobúkom',
    group: 'celebration',
    propLabel: 'Klobúk',
    usage: 'Slávnostné poďakovanie s nadvihnutým klobúkom priamo na hlave.',
  },
  {
    name: 'march',
    title: 'Víťazný pochod',
    group: 'celebration',
    propLabel: 'Zástavka',
    usage: 'Veselý pochod s kompaktnou 42 cm zástavkou po úspešnom kole.',
  },
  {
    name: 'wiggle',
    title: 'Tanec s marakasami',
    group: 'celebration',
    propLabel: 'Marakasy',
    usage: 'Hudobný tanec so vzpriamenými marakasami v oboch dlaniach.',
  },
  {
    name: 'listen',
    title: 'Pozorne počúva',
    group: 'games',
    usage: 'Spúšťa sa pri opakovaní zadania v hornej lište hier.',
  },
  {
    name: 'talk_explain',
    title: 'Vysvetľuje úlohu',
    group: 'games',
    usage: 'Sprievodca zadaním v jazykových hrách (Slabiky, Slová, Skladanie, Prvé písmeno).',
  },
  {
    name: 'count_one_two_three',
    title: 'Počíta 1–2–3',
    group: 'games',
    usage: 'Rytmické odpočítavanie pre číselné hry (Čísla, Spočítaj predmety, Sčítanie).',
  },
  {
    name: 'compare_tilt',
    title: 'Porovnáva strany',
    group: 'games',
    isNewV10: true,
    usage: 'Váhavé nakláňanie hlavy a pliec v hre Porovnaj množstvá.',
  },
  {
    name: 'navigate_step',
    title: 'Ukazuje krok trasy',
    group: 'games',
    isNewV10: true,
    usage: 'Kroková orientácia v hrách Bludisko, Zrkadlo a Naviguj medvedíka.',
  },
  {
    name: 'rule_surprise',
    title: 'Prekvapenie pri zmene pravidla',
    group: 'games',
    isNewV10: true,
    usage: 'Reakcia údivu pri prepnutí pravidla v hre Zmeň pravidlo!.',
  },
  {
    name: 'sort_sequence',
    title: 'Ukladá poradie',
    group: 'games',
    isNewV10: true,
    usage: 'Plynulé prenášanie prvkov do radu v hrách Postupnosť a Dokonči rad.',
  },
  {
    name: 'search',
    title: 'Hľadá s lupou',
    group: 'games',
    propLabel: 'Lupa',
    usage: 'Pátranie v hrách (Detektív, Čo nepatrí, Matice, Rotácie) a pri neaktivite.',
  },
  {
    name: 'think',
    title: 'Premýšľa',
    group: 'games',
    propLabel: 'Žiarovka',
    usage: 'Rozmýšľanie so žiarovkou pri hľadaní riešenia alebo nápovede.',
  },
  {
    name: 'point_down',
    title: 'Ukazuje dolu na voľby',
    group: 'games',
    usage: 'Upriamenie pozornosti na hraciu plochu pri klepnutí alebo neaktivite.',
  },
  {
    name: 'hint_spotlight',
    title: 'Posvieti na nápovedu',
    group: 'games',
    isNewV10: true,
    usage: 'Vizuálna pomoc po 3. neúspešnom pokuse v kole.',
  },
  {
    name: 'mini_nod',
    title: 'Povzbudivé prikývnutie',
    group: 'games',
    isNewV10: true,
    usage: 'Mikro-spätná väzba po každom správne umiestnenom diele či bunke.',
  },
  {
    name: 'encourage',
    title: 'Povzbudenie päsťami',
    group: 'games',
    usage: 'Podporná reakcia pri 2. nesprávnom pokuse v rade.',
  },
  {
    name: 'gentle_try_again',
    title: 'Jemne skús znova',
    group: 'games',
    usage: 'Láskavé povzbudenie po 1. omyle v kole bez straty chuti hrať.',
  },
  {
    name: 'shrug',
    title: 'Pokrčenie plecami',
    group: 'games',
    usage: 'Pokojná reakcia pri ďalších skúšobných pokusoch v kole.',
  },
  {
    name: 'warm_hug',
    title: 'Vrúcne objatie',
    group: 'games',
    isNewV10: true,
    usage: 'Empatické objatie na záver hry pri nulovom skóre na povzbudenie.',
  },
  {
    name: 'idle_breathe',
    title: 'Pokojné dýchanie',
    group: 'living',
    usage: 'Stály živý stav medzi akciami na Domove, pri zadaní aj na vyhodnotení.',
  },
  {
    name: 'idle',
    title: 'Stoj s dýchaním',
    group: 'living',
    usage: 'Základná vyvážená postojová slučka medvedíka.',
  },
  {
    name: 'walk',
    title: 'Plynulá chôdza',
    group: 'living',
    usage: 'Kolísavá chôdza pri presune medvedíka a v ukážke chôdze.',
  },
  {
    name: 'peekaboo',
    title: 'Kukučka',
    group: 'living',
    usage: 'Hravá schovávačka očí po klepnutí na medvedíka na Domove.',
  },
  {
    name: 'tickle_giggle',
    title: 'Šteklivý chichot',
    group: 'living',
    isNewV10: true,
    usage: 'Roztopašné chichotanie pri klepnutí na bruško na Domovskej obrazovke.',
  },
  {
    name: 'stretch',
    title: 'Natiahnutie',
    group: 'living',
    usage: 'Uvoľňujúce pretiahnutie na Domove a medzi hrami.',
  },
  {
    name: 'sleepy_yawn',
    title: 'Ospalé zívnutie',
    group: 'living',
    usage: 'Jemné poobzeranie a zívnutie po 24 sekundách neaktivity v kole.',
  },
];

/** Filters the 35 Bear clips by studio category pill and free-text query across Slovak/English fields. */
export function filterBearPreviewClips(category: BearPreviewCategory, query = ''): readonly BearClipMeta[] {
  const normalized = query.trim().toLocaleLowerCase('sk');
  return BEAR_PREVIEW_CLIPS.filter((clip) => {
    if (category === 'new-v10' && !clip.isNewV10) return false;
    if (category === 'props' && !clip.propLabel) return false;
    if ((category === 'celebration' || category === 'games' || category === 'living') && clip.group !== category) {
      return false;
    }
    if (!normalized) return true;
    const haystack = [clip.name, clip.title, clip.propLabel ?? '', clip.usage]
      .join(' ')
      .toLocaleLowerCase('sk');
    return haystack.includes(normalized);
  });
}
