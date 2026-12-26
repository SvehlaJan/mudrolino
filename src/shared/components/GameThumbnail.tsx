/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import type { GameId } from '../types';
import { cn } from '../ui';

export type GameThumbnailVariant = 'game' | 'worksheet';

/**
 * Schematic mini-SVG preview depicting each game visually, shared between
 * `/settings/games` (`variant="game"`, matching on-screen play) and the
 * printable worksheet picker (`variant="worksheet"`, matching A4 paper tasks).
 * Pure SVG geometry (no OS-dependent emoji) using SK/CS-shared words (`AUTO`, `RYBA`).
 */
export function GameThumbnail({
  gameId,
  variant = 'game',
  className,
}: {
  gameId: GameId;
  variant?: GameThumbnailVariant;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 88 56"
      className={cn('h-11 w-[70px] shrink-0 rounded-xl border border-border-subtle bg-white', className)}
      aria-hidden="true"
      focusable="false"
    >
      {variant === 'game' ? renderGameThumb(gameId) : renderWorksheetThumb(gameId)}
    </svg>
  );
}

function MiniCar({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        d="M2 10 L4 5 C4.5 3.6 5.6 3 7 3 H15 C16.4 3 17.5 3.6 18 5 L20 10 Z"
        fill="#EF4444"
        stroke="#991B1B"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <rect x="6" y="4.8" width="10" height="4.2" rx="1.2" fill="#E0F2FE" />
      <rect x="0.5" y="9" width="21" height="6.2" rx="2.5" fill="#EF4444" stroke="#991B1B" strokeWidth="1.1" />
      <circle cx="5.5" cy="15.5" r="2.6" fill="#1E293B" />
      <circle cx="5.5" cy="15.5" r="1" fill="#CBD5E1" />
      <circle cx="16.5" cy="15.5" r="2.6" fill="#1E293B" />
      <circle cx="16.5" cy="15.5" r="1" fill="#CBD5E1" />
    </g>
  );
}

function MiniFish({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <polygon points="15,8 22,3 22,13" fill="#0284C7" stroke="#075985" strokeWidth="1" strokeLinejoin="round" />
      <ellipse cx="9" cy="8" rx="8.2" ry="5.5" fill="#38BDF8" stroke="#075985" strokeWidth="1.1" />
      <circle cx="5" cy="6.8" r="1.5" fill="#FFFFFF" />
      <circle cx="4.6" cy="6.8" r="0.8" fill="#0F172A" />
    </g>
  );
}

function MiniApple({ cx, cy, r = 5.5 }: { cx: number; cy: number; r?: number }) {
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <path d={`M0 ${-r + 1} C0 ${-r - 3} 1.5 ${-r - 3.5} 1.5 ${-r - 3.5}`} fill="none" stroke="#78350F" strokeWidth="1.5" strokeLinecap="round" />
      <ellipse cx={r * 0.45} cy={-r - 1.2} rx={r * 0.46} ry={r * 0.25} transform={`rotate(-25 ${r * 0.45} ${-r - 1.2})`} fill="#22C55E" />
      <circle cx="0" cy="0.6" r={r} fill="#EF4444" stroke="#B91C1C" strokeWidth="1" />
      <ellipse cx={-r * 0.35} cy={-r * 0.22} rx={r * 0.18} ry={r * 0.34} transform={`rotate(20 ${-r * 0.35} ${-r * 0.22})`} fill="#FCA5A5" opacity="0.85" />
    </g>
  );
}

function MiniStar({ cx, cy, r = 5.5 }: { cx: number; cy: number; r?: number }) {
  const pts = Array.from({ length: 10 }, (_, idx) => {
    const angle = (Math.PI / 5) * idx - Math.PI / 2;
    const rad = idx % 2 === 0 ? r : r * 0.46;
    return `${(cx + Math.cos(angle) * rad).toFixed(1)},${(cy + Math.sin(angle) * rad).toFixed(1)}`;
  }).join(' ');
  return <polygon points={pts} fill="#F59E0B" stroke="#92400E" strokeWidth="0.9" strokeLinejoin="round" />;
}

function MiniHat({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <rect x="4" y="0" width="12" height="8" rx="1.5" fill="#1E293B" />
      <rect x="4" y="5" width="12" height="2" fill="#FACC15" />
      <rect x="0.5" y="7.5" width="19" height="2.6" rx="1.3" fill="#334155" />
    </g>
  );
}

