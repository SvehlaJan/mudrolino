/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import type { GameId } from '../types';
import { cn } from '../ui';

/**
 * Schematic mini-SVG preview depicting each game visually, shared between
 * `/settings/games` and the printable worksheet game picker.
 */
export function GameThumbnail({ gameId, className }: { gameId: GameId; className?: string }) {
  return (
    <svg
      viewBox="0 0 88 56"
      className={cn('h-11 w-[70px] shrink-0 rounded-xl border border-border-subtle bg-white', className)}
      aria-hidden="true"
      focusable="false"
    >
      {renderThumb(gameId)}
    </svg>
  );
}

function renderThumb(gameId: GameId): React.ReactNode {
  switch (gameId) {
    case 'ALPHABET':
      return (
        <>
          <rect x="14" y="6" width="26" height="20" rx="5" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.6" />
          <text x="27" y="20" textAnchor="middle" fontSize="12" fontWeight="800" fill="#1E3A8A">A</text>
          <rect x="48" y="6" width="26" height="20" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <text x="61" y="20" textAnchor="middle" fontSize="12" fontWeight="800" fill="#475569">B</text>
          <rect x="14" y="30" width="26" height="20" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <text x="27" y="44" textAnchor="middle" fontSize="12" fontWeight="800" fill="#475569">C</text>
          <rect x="48" y="30" width="26" height="20" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <text x="61" y="44" textAnchor="middle" fontSize="12" fontWeight="800" fill="#475569">D</text>
        </>
      );
    case 'SYLLABLES':
      return (
        <>
          <rect x="12" y="6" width="29" height="20" rx="5" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.6" />
          <text x="26.5" y="19.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#92400E">MA</text>
          <rect x="47" y="6" width="29" height="20" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <text x="61.5" y="19.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#475569">PO</text>
          <rect x="12" y="30" width="29" height="20" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <text x="26.5" y="43.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#475569">LU</text>
          <rect x="47" y="30" width="29" height="20" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <text x="61.5" y="43.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#475569">TI</text>
        </>
      );
    case 'NUMBERS':
      return (
        <>
          <rect x="14" y="6" width="26" height="20" rx="5" fill="#CCFBF1" stroke="#0D9488" strokeWidth="1.6" />
          <text x="27" y="20" textAnchor="middle" fontSize="12" fontWeight="800" fill="#115E59">1</text>
          <rect x="48" y="6" width="26" height="20" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <text x="61" y="20" textAnchor="middle" fontSize="12" fontWeight="800" fill="#475569">2</text>
          <rect x="14" y="30" width="26" height="20" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <text x="27" y="44" textAnchor="middle" fontSize="12" fontWeight="800" fill="#475569">3</text>
          <rect x="48" y="30" width="26" height="20" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <text x="61" y="44" textAnchor="middle" fontSize="12" fontWeight="800" fill="#475569">4</text>
        </>
      );
    case 'RULE_SWITCH':
      return (
        <>
          <rect x="20" y="6" width="48" height="15" rx="7.5" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.3" />
          <circle cx="32" cy="13.5" r="4" fill="#2563EB" />
          <text x="44" y="17" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#475569">⇄</text>
          <polygon points="56,9.5 60.5,17 51.5,17" fill="#F59E0B" />
          <rect x="11" y="27" width="29" height="22" rx="6" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.5" />
          <circle cx="25.5" cy="38" r="5.5" fill="#2563EB" />
          <rect x="48" y="27" width="29" height="22" rx="6" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.5" />
          <rect x="57" y="32.5" width="11" height="11" rx="2" fill="#F59E0B" />
        </>
      );
    case 'COUNTING_ITEMS':
      return (
        <>
          <circle cx="26" cy="18" r="6" fill="#EF4444" />
          <circle cx="44" cy="18" r="6" fill="#EF4444" />
          <circle cx="62" cy="18" r="6" fill="#EF4444" />
          <circle cx="26" cy="40" r="8" fill="none" stroke="#64748B" strokeWidth="1.5" strokeDasharray="3 2" />
          <circle cx="44" cy="40" r="8" fill="none" stroke="#2563EB" strokeWidth="1.8" />
          <circle cx="62" cy="40" r="8" fill="none" stroke="#64748B" strokeWidth="1.5" strokeDasharray="3 2" />
          <text x="26" y="43" textAnchor="middle" fontSize="9" fontWeight="700" fill="#334155">2</text>
          <text x="44" y="43" textAnchor="middle" fontSize="9" fontWeight="700" fill="#2563EB">3</text>
          <text x="62" y="43" textAnchor="middle" fontSize="9" fontWeight="700" fill="#334155">4</text>
        </>
      );
    case 'COMPARE_QUANTITIES':
      return (
        <>
          <circle cx="17" cy="22" r="5" fill="#F59E0B" />
          <circle cx="31" cy="22" r="5" fill="#F59E0B" />
          <circle cx="24" cy="35" r="5" fill="#F59E0B" />
          <line x1="44" y1="10" x2="44" y2="46" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="59" cy="28" r="5" fill="#F59E0B" />
          <circle cx="72" cy="28" r="5" fill="#F59E0B" />
        </>
      );
    case 'ADDITION':
      return (
        <>
          <circle cx="16" cy="28" r="5.5" fill="#10B981" />
          <text x="29" y="32" textAnchor="middle" fontSize="13" fontWeight="700" fill="#64748B">+</text>
          <circle cx="42" cy="21" r="4.5" fill="#10B981" />
          <circle cx="42" cy="35" r="4.5" fill="#10B981" />
          <text x="56" y="32" textAnchor="middle" fontSize="13" fontWeight="700" fill="#64748B">=</text>
          <rect x="65" y="19" width="16" height="18" rx="4" fill="none" stroke="#64748B" strokeWidth="1.8" />
        </>
      );
    case 'FIRST_LETTER':
      return (
        <>
          <rect x="33" y="8" width="22" height="19" rx="6" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.5" />
          <circle cx="44" cy="18" r="5.5" fill="#F59E0B" />
          <circle cx="20" cy="41" r="7.5" fill="none" stroke="#64748B" strokeWidth="1.4" strokeDasharray="3 2" />
          <circle cx="36" cy="41" r="7.5" fill="none" stroke="#64748B" strokeWidth="1.4" strokeDasharray="3 2" />
          <circle cx="52" cy="41" r="7.5" fill="none" stroke="#64748B" strokeWidth="1.4" strokeDasharray="3 2" />
          <circle cx="68" cy="41" r="7.5" fill="none" stroke="#64748B" strokeWidth="1.4" strokeDasharray="3 2" />
          <text x="20" y="44" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#1E293B">M</text>
          <text x="36" y="44" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#1E293B">S</text>
          <text x="52" y="44" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#1E293B">K</text>
          <text x="68" y="44" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#1E293B">P</text>
        </>
      );
    case 'WORDS':
      return (
        <>
          <circle cx="20" cy="13" r="5.5" fill="#F43F5E" />
          <circle cx="44" cy="13" r="5.5" fill="#3B82F6" />
          <circle cx="68" cy="13" r="5.5" fill="#22C55E" />
          <path d="M20 20 L44 37 M44 20 L68 37 M68 20 L20 37" stroke="#94A3B8" strokeWidth="1.4" strokeDasharray="3 2" />
          <rect x="10" y="38" width="20" height="10" rx="3" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.2" />
          <rect x="34" y="38" width="20" height="10" rx="3" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.2" />
          <rect x="58" y="38" width="20" height="10" rx="3" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.2" />
        </>
      );
    case 'ASSEMBLY':
      return (
        <>
          <rect x="10" y="12" width="18" height="16" rx="4" fill="#E0F2FE" stroke="#0EA5E9" strokeWidth="1.4" />
          <rect x="33" y="12" width="22" height="16" rx="4" fill="#F1F5F9" stroke="#64748B" strokeWidth="1.4" />
          <text x="44" y="23" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#1E293B">TO</text>
          <rect x="59" y="12" width="22" height="16" rx="4" fill="#F1F5F9" stroke="#64748B" strokeWidth="1.4" />
          <text x="70" y="23" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#1E293B">AU</text>
          <rect x="33" y="34" width="22" height="13" rx="4" fill="none" stroke="#64748B" strokeWidth="1.6" />
          <rect x="59" y="34" width="22" height="13" rx="4" fill="none" stroke="#64748B" strokeWidth="1.6" />
        </>
      );
    case 'COMPLETE_SYLLABLE':
      return (
        <>
          <rect x="10" y="18" width="22" height="20" rx="4" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <text x="21" y="31" textAnchor="middle" fontSize="9" fontWeight="800" fill="#1E293B">RY</text>
          <rect x="36" y="18" width="22" height="20" rx="4" fill="#FFFFFF" stroke="#475569" strokeWidth="1.8" />
          <text x="47" y="32" textAnchor="middle" fontSize="11" fontWeight="800" fill="#64748B">?</text>
          <rect x="62" y="18" width="16" height="20" rx="4" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
        </>
      );
    case 'COMPLETE_LETTER':
      return (
        <>
          <line x1="12" y1="38" x2="25" y2="38" stroke="#94A3B8" strokeWidth="2" />
          <text x="18.5" y="33" textAnchor="middle" fontSize="13" fontWeight="800" fill="#1E293B">M</text>
          <rect x="29" y="17" width="15" height="22" rx="4" fill="none" stroke="#475569" strokeWidth="1.8" />
          <line x1="48" y1="38" x2="61" y2="38" stroke="#94A3B8" strokeWidth="2" />
          <text x="54.5" y="33" textAnchor="middle" fontSize="13" fontWeight="800" fill="#1E293B">M</text>
          <line x1="65" y1="38" x2="77" y2="38" stroke="#94A3B8" strokeWidth="2" />
          <text x="71" y="33" textAnchor="middle" fontSize="13" fontWeight="800" fill="#1E293B">A</text>
        </>
      );
    case 'PATTERNS':
      return (
        <>
          <circle cx="15" cy="21" r="6" fill="#2563EB" />
          <rect x="27" y="15" width="12" height="12" rx="2" fill="#F59E0B" />
          <circle cx="51" cy="21" r="6" fill="#2563EB" />
          <rect x="63" y="15" width="12" height="12" rx="2" fill="none" stroke="#64748B" strokeWidth="1.8" strokeDasharray="3 2" />
          <circle cx="30" cy="42" r="5" fill="#2563EB" />
          <rect x="40" y="37" width="10" height="10" rx="2" fill="#F59E0B" />
          <polygon points="60,37 66,47 54,47" fill="#0D9488" />
        </>
      );
    case 'ODD_ONE_OUT':
      return (
        <>
          <rect x="8" y="16" width="16" height="24" rx="4" fill="none" stroke="#CBD5E1" strokeWidth="1.4" strokeDasharray="3 2" />
          <circle cx="16" cy="28" r="5" fill="#2563EB" />
          <rect x="27" y="16" width="16" height="24" rx="4" fill="none" stroke="#CBD5E1" strokeWidth="1.4" strokeDasharray="3 2" />
          <circle cx="35" cy="28" r="5" fill="#2563EB" />
          <rect x="46" y="16" width="16" height="24" rx="4" fill="none" stroke="#CBD5E1" strokeWidth="1.4" strokeDasharray="3 2" />
          <polygon points="54,22 60,33 48,33" fill="#DB2777" />
          <rect x="65" y="16" width="16" height="24" rx="4" fill="none" stroke="#CBD5E1" strokeWidth="1.4" strokeDasharray="3 2" />
          <circle cx="73" cy="28" r="5" fill="#2563EB" />
        </>
      );
    case 'MATRICES':
      return (
        <>
          <rect x="26" y="10" width="36" height="36" rx="4" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.5" />
          <line x1="44" y1="10" x2="44" y2="46" stroke="#CBD5E1" strokeWidth="1.4" />
          <line x1="26" y1="28" x2="62" y2="28" stroke="#CBD5E1" strokeWidth="1.4" />
          <circle cx="35" cy="19" r="5" fill="#2563EB" />
          <rect x="48" y="14" width="10" height="10" rx="2" fill="#2563EB" />
          <circle cx="35" cy="37" r="5" fill="#F59E0B" />
          <text x="53" y="41" textAnchor="middle" fontSize="12" fontWeight="800" fill="#64748B">?</text>
        </>
      );
    case 'MAZE':
      return (
        <>
          <rect x="20" y="8" width="48" height="40" rx="4" fill="#FFFBEB" stroke="#334155" strokeWidth="2.4" />
          <path d="M20 21 H52 M36 21 V35 M52 35 H68" stroke="#334155" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <circle cx="28" cy="15" r="3.5" fill="#92400E" />
          <circle cx="60" cy="41" r="3.5" fill="#F59E0B" />
        </>
      );
    case 'MIRROR':
      return (
        <>
          <rect x="20" y="10" width="12" height="12" fill="#0D9488" stroke="#94A3B8" strokeWidth="1" />
          <rect x="32" y="10" width="12" height="12" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
          <rect x="20" y="22" width="12" height="12" fill="#0D9488" stroke="#94A3B8" strokeWidth="1" />
          <rect x="32" y="22" width="12" height="12" fill="#0D9488" stroke="#94A3B8" strokeWidth="1" />
          <rect x="20" y="34" width="12" height="12" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
          <rect x="32" y="34" width="12" height="12" fill="#0D9488" stroke="#94A3B8" strokeWidth="1" />
          <rect x="44" y="10" width="12" height="12" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
          <rect x="56" y="10" width="12" height="12" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
          <rect x="44" y="22" width="12" height="12" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
          <rect x="56" y="22" width="12" height="12" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
          <rect x="44" y="34" width="12" height="12" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
          <rect x="56" y="34" width="12" height="12" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
          <line x1="44" y1="6" x2="44" y2="50" stroke="#E11D48" strokeWidth="2.5" strokeDasharray="4 3" strokeLinecap="round" />
        </>
      );
    case 'CODE_PATH':
      return (
        <>
          <rect x="10" y="10" width="36" height="36" rx="4" fill="#FFFBEB" stroke="#94A3B8" strokeWidth="1.5" />
          <line x1="22" y1="10" x2="22" y2="46" stroke="#CBD5E1" strokeWidth="1.2" />
          <line x1="34" y1="10" x2="34" y2="46" stroke="#CBD5E1" strokeWidth="1.2" />
          <line x1="10" y1="22" x2="46" y2="22" stroke="#CBD5E1" strokeWidth="1.2" />
          <line x1="10" y1="34" x2="46" y2="34" stroke="#CBD5E1" strokeWidth="1.2" />
          <circle cx="16" cy="16" r="3.5" fill="#92400E" />
          <circle cx="28" cy="28" r="3.5" fill="#64748B" />
          <circle cx="40" cy="40" r="3.5" fill="#F59E0B" />
          <text x="66" y="24" textAnchor="middle" fontSize="11" fontWeight="800" fill="#334155">→ →</text>
          <text x="66" y="39" textAnchor="middle" fontSize="11" fontWeight="800" fill="#2563EB">↓ ↓</text>
        </>
      );
    case 'ROTATION':
      return (
        <>
          <rect x="12" y="10" width="24" height="36" rx="4" fill="#F8FAFC" stroke="#475569" strokeWidth="1.5" />
          <path d="M18 16 H24 V34 H30 V40 H18 Z" fill="#2563EB" stroke="#1E3A8A" strokeWidth="1.2" />
          <text x="45" y="32" textAnchor="middle" fontSize="13" fontWeight="800" fill="#64748B">↻</text>
          <rect x="54" y="16" width="26" height="24" rx="4" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" strokeDasharray="3 2" />
          <path d="M58 24 H76 V34 H70 V30 H58 Z" fill="#2563EB" stroke="#1E3A8A" strokeWidth="1.2" />
        </>
      );
    case 'DETECTIVE':
      return (
        <>
          <rect x="28" y="6" width="32" height="12" rx="4" fill="#FFF1F2" stroke="#E11D48" strokeWidth="1.3" />
          <line x1="36" y1="15" x2="52" y2="9" stroke="#E11D48" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="22" cy="36" r="9" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.5" />
          <circle cx="44" cy="36" r="9" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.5" />
          <circle cx="66" cy="36" r="9" fill="#CCFBF1" stroke="#0D9488" strokeWidth="1.5" />
        </>
      );
    case 'SEQUENCE':
      return (
        <>
          <rect x="14" y="24" width="14" height="12" rx="3" fill="#0D9488" />
          <rect x="37" y="16" width="14" height="20" rx="3" fill="#0D9488" />
          <rect x="60" y="9" width="14" height="27" rx="3" fill="#0D9488" />
          <rect x="14" y="40" width="14" height="11" rx="2.5" fill="#fff" stroke="#64748B" strokeWidth="1.4" />
          <rect x="37" y="40" width="14" height="11" rx="2.5" fill="#fff" stroke="#64748B" strokeWidth="1.4" />
          <rect x="60" y="40" width="14" height="11" rx="2.5" fill="#fff" stroke="#64748B" strokeWidth="1.4" />
          <text x="21" y="48.5" textAnchor="middle" fontSize="8" fontWeight="800" fill="#334155">1</text>
          <text x="44" y="48.5" textAnchor="middle" fontSize="8" fontWeight="800" fill="#334155">2</text>
          <text x="67" y="48.5" textAnchor="middle" fontSize="8" fontWeight="800" fill="#334155">3</text>
        </>
      );
  }
}
