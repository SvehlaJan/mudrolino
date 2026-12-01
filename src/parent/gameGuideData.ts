/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GameId } from '../shared/types';
import { msg } from '../shared/i18n';

export type PublicationId =
  | 'hirshPasek2015'
  | 'svpSk'
  | 'ehri2001'
  | 'caravolas2012'
  | 'zieglerGoswami2005'
  | 'share1995'
  | 'sarneckaCarey2008'
  | 'clementsSarama2008'
  | 'sieglerRamani2009'
  | 'halberda2008'
  | 'rittleJohnson2019'
  | 'papic2011'
  | 'richland2006'
  | 'uttal2013'
  | 'hawes2022'
  | 'frick2013'
  | 'zelazo2006'
  | 'diamondLing2016'
  | 'modyCarey2016'
  | 'bers2019';

export interface Publication {
  id: PublicationId;
  authors: string;
  year: number;
  title: string;
  venue: string;
  url: string;
  takeaway: string;
}

export interface GameGuideEntry {
  ageRange: string;
  skill: string;
  develops: string;
  parentTip: string;
  publications: readonly PublicationId[];
}

export const PUBLICATIONS: Record<PublicationId, Publication> = {
  hirshPasek2015: {
    id: 'hirshPasek2015',
    authors: 'Hirsh-Pasek, Zosh, Golinkoff, Gray, Robb & Kaufman',
    year: 2015,
    title: 'Putting Education in "Educational" Apps: Lessons From the Science of Learning',
    venue: 'Psychological Science in the Public Interest',
    url: 'https://doi.org/10.1177/1529100615569721',
    takeaway: msg('Definuje 4 piliere účinných detských aplikácií: aktívne myslenie, sústredenie bez rušivých prvkov, zmysluplnosť a spoločnú interakciu.'),
  },
  svpSk: {
    id: 'svpSk',
    authors: 'MŠVVaM SR',
    year: 2016,
    title: 'Štátny vzdelávací program pre predprimárne vzdelávanie v materských školách',
    venue: 'Ministerstvo školstva SR',
    url: 'https://www.minedu.sk/statny-vzdelavaci-program-pre-predprimarne-vzdelavanie-v-materskych-skolach/',
    takeaway: msg('Oficiálny slovenský kurikulárny rámec pre materské školy: Jazyk a komunikácia, Matematika a práca s informáciami (čísla, geometria, logika).'),
  },
  ehri2001: {
    id: 'ehri2001',
    authors: 'Ehri, Nunes, Willows, Schuster, Yaghoub-Zadeh & Shanahan',
    year: 2001,
    title: "Phonemic awareness instruction helps children learn to read: Evidence from the National Reading Panel's meta-analysis",
    venue: 'Reading Research Quarterly',
    url: 'https://doi.org/10.1598/RRQ.36.3.2',
    takeaway: msg('Metaanalýza potvrdzuje, že systematický tréning sluchového rozlišovania hlások a ich spájania s písmenami výrazne urýchľuje čítanie a písanie.'),
  },
  caravolas2012: {
    id: 'caravolas2012',
    authors: 'Caravolas, Lervåg, Mousikou, Mikulajová, Seidlová-Málková & Hulme',
    year: 2012,
    title: 'Common Patterns of Prediction of Literacy Development in Different Alphabetic Orthographies',
    venue: 'Psychological Science',
    url: 'https://doi.org/10.1177/0956797611434536',
    takeaway: msg('Medzinárodný výskum vrátane slovenských a českých detí ukázal, že poznanie písmen a fonematické uvedomovanie sú hlavné prediktory plynulého čítania.'),
  },
  zieglerGoswami2005: {
    id: 'zieglerGoswami2005',
    authors: 'Ziegler & Goswami',
    year: 2005,
    title: 'Reading Acquisition, Developmental Dyslexia, and Skilled Reading Across Languages: A Psycholinguistic Grain Size Theory',
    venue: 'Psychological Bulletin',
    url: 'https://doi.org/10.1037/0033-2909.131.1.3',
    takeaway: msg('Vysvetľuje, prečo v slovenčine a češtine (s pravidelným pravopisom) deti rýchlo zvládajú dekódovanie po hláskach a slabikách.'),
  },
  share1995: {
    id: 'share1995',
    authors: 'Share',
    year: 1995,
    title: 'Phonological recoding and self-teaching: sine qua non of reading acquisition',
    venue: 'Cognition',
    url: 'https://doi.org/10.1016/0010-0277(94)00645-2',
    takeaway: msg('Každé samostatne prečítané slovo slúži dieťaťu ako samoučenie, ktoré ukladá jeho presnú písanú podobu do dlhodobej pamäti.'),
  },
  sarneckaCarey2008: {
    id: 'sarneckaCarey2008',
    authors: 'Sarnecka & Carey',
    year: 2008,
    title: 'How counting represents number: What children must learn and when they learn it',
    venue: 'Cognition',
    url: 'https://doi.org/10.1016/j.cognition.2008.05.007',
    takeaway: msg('Popisuje, ako predškoláci postupne chápu kardinálny princíp — že posledné vyslovené číslo pri počítaní vyjadruje celý počet predmetov.'),
  },
  clementsSarama2008: {
    id: 'clementsSarama2008',
    authors: 'Clements & Sarama',
    year: 2008,
    title: 'Experimental Evaluation of the Effects of a Research-Based Preschool Mathematics Curriculum',
    venue: 'American Educational Research Journal',
    url: 'https://doi.org/10.3102/0002831207312908',
    takeaway: msg('Randomizovaná štúdia potvrdzuje silný prínos hravých predškolských aktivít rozvíjajúcich počítanie, sčítanie, porovnávanie a geometriu.'),
  },
  sieglerRamani2009: {
    id: 'sieglerRamani2009',
    authors: 'Siegler & Ramani',
    year: 2009,
    title: "Playing linear number board games—but not circular ones—improves low-income preschoolers' numerical understanding",
    venue: 'Journal of Educational Psychology',
    url: 'https://doi.org/10.1037/a0014239',
    takeaway: msg('Hry pracujúce s číselným radom a porovnávaním veľkosti čísel preukázateľne zlepšujú odhad, počítanie aj skoré sčítanie.'),
  },
  halberda2008: {
    id: 'halberda2008',
    authors: 'Halberda, Mazzocco & Feigenson',
    year: 2008,
    title: 'Individual differences in non-verbal number acuity correlate with maths achievement',
    venue: 'Nature',
    url: 'https://doi.org/10.1038/nature07246',
    takeaway: msg('Ukazuje úzke prepojenie medzi intuitívnym porovnávaním množstiev („kde je viac“) a neskorším úspechom v školskej matematike.'),
  },
  rittleJohnson2019: {
    id: 'rittleJohnson2019',
    authors: 'Rittle-Johnson, Zippert & Boice',
    year: 2019,
    title: 'The roles of patterning and spatial skills in early mathematics development',
    venue: 'Early Childhood Research Quarterly',
    url: 'https://doi.org/10.1016/j.ecresq.2018.03.006',
    takeaway: msg('Schopnosť rozpoznať a doplniť opakujúce sa vzory v predškolskom veku samostatne predpovedá matematické schopnosti aj nad rámec všeobecnej inteligencie.'),
  },
  papic2011: {
    id: 'papic2011',
    authors: 'Papic, Mulligan & Mitchelmore',
    year: 2011,
    title: "Assessing the Development of Preschoolers' Mathematical Patterning",
    venue: 'Journal for Research in Mathematics Education',
    url: 'https://doi.org/10.5951/jresematheduc.42.3.0237',
    takeaway: msg('Pochopenie „opakujúcej sa jednotky“ vo vzoroch vytvára základ pre neskoršie násobenie, delenie a algebrické myslenie.'),
  },
  richland2006: {
    id: 'richland2006',
    authors: 'Richland, Morrison & Holyoak',
    year: 2006,
    title: "Children's development of analogical reasoning: Insights from scene analogy problems",
    venue: 'Journal of Experimental Child Psychology',
    url: 'https://doi.org/10.1016/j.jecp.2006.02.002',
    takeaway: msg('Skúma, ako sa deti učia prehliadať povrchovú podobnosť a nachádzať hlbšie vzťahy a pravidlá medzi objektmi.'),
  },
  uttal2013: {
    id: 'uttal2013',
    authors: 'Uttal, Meadow, Tipton, Hand, Alden, Warren & Newcombe',
    year: 2013,
    title: 'The malleability of spatial skills: A meta-analysis of training studies',
    venue: 'Psychological Bulletin',
    url: 'https://doi.org/10.1037/a0028446',
    takeaway: msg('Rozsiahla metaanalýza dokazuje, že priestorová predstavivosť nie je vrodený dar — dá sa výrazne a trvalo trénovať už v detstve.'),
  },
  hawes2022: {
    id: 'hawes2022',
    authors: 'Hawes, Gilligan-Lee & Mix',
    year: 2022,
    title: 'Effects of spatial training on mathematics performance: A meta-analysis',
    venue: 'Developmental Psychology',
    url: 'https://doi.org/10.1037/dev0001281',
    takeaway: msg('Tréning priestorových zručností (symetria, otáčanie, orientácia v mriežke) má priamy pozitívny prenos do výsledkov v matematike.'),
  },
  frick2013: {
    id: 'frick2013',
    authors: 'Frick, Hansen & Newcombe',
    year: 2013,
    title: 'Development of mental rotation in 3- to 5-year-old children',
    venue: 'Cognitive Development',
    url: 'https://doi.org/10.1016/j.cogdev.2013.06.002',
    takeaway: msg('Mapuje prudký rozvoj mentálneho otáčania tvarov medzi 3. a 5. rokom života, keď sa deti učia predstaviť si otočený dielik v hlave.'),
  },
  zelazo2006: {
    id: 'zelazo2006',
    authors: 'Zelazo',
    year: 2006,
    title: 'The Dimensional Change Card Sort (DCCS): a method of assessing executive function in children',
    venue: 'Nature Protocols',
    url: 'https://doi.org/10.1038/nprot.2006.46',
    takeaway: msg('Klasický protokol prepínania pravidiel (farba vs. tvar), ktorý presne zachytáva dozrievanie kognitívnej flexibility a sebakontroly u detí.'),
  },
  diamondLing2016: {
    id: 'diamondLing2016',
    authors: 'Diamond & Ling',
    year: 2016,
    title: 'Conclusions about interventions, programs, and approaches for improving executive functions that appear justified and those that, despite much hype, do not',
    venue: 'Developmental Cognitive Neuroscience',
    url: 'https://doi.org/10.1016/j.dcn.2015.11.005',
    takeaway: msg('Zdôrazňuje, že exekutívne funkcie sa najlepšie rozvíjajú v pokojnom prostredí bez stresu a s postupne rastúcou výzvou.'),
  },
  modyCarey2016: {
    id: 'modyCarey2016',
    authors: 'Mody & Carey',
    year: 2016,
    title: 'The emergence of reasoning by the disjunctive syllogism in early childhood',
    venue: 'Cognition',
    url: 'https://doi.org/10.1016/j.cognition.2016.05.012',
    takeaway: msg('Ukazuje, ako u 3 až 5-ročných detí vzniká schopnosť deduktívneho vylučovania („ak to nie je A, musí to byť B“).'),
  },
  bers2019: {
    id: 'bers2019',
    authors: 'Bers',
    year: 2019,
    title: 'Coding as another language: a pedagogical approach for teaching computer science in early childhood',
    venue: 'Journal of Computers in Education',
    url: 'https://doi.org/10.1007/s40692-019-00147-3',
    takeaway: msg('Ukazuje, že jednoduché skladanie krokov a hľadanie chýb v postupe učí predškolákov plánovaniu, postupnosti aj vytrvalosti.'),
  },
};