function MiniBearHead({ cx, cy, r = 4.6, fill = '#92400E', stroke = '#451A03' }: { cx: number; cy: number; r?: number; fill?: string; stroke?: string }) {
  const earR = r * 0.42;
  return (
    <g>
      <circle cx={cx - r * 0.72} cy={cy - r * 0.72} r={earR} fill={fill} stroke={stroke} strokeWidth="0.9" />
      <circle cx={cx + r * 0.72} cy={cy - r * 0.72} r={earR} fill={fill} stroke={stroke} strokeWidth="0.9" />
      <circle cx={cx} cy={cy} r={r} fill={fill} stroke={stroke} strokeWidth="1" />
      <circle cx={cx - r * 0.34} cy={cy - r * 0.14} r={Math.max(0.7, r * 0.13)} fill="#0F172A" />
      <circle cx={cx + r * 0.34} cy={cy - r * 0.14} r={Math.max(0.7, r * 0.13)} fill="#0F172A" />
      <ellipse cx={cx} cy={cy + r * 0.3} rx={r * 0.38} ry={r * 0.28} fill="#FEF3C7" />
      <circle cx={cx} cy={cy + r * 0.2} r={Math.max(0.7, r * 0.14)} fill="#0F172A" />
    </g>
  );
}

function MiniArrow({ x, y, dir, color = '#1E293B' }: { x: number; y: number; dir: 'right' | 'down'; color?: string }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none">
      {dir === 'right' ? (
        <path d="M-4.5 0 H4 M1 -3.3 L4.4 0 L1 3.3" />
      ) : (
        <path d="M0 -4.5 V4 M-3.3 1 L0 4.4 L3.3 1" />
      )}
    </g>
  );
}

function MiniTree({ cx, baseY, height, halfW }: { cx: number; baseY: number; height: number; halfW: number }) {
  return (
    <g>
      <rect x={cx - 1.7} y={baseY - 1.5} width="3.4" height="4.2" rx="0.9" fill="#92400E" />
      <polygon
        points={`${cx},${baseY - height} ${cx - halfW},${baseY - 1} ${cx + halfW},${baseY - 1}`}
        fill="#0D9488"
        stroke="#115E59"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    </g>
  );
}

