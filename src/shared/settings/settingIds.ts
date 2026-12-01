export const SETTING_IDS = [
  'alphabetAccents',
  'alphabetGridSize',
  'syllablesGridSize',
  'numbersRange',
  'countingRange',
  'completeLetterMissingCount',
  'compareRange',
  'compareMode',
  'additionSumRange',
  'additionRepresentation',
  'patternsDifficulty',
  'oddOneOutDifficulty',
  'matricesDifficulty',
  'mazeDifficulty',
  'mirrorDifficulty',
  'codePathDifficulty',
  'rotationDifficulty',
] as const;

export type SettingId = typeof SETTING_IDS[number];