export const CORE_PUBLICATION_IDS: readonly PublicationId[] = ['hirshPasek2015', 'svpSk'];

export const ALL_PUBLICATION_IDS: readonly PublicationId[] = Object.keys(PUBLICATIONS) as PublicationId[];

export const GAME_GUIDE_BY_ID: Record<GameId, GameGuideEntry> = {
  ALPHABET: {
    ageRange: msg('3–5 r.'),
    skill: msg('Spájanie písmen s ich zvukom'),
    develops: msg('Dieťa si spája vizuálny tvar písmena s jeho hláskou, čo je prvý kľúčový krok k samostatnému čítaniu. Možnosť zapnúť mäkčene a dĺžne umožňuje postupne prejsť od základnej abecedy k celej slovenčine alebo češtine.'),
    parentTip: msg('Vyslovujte hlásky čisto a krátko (napr. „m“, nie „em“) a hľadajte rovnaké písmenká aj na nápisoch v knižkách či na ulici.'),
    publications: ['caravolas2012', 'ehri2001'],
  },
  SYLLABLES: {
    ageRange: msg('4–6 r.'),
    skill: msg('Spájanie hlások do otvorených slabík'),
    develops: msg('Trénuje plynulé spájanie spoluhlásky a samohlásky do jedného celku (MA, PO, LU). Práve zvládnutie slabík je v slovenčine a češtine najdôležitejším mostom od jednotlivých písmen k čítaniu slov.'),
    parentTip: msg('Nechajte dieťa slabiku najskôr nahlas vysloviť spolu s vami — ako keby ju spievalo bez prerušenia medzi hláskami.'),
    publications: ['zieglerGoswami2005', 'caravolas2012'],
  },
  WORDS: {
    ageRange: msg('5–7 r.'),
    skill: msg('Čítanie krátkych slov s porozumením'),
    develops: msg('Dieťa prečíta napísané slovo a priradí ho k správnemu obrázku. Tým si overí, že slovo nielen mechanicky prečítalo, ale porozumelo aj jeho významu, a ukladá si jeho podobu do pamäti.'),
    parentTip: msg('V sekcii Vlastný obsah môžete pridať mená členov rodiny alebo obľúbené hračky — známe slová motivujú deti najviac.'),
    publications: ['share1995', 'zieglerGoswami2005'],
  },
  FIRST_LETTER: {
    ageRange: msg('4–6 r.'),
    skill: msg('Sluchová analýza začiatočnej hlásky'),
    develops: msg('Rozvíja fonematické uvedomovanie: dieťa musí z počutého slova „oddeliť“ úplne prvú hlásku a priradiť k nej správne písmeno. Ide o jednu z najsilnejších zručností predpovedajúcich úspešný štart v 1. ročníku.'),
    parentTip: msg('Pri váhaní jemne natiahnite prvú hlásku slova (napr. „ssss-lnko“) a zahrajte sa túto hru aj počas cesty autom.'),
    publications: ['ehri2001', 'caravolas2012'],
  },
  ASSEMBLY: {
    ageRange: msg('5–7 r.'),
    skill: msg('Skladanie slov zo slabík'),
    develops: msg('Dieťa rozkladá počuté slovo na slabiky a aktívne ich skladá v správnom poradí. Trénuje tak sluchovú syntézu, pracovnú pamäť aj základ písania slov.'),
    parentTip: msg('Skúste si spolu vytlieskať slabiky slova na rukách (MA-MA, A-U-TO) ešte predtým, než dieťa potiahne prvú kartičku.'),
    publications: ['zieglerGoswami2005', 'ehri2001'],
  },
  COMPLETE_SYLLABLE: {
    ageRange: msg('5–7 r.'),
    skill: msg('Dopĺňanie chýbajúcej slabiky v slove'),
    develops: msg('Posilňuje presné vnímanie štruktúry slova. Dieťa musí porovnať počuté celé slovo s viditeľnou časťou na obrazovke a doplniť chýbajúcu slabiku na správnom mieste.'),
    parentTip: msg('Pýtajte sa dieťaťa, aký kúsok slova mu ešte chýba — pomáha to vedome počúvať začiatok, stred aj koniec slova.'),
    publications: ['share1995', 'zieglerGoswami2005'],
  },
  COMPLETE_LETTER: {
    ageRange: msg('5–7 r.'),
    skill: msg('Dopĺňanie chýbajúcich písmen a pravopis'),
    develops: msg('Rozvíja detailnú hláskovú analýzu a presnú prácu s poradím písmen v slove. Vyššia náročnosť s viacerými chýbajúcimi písmenami pripravuje dieťa na samostatné písanie.'),
    parentTip: msg('Nechajte dieťa slovo pomaly po hláskach vysloviť a prstom ukázať, na ktorom mieste chýbajúce písmenko znie.'),
    publications: ['ehri2001', 'share1995'],
  },
  NUMBERS: {
    ageRange: msg('3–5 r.'),
    skill: msg('Rozpoznávanie číslic a číselných symbolov'),
    develops: msg('Dieťa si prepája názov čísla s jeho písanou číslicou. Rýchle a isté poznanie číslic je základným kameňom pre prácu s číselnou osou, porovnávanie aj neskoršie počítanie.'),
    parentTip: msg('Začnite menším rozsahom (1–5 alebo 1–10) a čísla spájajte s reálnym životom — poschodia vo výťahu či čísla domov.'),
    publications: ['sieglerRamani2009', 'clementsSarama2008'],
  },
  COUNTING_ITEMS: {
    ageRange: msg('3–6 r.'),
    skill: msg('Počítanie predmetov a kardinálny princíp'),
    develops: msg('Hra učí deti počítať po jednom (vzťah 1 ku 1) a pochopiť kardinálny princíp — že posledné povedané číslo určuje celkový počet všetkých obrázkov na ploche.'),
    parentTip: msg('Povzbuďte dieťa, aby si pri počítaní na obrázky prstom ťukalo jeden po druhom, a na konci sa spýtajte: „Tak koľko ich je spolu?“'),
    publications: ['sarneckaCarey2008', 'clementsSarama2008'],
  },
  COMPARE_QUANTITIES: {
    ageRange: msg('3–6 r.'),
    skill: msg('Porovnávanie množstiev (viac / menej)'),
    develops: msg('Posilňuje intuitívny zmysel pre množstvo a vzťah medzi veľkosťou skupiny a číslom. Schopnosť porovnať, kde je viac a kde menej, úzko súvisí s neskorším pochopením nerovností a odčítania.'),
    parentTip: msg('Po správnej odpovedi sa niekedy opýtajte aj o koľko je na jednej strane viac — nenásilne tak pripravíte pôdu pre odčítanie.'),
    publications: ['halberda2008', 'sieglerRamani2009'],
  },
  ADDITION: {
    ageRange: msg('4–7 r.'),
    skill: msg('Názorné sčítanie dvoch skupín'),
    develops: msg('Vizuálne spojenie dvoch skupín predmetov pomáha dieťaťu pochopiť sčítanie ako reálne zlúčenie množstiev, nie len pamäťové učenie príkladov. Postupne môže prejsť od počítania obrázkov k čistým číslam.'),
    parentTip: msg('Pri menších deťoch nechajte zapnuté obrázky a skúste stratégiu „od väčšieho čísla dopočítame zvyšok“.'),
    publications: ['clementsSarama2008', 'sieglerRamani2009'],
  },
  PATTERNS: {
    ageRange: msg('3–7 r.'),
    skill: msg('Rozpoznávanie a dopĺňanie vzorov'),
    develops: msg('Dieťa hľadá pravidlo opakovania (ABAB, AABB, ABC) a na najvyššej úrovni prenáša rovnakú štruktúru na iné obrázky či rastúce rady. Výskumy ukazujú, že práca so vzormi je jedným z najsilnejších prediktorov školskej matematiky.'),
    parentTip: msg('Čítajte vzor nahlas rytmicky (napr. „modrá, žltá, modrá, žltá… čo príde teraz?“) — rytmus pomáha objaviť opakujúcu sa jednotku.'),
    publications: ['rittleJohnson2019', 'papic2011'],
  },
  ODD_ONE_OUT: {
    ageRange: msg('3–7 r.'),
    skill: msg('Triedenie, kategorizácia a hľadanie spoločného znaku'),
    develops: msg('Učí dieťa porovnávať objekty, objavovať skrytú spoločnú vlastnosť troch obrázkov (kategória, tvar, farba, počet) a logicky odôvodniť, prečo štvrtý do skupiny nepatrí.'),
    parentTip: msg('Spýtajte sa dieťaťa: „Prečo sem tento nepatrí?“ — slovné zdôvodnenie rozvíja myslenie rovnako silno ako samotný výber.'),
    publications: ['richland2006', 'svpSk'],
  },
  MATRICES: {
    ageRange: msg('4–7 r.'),
    skill: msg('Vzťahové a analogické myslenie v mriežke'),
    develops: msg('Dieťa sleduje súčasne dve pravidlá — po riadkoch aj po stĺpcoch — a dopĺňa chýbajúci dielik. Tento typ úloh rozvíja fluidné logické uvažovanie a schopnosť vidieť vzťahy medzi vlastnosťami.'),
    parentTip: msg('Ukážte prstom najskôr na prvý riadok („čo sa tu zmenilo?“) a potom prejdite na riadok s otáznikom.'),
    publications: ['richland2006', 'rittleJohnson2019'],
  },
  MAZE: {
    ageRange: msg('3–7 r.'),
    skill: msg('Priestorová orientácia a plánovanie trasy'),
    develops: msg('Rozvíja vizuálno-priestorové plánovanie, predvídanie slepých uličiek a koordináciu oko-ruka pri ťahaní po chodbe. Na ťažšej úrovni s kľúčom a bránou trénuje aj dvojstupňové plánovanie podcieľa.'),
    parentTip: msg('Povzbuďte dieťa, aby si cestu najprv prezrelo očami ešte pred prvým ťahom, a na ťažkej úrovni pripomeňte, že treba najskôr vziať kľúč.'),
    publications: ['uttal2013', 'hawes2022'],
  },
  MIRROR: {
    ageRange: msg('4–7 r.'),
    skill: msg('Osová súmernosť a priestorová predstavivosť'),
    develops: msg('Dieťa dopĺňa zrkadlový obraz podľa stredovej osi, čím si buduje presné vnímanie ľavej a pravej strany, symetrie a súradníc v mriežke — kľúčových základov geometrie.'),
    parentTip: msg('Pripomeňte dieťaťu: „Čo je blízko žltej čiary naľavo, musí byť blízko čiary aj napravo.“'),
    publications: ['hawes2022', 'uttal2013'],
  },
  CODE_PATH: {
    ageRange: msg('4–7 r.'),
    skill: msg('Algoritmické myslenie, plánovanie a ladenie chýb'),
    develops: msg('Dieťa skladá celú postupnosť krokov vopred, spustí ju a sleduje, ako medvedík príkazy vykoná. Ak narazí na prekážku, zvýrazní sa presný chybný krok — dieťa sa tak hravou formou učí hľadať a opravovať chyby (debugging).'),
    parentTip: msg('Pri náraze nechajte dieťa opraviť len pokazenú časť postupu namiesto vymazania všetkého — presne tak pracujú aj ozajstní programátori.'),
    publications: ['bers2019', 'hawes2022'],
  },
  ROTATION: {
    ageRange: msg('4–7 r.'),
    skill: msg('Mentálna rotácia tvarov v priestore'),
    develops: msg('Dieťa si musí v hlave predstaviť, ako bude dielik vyzerať po otočení, a vybrať tvar, ktorý presne zapadne do výrezu (bez zrkadlového prevrátenia). Mentálna rotácia patrí medzi najúčinnejšie priestorové cvičenia s prenosom do matematiky.'),
    parentTip: msg('Ak dieťa váha, pokojne si spolu ukážte rukou vo vzduchu, ako by ste dielik otočili, aby sadol do otvoru.'),
    publications: ['frick2013', 'hawes2022'],
  },
  RULE_SWITCH: {
    ageRange: msg('3–7 r.'),
    skill: msg('Kognitívna flexibilita a prepínanie pravidiel'),
    develops: msg('Inšpirované známou úlohou DCCS: dieťa triedi raz podľa farby a vzápätí musí potlačiť starý zvyk a prepnúť na tvar. Trénuje tak exekutívne funkcie — pozornosť, sebakontrolu a pružné prispôsobenie sa novej situácii.'),
    parentTip: msg('Keď sa pravidlo zmení, na sekundu spomaľte a zopakujte si nahlas nové pravidlo („teraz pozeráme na tvar!“).'),
    publications: ['zelazo2006', 'diamondLing2016'],
  },
  DETECTIVE: {
    ageRange: msg('3–7 r.'),
    skill: msg('Deduktívne vylučovanie a práca so záporom'),
    develops: msg('Dieťa kombinuje viac indícií naraz vrátane záporných („nemá klobúk“, „nie je zelený“) a postupným vylučovaním nájde jediného správneho kamaráta. Rozvíja tak presné logické uvažovanie a pozornosť k detailom.'),
    parentTip: msg('Prechádzajte indície jednu po druhej a spolu prstom vyraďujte obrázky, ktoré podmienku nespĺňajú.'),
    publications: ['modyCarey2016', 'svpSk'],
  },
  SEQUENCE: {
    ageRange: msg('3–7 r.'),
    skill: msg('Usporiadanie podľa veľkosti a časovej postupnosti'),
    develops: msg('Prepája seriáciu (zoradenie od najmenšieho po najväčší) s chápaním príčiny a následku v krátkych obrázkových príbehoch. Učí dieťa vnímať poradie, postupnosť a štruktúru deja.'),
    parentTip: msg('Pri obrázkovom príbehu poproste dieťa, aby na záver krátko vyrozprávalo, čo sa stalo najskôr, potom a nakoniec.'),
    publications: ['clementsSarama2008', 'bers2019'],
  },
};

export function getGameGuide(gameId: GameId): GameGuideEntry {
  return GAME_GUIDE_BY_ID[gameId];
}

export function getGamePublications(gameId: GameId): Publication[] {
  return GAME_GUIDE_BY_ID[gameId].publications.map(id => PUBLICATIONS[id]);
}