/** Digital on-screen game thumbnails shown on `/settings/games`. */
function renderGameThumb(gameId: GameId): React.ReactNode {
  switch (gameId) {
    case 'WORDS':
      return (
        <>
          <rect x="26" y="6" width="36" height="14" rx="7" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.5" />
          <text x="44" y="16" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#1E3A8A">AUTO</text>
          <rect x="8" y="26" width="22" height="23" rx="5" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.6" />
          <MiniCar x={9.8} y={29.5} scale={0.82} />
          <rect x="33" y="26" width="22" height="23" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
          <MiniFish x={35.2} y={30.5} scale={0.8} />
          <rect x="58" y="26" width="22" height="23" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
          <MiniApple cx={69} cy={38} r={5.4} />
        </>
      );
    case 'CODE_PATH':
      return (
        <>
          <rect x="7" y="9" width="38" height="38" rx="4" fill="#FFFBEB" stroke="#94A3B8" strokeWidth="1.5" />
          <line x1="19.6" y1="9" x2="19.6" y2="47" stroke="#CBD5E1" strokeWidth="1.2" />
          <line x1="32.3" y1="9" x2="32.3" y2="47" stroke="#CBD5E1" strokeWidth="1.2" />
          <line x1="7" y1="21.6" x2="45" y2="21.6" stroke="#CBD5E1" strokeWidth="1.2" />
          <line x1="7" y1="34.3" x2="45" y2="34.3" stroke="#CBD5E1" strokeWidth="1.2" />
          <MiniBearHead cx={13.3} cy={15.6} r={3.8} />
          <ellipse cx="26" cy="28" rx="4.4" ry="3.4" fill="#64748B" stroke="#334155" strokeWidth="1" />
          <MiniStar cx={38.6} cy={40.6} r={4.4} />
          <rect x="50" y="10" width="14" height="14" rx="4" fill="#F1F5F9" stroke="#64748B" strokeWidth="1.3" />
          <MiniArrow x={57} y={17} dir="right" color="#1E293B" />
          <rect x="67" y="10" width="14" height="14" rx="4" fill="#F1F5F9" stroke="#64748B" strokeWidth="1.3" />
          <MiniArrow x={74} y={17} dir="down" color="#1E293B" />
          <rect x="50" y="29" width="31" height="15" rx="6" fill="#10B981" stroke="#047857" strokeWidth="1.4" />
          <polygon points="62.5,32.5 70,36.5 62.5,40.5" fill="#FFFFFF" />
        </>
      );
    case 'SEQUENCE':
      return (
        <>
          <rect x="9" y="6" width="70" height="21" rx="6" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.2" />
          <rect x="13" y="9" width="18" height="15" rx="4" fill="#FFFFFF" stroke="#0D9488" strokeWidth="1.5" />
          <MiniTree cx={22} baseY={21} height={8.5} halfW={4.5} />
          <rect x="35" y="9" width="18" height="15" rx="4" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" strokeDasharray="2.5 2" />
          <rect x="57" y="9" width="18" height="15" rx="4" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" strokeDasharray="2.5 2" />
          <rect x="13" y="31" width="18" height="20" rx="5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.3" />
          <MiniTree cx={22} baseY={47} height={12} halfW={5.8} />
          <rect x="35" y="31" width="18" height="20" rx="5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.3" />
          <MiniTree cx={44} baseY={47} height={14.5} halfW={6.8} />
          <rect x="57" y="31" width="18" height="20" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="2.5 2" />
        </>
      );
    case 'ASSEMBLY':
      return (
        <>
          <rect x="6" y="16" width="26" height="24" rx="6" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <MiniCar x={8.5} y={19.5} scale={0.93} />
          <rect x="36" y="8" width="46" height="18" rx="5" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.2" />
          <rect x="39" y="11" width="19" height="12" rx="3.5" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.4" />
          <text x="48.5" y="19.8" textAnchor="middle" fontSize="8" fontWeight="800" fill="#1E3A8A">AU</text>
          <rect x="60" y="11" width="19" height="12" rx="3.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.2" strokeDasharray="2.5 2" />
          <rect x="49.5" y="33" width="21" height="15" rx="4.5" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.4" />
          <text x="60" y="43.5" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#1E293B">TO</text>
        </>
      );
    case 'COUNTING_ITEMS':
      return (
        <>
          <MiniApple cx={24} cy={17} r={5.6} />
          <MiniApple cx={44} cy={17} r={5.6} />
          <MiniApple cx={64} cy={17} r={5.6} />
          <rect x="14" y="31" width="18" height="18" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <rect x="35" y="31" width="18" height="18" rx="5" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.7" />
          <rect x="56" y="31" width="18" height="18" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <text x="23" y="43.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#334155">2</text>
          <text x="44" y="43.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#1E3A8A">3</text>
          <text x="65" y="43.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#334155">4</text>
        </>
      );
    case 'FIRST_LETTER':
      return (
        <>
          <rect x="29" y="5" width="30" height="23" rx="6" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <MiniCar x={33} y={8.5} scale={0.95} />
          <rect x="10" y="33" width="15" height="17" rx="4.5" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.6" />
          <rect x="28" y="33" width="15" height="17" rx="4.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
          <rect x="46" y="33" width="15" height="17" rx="4.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
          <rect x="64" y="33" width="15" height="17" rx="4.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
          <text x="17.5" y="45" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#1E3A8A">A</text>
          <text x="35.5" y="45" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#334155">M</text>
          <text x="53.5" y="45" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#334155">K</text>
          <text x="71.5" y="45" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#334155">P</text>
        </>
      );
    case 'COMPLETE_SYLLABLE':
      return (
        <>
          <MiniFish x={7} y={10} scale={1.0} />
          <rect x="33" y="8" width="22" height="19" rx="4" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <text x="44" y="21" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#1E293B">RY</text>
          <rect x="59" y="8" width="22" height="19" rx="4" fill="#FFFFFF" stroke="#475569" strokeWidth="1.6" />
          <text x="70" y="21.5" textAnchor="middle" fontSize="11" fontWeight="800" fill="#64748B">?</text>
          <rect x="13" y="33" width="20" height="16" rx="4.5" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.6" />
          <text x="23" y="44" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#1E3A8A">BA</text>
          <rect x="36" y="33" width="20" height="16" rx="4.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
          <text x="46" y="44" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#334155">KO</text>
          <rect x="59" y="33" width="20" height="16" rx="4.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
          <text x="69" y="44" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#334155">MA</text>
        </>
      );
    case 'COMPLETE_LETTER':
      return (
        <>
          <MiniCar x={6} y={7} scale={0.9} />
          <text x="35" y="20" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1E293B">A</text>
          <line x1="30.5" y1="23.5" x2="39.5" y2="23.5" stroke="#94A3B8" strokeWidth="1.5" />
          <rect x="43" y="8" width="12" height="16" rx="3" fill="#FFFFFF" stroke="#475569" strokeWidth="1.5" />
          <text x="49" y="19.5" textAnchor="middle" fontSize="9.2" fontWeight="800" fill="#64748B">?</text>
          <text x="63" y="20" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1E293B">T</text>
          <line x1="58.5" y1="23.5" x2="67.5" y2="23.5" stroke="#94A3B8" strokeWidth="1.5" />
          <text x="76" y="20" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1E293B">O</text>
          <line x1="71.5" y1="23.5" x2="80.5" y2="23.5" stroke="#94A3B8" strokeWidth="1.5" />
          <rect x="17" y="32" width="16" height="18" rx="4.5" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.6" />
          <rect x="36" y="32" width="16" height="18" rx="4.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
          <rect x="55" y="32" width="16" height="18" rx="4.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
          <text x="25" y="44.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#1E3A8A">U</text>
          <text x="44" y="44.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#334155">O</text>
          <text x="63" y="44.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#334155">A</text>
        </>
      );
    case 'ADDITION':
      return (
        <>
          <MiniApple cx={14} cy={16} r={4.6} />
          <MiniApple cx={26} cy={16} r={4.6} />
          <text x="36.5" y="20" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#64748B">+</text>
          <MiniApple cx={47} cy={16} r={4.6} />
          <text x="58" y="20" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#64748B">=</text>
          <rect x="65" y="8" width="15" height="16" rx="3.5" fill="#FFFFFF" stroke="#475569" strokeWidth="1.6" />
          <text x="72.5" y="19.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#64748B">?</text>
          <rect x="14" y="32" width="18" height="18" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <rect x="35" y="32" width="18" height="18" rx="5" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.7" />
          <rect x="56" y="32" width="18" height="18" rx="5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <text x="23" y="44.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#334155">2</text>
          <text x="44" y="44.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#1E3A8A">3</text>
          <text x="65" y="44.5" textAnchor="middle" fontSize="10" fontWeight="800" fill="#334155">4</text>
        </>
      );
    case 'COMPARE_QUANTITIES':
      return (
        <>
          <rect x="7" y="8" width="34" height="40" rx="8" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.7" />
          <MiniStar cx={18} cy={21} r={5.3} />
          <MiniStar cx={30} cy={21} r={5.3} />
          <MiniStar cx={24} cy={35} r={5.3} />
          <rect x="47" y="8" width="34" height="40" rx="8" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <MiniStar cx={58} cy={28} r={5.3} />
          <MiniStar cx={70} cy={28} r={5.3} />
        </>
      );
    case 'PATTERNS':
      return (
        <>
          <circle cx="15" cy="17" r="6" fill="#2563EB" />
          <rect x="27" y="11" width="12" height="12" rx="2.5" fill="#F59E0B" />
          <circle cx="51" cy="17" r="6" fill="#2563EB" />
          <rect x="63" y="11" width="12" height="12" rx="2.5" fill="#FFFFFF" stroke="#475569" strokeWidth="1.6" strokeDasharray="3 2" />
          <text x="69" y="20.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#64748B">?</text>
          <rect x="16" y="32" width="16" height="17" rx="4.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
          <circle cx="24" cy="40.5" r="4.2" fill="#2563EB" />
          <rect x="36" y="32" width="16" height="17" rx="4.5" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.6" />
          <rect x="39.8" y="36.3" width="8.4" height="8.4" rx="1.5" fill="#F59E0B" />
          <rect x="56" y="32" width="16" height="17" rx="4.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
          <polygon points="64,36 68.8,44 59.2,44" fill="#0D9488" />
        </>
      );
    case 'ODD_ONE_OUT':
      return (
        <>
          <rect x="8" y="15" width="16" height="26" rx="4.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
          <circle cx="16" cy="28" r="5" fill="#2563EB" />
          <rect x="27" y="15" width="16" height="26" rx="4.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
          <circle cx="35" cy="28" r="5" fill="#2563EB" />
          <rect x="46" y="15" width="16" height="26" rx="4.5" fill="#FCE7F3" stroke="#DB2777" strokeWidth="1.6" />
          <polygon points="54,22 60,33 48,33" fill="#DB2777" />
          <rect x="65" y="15" width="16" height="26" rx="4.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.3" />
          <circle cx="73" cy="28" r="5" fill="#2563EB" />
        </>
      );
    case 'MIRROR':
      return (
        <>
          <rect x="23" y="6" width="10.5" height="10.5" fill="#0D9488" stroke="#94A3B8" strokeWidth="0.9" />
          <rect x="33.5" y="6" width="10.5" height="10.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.9" />
          <rect x="23" y="16.5" width="10.5" height="10.5" fill="#0D9488" stroke="#94A3B8" strokeWidth="0.9" />
          <rect x="33.5" y="16.5" width="10.5" height="10.5" fill="#0D9488" stroke="#94A3B8" strokeWidth="0.9" />
          <rect x="23" y="27" width="10.5" height="10.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.9" />
          <rect x="33.5" y="27" width="10.5" height="10.5" fill="#0D9488" stroke="#94A3B8" strokeWidth="0.9" />
          <rect x="44" y="6" width="10.5" height="10.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.9" />
          <rect x="54.5" y="6" width="10.5" height="10.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.9" />
          <rect x="44" y="16.5" width="10.5" height="10.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.9" />
          <rect x="54.5" y="16.5" width="10.5" height="10.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.9" />
          <rect x="44" y="27" width="10.5" height="10.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.9" />
          <rect x="54.5" y="27" width="10.5" height="10.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="0.9" />
          <line x1="44" y1="3.5" x2="44" y2="40" stroke="#E11D48" strokeWidth="2.3" strokeDasharray="3.5 2.5" strokeLinecap="round" />
          <circle cx="32" cy="47.5" r="4.2" fill="#0D9488" stroke="#115E59" strokeWidth="1.3" />
          <circle cx="44" cy="47.5" r="4.2" fill="#F59E0B" stroke="#92400E" strokeWidth="1" />
          <circle cx="56" cy="47.5" r="4.2" fill="#DB2777" stroke="#831843" strokeWidth="1" />
        </>
      );
    case 'ROTATION':
      return (
        <>
          <rect x="9" y="9" width="26" height="38" rx="5" fill="#F8FAFC" stroke="#475569" strokeWidth="1.5" />
          <path d="M16 16 H22 V34 H29 V40 H16 Z" fill="#2563EB" stroke="#1E3A8A" strokeWidth="1.3" strokeLinejoin="round" />
          <circle cx="25.5" cy="37" r="2.2" fill="#FDE047" stroke="#78350F" strokeWidth="0.9" />
          <text x="44" y="32" textAnchor="middle" fontSize="13" fontWeight="800" fill="#64748B">↻</text>
          <rect x="52" y="14" width="28" height="28" rx="5" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.6" />
          <g transform="translate(66 28) rotate(90) translate(-22.5 -28)">
            <path d="M16 16 H22 V34 H29 V40 H16 Z" fill="#2563EB" stroke="#1E3A8A" strokeWidth="1.3" strokeLinejoin="round" />
            <circle cx="25.5" cy="37" r="2.2" fill="#FDE047" stroke="#78350F" strokeWidth="0.9" />
          </g>
        </>
      );
    default:
      return renderWorksheetThumb(gameId);
  }
}

/** Printable A4 worksheet thumbnails shown inside `/settings/worksheets`. */
function renderWorksheetThumb(gameId: GameId): React.ReactNode {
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
          <rect x="18" y="6" width="52" height="15" rx="7.5" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.3" />
          <circle cx="31" cy="13.5" r="4" fill="#2563EB" />
          <path d="M40.5 12 H47.5 M45.5 10 L47.5 12 L45.5 14 M47.5 15.5 H40.5 M42.5 13.5 L40.5 15.5 L42.5 17.5" fill="none" stroke="#475569" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 -0.2)" />
          <polygon points="57,9.2 61.8,17.2 52.2,17.2" fill="none" stroke="#1E293B" strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="10" y="27" width="30" height="22" rx="6" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.5" />
          <circle cx="25" cy="38" r="5.5" fill="#2563EB" />
          <rect x="48" y="27" width="30" height="22" rx="6" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.5" />
          <rect x="57.5" y="32.5" width="11" height="11" rx="2" fill="#F59E0B" />
        </>
      );
    case 'COUNTING_ITEMS':
      return (
        <>
          <MiniApple cx={24} cy={18} r={5.6} />
          <MiniApple cx={44} cy={18} r={5.6} />
          <MiniApple cx={64} cy={18} r={5.6} />
          <circle cx="24" cy="40" r="8" fill="none" stroke="#64748B" strokeWidth="1.4" strokeDasharray="3 2" />
          <circle cx="44" cy="40" r="8" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.9" />
          <circle cx="64" cy="40" r="8" fill="none" stroke="#64748B" strokeWidth="1.4" strokeDasharray="3 2" />
          <text x="24" y="43" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#334155">2</text>
          <text x="44" y="43" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#1E3A8A">3</text>
          <text x="64" y="43" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#334155">4</text>
        </>
      );
    case 'COMPARE_QUANTITIES':
      return (
        <>
          <rect x="6" y="8" width="33" height="40" rx="10" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.8" />
          <MiniStar cx={17} cy={21} r={5.3} />
          <MiniStar cx={29} cy={21} r={5.3} />
          <MiniStar cx={23} cy={35} r={5.3} />
          <line x1="44" y1="10" x2="44" y2="46" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
          <MiniStar cx={59} cy={28} r={5.3} />
          <MiniStar cx={73} cy={28} r={5.3} />
        </>
      );
    case 'ADDITION':
      return (
        <>
          <MiniApple cx={12} cy={29} r={5} />
          <MiniApple cx={24} cy={29} r={5} />
          <text x="35" y="33.5" textAnchor="middle" fontSize="13" fontWeight="800" fill="#64748B">+</text>
          <MiniApple cx={46} cy={29} r={5} />
          <text x="58" y="33.5" textAnchor="middle" fontSize="13" fontWeight="800" fill="#64748B">=</text>
          <rect x="65" y="19" width="17" height="19" rx="4" fill="#FFFFFF" stroke="#475569" strokeWidth="1.8" />
          <text x="73.5" y="32.5" textAnchor="middle" fontSize="11.5" fontWeight="800" fill="#64748B">?</text>
        </>
      );
    case 'FIRST_LETTER':
      return (
        <>
          <rect x="29" y="5" width="30" height="23" rx="6" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <MiniCar x={33} y={8.5} scale={0.95} />
          <circle cx="19" cy="41" r="7.5" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.8" />
          <circle cx="35.5" cy="41" r="7.5" fill="none" stroke="#64748B" strokeWidth="1.3" strokeDasharray="3 2" />
          <circle cx="52.5" cy="41" r="7.5" fill="none" stroke="#64748B" strokeWidth="1.3" strokeDasharray="3 2" />
          <circle cx="69" cy="41" r="7.5" fill="none" stroke="#64748B" strokeWidth="1.3" strokeDasharray="3 2" />
          <text x="19" y="44" textAnchor="middle" fontSize="9" fontWeight="800" fill="#1E3A8A">A</text>
          <text x="35.5" y="44" textAnchor="middle" fontSize="9" fontWeight="800" fill="#334155">M</text>
          <text x="52.5" y="44" textAnchor="middle" fontSize="9" fontWeight="800" fill="#334155">K</text>
          <text x="69" y="44" textAnchor="middle" fontSize="9" fontWeight="800" fill="#334155">P</text>
        </>
      );
    case 'WORDS':
      return (
        <>
          <MiniCar x={6} y={7} scale={0.92} />
          <MiniFish x={6} y={32} scale={0.95} />
          <circle cx="29" cy="15" r="2" fill="#FFFFFF" stroke="#475569" strokeWidth="1.3" />
          <circle cx="29" cy="40" r="2" fill="#FFFFFF" stroke="#475569" strokeWidth="1.3" />
          <line x1="31" y1="15.5" x2="48" y2="39.5" stroke="#2563EB" strokeWidth="1.5" strokeDasharray="3 2" />
          <line x1="31" y1="39.5" x2="48" y2="15.5" stroke="#0284C7" strokeWidth="1.5" strokeDasharray="3 2" />
          <circle cx="50" cy="15" r="2" fill="#FFFFFF" stroke="#475569" strokeWidth="1.3" />
          <circle cx="50" cy="40" r="2" fill="#FFFFFF" stroke="#475569" strokeWidth="1.3" />
          <rect x="53" y="8" width="29" height="14" rx="4" fill="#F1F5F9" stroke="#94A3B8" strokeWidth="1.2" />
          <text x="67.5" y="18.2" textAnchor="middle" fontSize="8.3" fontWeight="800" fill="#0F172A">RYBA</text>
          <rect x="53" y="33" width="29" height="14" rx="4" fill="#F1F5F9" stroke="#94A3B8" strokeWidth="1.2" />
          <text x="67.5" y="43.2" textAnchor="middle" fontSize="8.3" fontWeight="800" fill="#0F172A">AUTO</text>
        </>
      );
    case 'ASSEMBLY':
      return (
        <>
          <rect x="6" y="16" width="26" height="24" rx="6" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <MiniCar x={8.5} y={19.5} scale={0.93} />
          <rect x="37" y="8" width="21" height="15" rx="4" fill="#F1F5F9" stroke="#64748B" strokeWidth="1.4" />
          <text x="47.5" y="18.5" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#1E293B">TO</text>
          <rect x="61" y="8" width="21" height="15" rx="4" fill="#F1F5F9" stroke="#64748B" strokeWidth="1.4" />
          <text x="71.5" y="18.5" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#1E293B">AU</text>
          <path d="M59.5 25 L59.5 31 M57 29 L59.5 31.5 L62 29" fill="none" stroke="#64748B" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="37" y="34" width="21" height="14" rx="4" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.5" />
          <text x="47.5" y="44" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#1E3A8A">AU</text>
          <rect x="61" y="34" width="21" height="14" rx="4" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.5" />
          <text x="71.5" y="44" textAnchor="middle" fontSize="8.8" fontWeight="800" fill="#1E3A8A">TO</text>
        </>
      );
    case 'COMPLETE_SYLLABLE':
      return (
        <>
          <MiniFish x={7} y={10} scale={1.0} />
          <rect x="33" y="8" width="22" height="19" rx="4" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.4" />
          <text x="44" y="21" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#1E293B">RY</text>
          <rect x="59" y="8" width="22" height="19" rx="4" fill="#FFFFFF" stroke="#475569" strokeWidth="1.8" />
          <text x="70" y="21.5" textAnchor="middle" fontSize="11" fontWeight="800" fill="#64748B">?</text>
          <rect x="13" y="34" width="20" height="14" rx="7" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.6" />
          <text x="23" y="44" textAnchor="middle" fontSize="8.2" fontWeight="800" fill="#1E3A8A">BA</text>
          <rect x="36" y="34" width="20" height="14" rx="7" fill="none" stroke="#64748B" strokeWidth="1.2" strokeDasharray="3 2" />
          <text x="46" y="44" textAnchor="middle" fontSize="8.2" fontWeight="800" fill="#334155">KO</text>
          <rect x="59" y="34" width="20" height="14" rx="7" fill="none" stroke="#64748B" strokeWidth="1.2" strokeDasharray="3 2" />
          <text x="69" y="44" textAnchor="middle" fontSize="8.2" fontWeight="800" fill="#334155">MA</text>
        </>
      );
    case 'COMPLETE_LETTER':
      return (
        <>
          <MiniCar x={5} y={19} scale={0.96} />
          <text x="35" y="32" textAnchor="middle" fontSize="12" fontWeight="800" fill="#1E293B">A</text>
          <line x1="30" y1="36" x2="40" y2="36" stroke="#94A3B8" strokeWidth="1.8" />
          <rect x="43" y="17" width="13" height="20" rx="3.5" fill="#FFFFFF" stroke="#475569" strokeWidth="1.7" />
          <text x="49.5" y="31" textAnchor="middle" fontSize="10" fontWeight="800" fill="#64748B">?</text>
          <text x="64" y="32" textAnchor="middle" fontSize="12" fontWeight="800" fill="#1E293B">T</text>
          <line x1="59" y1="36" x2="69" y2="36" stroke="#94A3B8" strokeWidth="1.8" />
          <text x="77" y="32" textAnchor="middle" fontSize="12" fontWeight="800" fill="#1E293B">O</text>
          <line x1="72" y1="36" x2="82" y2="36" stroke="#94A3B8" strokeWidth="1.8" />
        </>
      );
    case 'PATTERNS':
      return (
        <>
          <circle cx="15" cy="18" r="6" fill="#2563EB" />
          <rect x="27" y="12" width="12" height="12" rx="2.5" fill="#F59E0B" />
          <circle cx="51" cy="18" r="6" fill="#2563EB" />
          <rect x="63" y="12" width="12" height="12" rx="2.5" fill="#FFFFFF" stroke="#475569" strokeWidth="1.7" strokeDasharray="3 2" />
          <text x="69" y="21.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#64748B">?</text>
          <circle cx="24" cy="41" r="8.2" fill="none" stroke="#64748B" strokeWidth="1.2" strokeDasharray="3 2" />
          <circle cx="24" cy="41" r="4.2" fill="#2563EB" />
          <circle cx="44" cy="41" r="8.2" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.8" />
          <rect x="39.8" y="36.8" width="8.4" height="8.4" rx="1.5" fill="#F59E0B" />
          <circle cx="64" cy="41" r="8.2" fill="none" stroke="#64748B" strokeWidth="1.2" strokeDasharray="3 2" />
          <polygon points="64,36.5 68.8,44.5 59.2,44.5" fill="#0D9488" />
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
          <rect x="18" y="7" width="52" height="42" rx="4" fill="#FFFBEB" stroke="#334155" strokeWidth="2.4" />
          <path d="M18 21 H52 M35 21 V35 M52 35 H70" stroke="#334155" strokeWidth="2.3" strokeLinecap="round" fill="none" />
          <path d="M27 14 H60 V28 H44 V42 H58" fill="none" stroke="#2563EB" strokeWidth="1.6" strokeDasharray="3 2.5" strokeLinecap="round" strokeLinejoin="round" />
          <MiniBearHead cx={26} cy={14.5} r={4.2} />
          <MiniStar cx={61} cy={42} r={4.8} />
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
          <rect x="7" y="9" width="38" height="38" rx="4" fill="#FFFBEB" stroke="#94A3B8" strokeWidth="1.5" />
          <line x1="19.6" y1="9" x2="19.6" y2="47" stroke="#CBD5E1" strokeWidth="1.2" />
          <line x1="32.3" y1="9" x2="32.3" y2="47" stroke="#CBD5E1" strokeWidth="1.2" />
          <line x1="7" y1="21.6" x2="45" y2="21.6" stroke="#CBD5E1" strokeWidth="1.2" />
          <line x1="7" y1="34.3" x2="45" y2="34.3" stroke="#CBD5E1" strokeWidth="1.2" />
          <MiniBearHead cx={13.3} cy={15.6} r={3.8} />
          <ellipse cx="26" cy="28" rx="4.4" ry="3.4" fill="#64748B" stroke="#334155" strokeWidth="1" />
          <MiniStar cx={38.6} cy={40.6} r={4.4} />
          <rect x="50" y="13" width="32" height="12" rx="6" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.4" />
          <MiniArrow x={59} y={19} dir="right" color="#1E3A8A" />
          <MiniArrow x={73} y={19} dir="right" color="#1E3A8A" />
          <rect x="50" y="31" width="32" height="12" rx="6" fill="#FFFFFF" stroke="#64748B" strokeWidth="1.2" strokeDasharray="3 2" />
          <MiniArrow x={59} y={37} dir="down" color="#334155" />
          <MiniArrow x={73} y={37} dir="down" color="#334155" />
        </>
      );
    case 'ROTATION':
      return (
        <>
          <rect x="9" y="9" width="26" height="38" rx="5" fill="#F8FAFC" stroke="#475569" strokeWidth="1.5" />
          <path d="M16 16 H22 V34 H29 V40 H16 Z" fill="#2563EB" stroke="#1E3A8A" strokeWidth="1.3" strokeLinejoin="round" />
          <circle cx="25.5" cy="37" r="2.2" fill="#FDE047" stroke="#78350F" strokeWidth="0.9" />
          <text x="44" y="32" textAnchor="middle" fontSize="13" fontWeight="800" fill="#64748B">↻</text>
          <rect x="52" y="14" width="28" height="28" rx="5" fill="#DBEAFE" stroke="#2563EB" strokeWidth="1.6" strokeDasharray="3 2" />
          <g transform="translate(66 28) rotate(90) translate(-22.5 -28)">
            <path d="M16 16 H22 V34 H29 V40 H16 Z" fill="#2563EB" stroke="#1E3A8A" strokeWidth="1.3" strokeLinejoin="round" />
            <circle cx="25.5" cy="37" r="2.2" fill="#FDE047" stroke="#78350F" strokeWidth="0.9" />
          </g>
        </>
      );
    case 'DETECTIVE':
      return (
        <>
          <rect x="28" y="4" width="32" height="16" rx="5" fill="#FFF1F2" stroke="#E11D48" strokeWidth="1.4" />
          <MiniHat x={34} y={7} scale={0.95} />
          <line x1="33" y1="17" x2="55" y2="7" stroke="#E11D48" strokeWidth="2.1" strokeLinecap="round" />
          <MiniBearHead cx={20} cy={38} r={7.5} fill="#2563EB" stroke="#1E3A8A" />
          <MiniHat x={11.5} y={24} scale={0.85} />
          <ellipse cx={40.5} cy={27} rx={2.5} ry={6.5} fill="#F59E0B" stroke="#92400E" strokeWidth="1" />
          <ellipse cx={47.5} cy={27} rx={2.5} ry={6.5} fill="#F59E0B" stroke="#92400E" strokeWidth="1" />
          <circle cx={44} cy={38} r={7.3} fill="#F59E0B" stroke="#92400E" strokeWidth="1" />
          <circle cx={41.5} cy={36.8} r={1} fill="#0F172A" />
          <circle cx={46.5} cy={36.8} r={1} fill="#0F172A" />
          <circle cx={44} cy={40.2} r={1.2} fill="#F43F5E" />
          <polygon points="62,33 61,25 67,30" fill="#0D9488" stroke="#115E59" strokeWidth="1" strokeLinejoin="round" />
          <polygon points="74,33 75,25 69,30" fill="#0D9488" stroke="#115E59" strokeWidth="1" strokeLinejoin="round" />
          <circle cx={68} cy={38} r={7.3} fill="#0D9488" stroke="#115E59" strokeWidth="1" />
          <circle cx={65.5} cy={36.8} r={1} fill="#0F172A" />
          <circle cx={70.5} cy={36.8} r={1} fill="#0F172A" />
          <polygon points="66.8,39.5 69.2,39.5 68,41.4" fill="#0F172A" />
        </>
      );
    case 'SEQUENCE':
      return (
        <>
          <MiniTree cx={21} baseY={31} height={11} halfW={7} />
          <MiniTree cx={44} baseY={31} height={18} halfW={9} />
          <MiniTree cx={67} baseY={31} height={26} halfW={11} />
          <rect x="14" y="39" width="14" height="12" rx="2.5" fill="#fff" stroke="#64748B" strokeWidth="1.4" />
          <rect x="37" y="39" width="14" height="12" rx="2.5" fill="#fff" stroke="#64748B" strokeWidth="1.4" />
          <rect x="60" y="39" width="14" height="12" rx="2.5" fill="#fff" stroke="#64748B" strokeWidth="1.4" />
          <text x="21" y="48" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#334155">1</text>
          <text x="44" y="48" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#334155">2</text>
          <text x="67" y="48" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#334155">3</text>
        </>
      );
  }
}
