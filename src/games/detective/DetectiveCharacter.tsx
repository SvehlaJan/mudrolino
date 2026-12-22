/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { LOGIC_COLORS } from '../../shared/game/logic/logicPalette';
import { cn } from '../../shared/ui';
import type { DetectiveSuspect } from './detectiveLogic';

const DARK_INK = '#0F172A';
const HAT_FILL = '#1E293B';
const HAT_BAND = '#FACC15';
const BUNNY_NOSE = '#F43F5E';

function GlassesOverlay({
  leftX,
  rightX,
  y,
  radius,
  armLeft,
  armRight,
  strokeWidth,
}: {
  leftX: number;
  rightX: number;
  y: number;
  radius: number;
  armLeft: number;
  armRight: number;
  strokeWidth: number;
}) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <circle
        cx={leftX}
        cy={y}
        r={radius}
        fill="rgba(224,242,254,0.28)"
        stroke={DARK_INK}
        strokeWidth={strokeWidth}
      />
      <circle
        cx={rightX}
        cy={y}
        r={radius}
        fill="rgba(224,242,254,0.28)"
        stroke={DARK_INK}
        strokeWidth={strokeWidth}
      />
      {/* Crisp upper-left corner shine kept clear of the pupils */}
      <path
        d={`M${leftX - radius * 0.62} ${y - radius * 0.25}L${leftX - radius * 0.28} ${y - radius * 0.58}`}
        stroke="#FFFFFF"
        strokeWidth="1.9"
        opacity="0.9"
      />
      <path
        d={`M${rightX - radius * 0.62} ${y - radius * 0.25}L${rightX - radius * 0.28} ${y - radius * 0.58}`}
        stroke="#FFFFFF"
        strokeWidth="1.9"
        opacity="0.9"
      />
      {/* Bridge & arms */}
      <path
        d={`M${leftX + radius - 0.5} ${y}Q${(leftX + rightX) / 2} ${y - 3.5} ${rightX - radius + 0.5} ${y}`}
        fill="none"
        stroke={DARK_INK}
        strokeWidth={strokeWidth}
      />
      <path d={`M${armLeft} ${y - 2}L${leftX - radius} ${y}`} stroke={DARK_INK} strokeWidth={strokeWidth * 0.85} />
      <path d={`M${armRight} ${y - 2}L${rightX + radius} ${y}`} stroke={DARK_INK} strokeWidth={strokeWidth * 0.85} />
    </g>
  );
}

function DetectiveHat({
  cx,
  brimY,
  brimRx,
  crownRx,
  crownHeight,
}: {
  cx: number;
  brimY: number;
  brimRx: number;
  crownRx: number;
  crownHeight: number;
}) {
  const crownTop = brimY - crownHeight;
  const bandY = brimY - 8;
  return (
    <g>
      <path
        d={`M${cx - crownRx} ${brimY - 1}C${cx - crownRx} ${crownTop} ${cx - crownRx * 0.45} ${crownTop - 2} ${cx} ${crownTop - 2}C${cx + crownRx * 0.45} ${crownTop - 2} ${cx + crownRx} ${crownTop} ${cx + crownRx} ${brimY - 1}Z`}
        fill={HAT_FILL}
        stroke={DARK_INK}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <rect
        x={cx - crownRx + 1.5}
        y={bandY}
        width={crownRx * 2 - 3}
        height="6.5"
        rx="2.2"
        fill={HAT_BAND}
        stroke={DARK_INK}
        strokeWidth="1.2"
      />
      <ellipse
        cx={cx}
        cy={brimY}
        rx={brimRx}
        ry="5.2"
        fill="#334155"
        stroke={DARK_INK}
        strokeWidth="2.6"
      />
    </g>
  );
}

export function DetectiveCharacter({
  suspect,
  className,
}: {
  suspect: DetectiveSuspect;
  className?: string;
}) {
  const color = LOGIC_COLORS[suspect.color];

  if (suspect.species === 'bear') {
    return (
      <svg viewBox="0 0 120 120" aria-hidden="true" className={cn('select-none', className)}>
        {/* Stubby arms behind/beside plump sitting body */}
        <ellipse cx="32" cy="80" rx="11" ry="7.5" transform="rotate(-25 32 80)" fill={color.fill} stroke={color.stroke} strokeWidth="3.2" />
        <ellipse cx="88" cy="80" rx="11" ry="7.5" transform="rotate(25 88 80)" fill={color.fill} stroke={color.stroke} strokeWidth="3.2" />

        {/* Plump teddy body */}
        <ellipse cx="60" cy="85" rx="25" ry="23" fill={color.fill} stroke={color.stroke} strokeWidth="3.4" />
        <ellipse cx="60" cy="86" rx="15" ry="15" fill={color.tint} />

        {/* Round bottom paws with light pads */}
        <circle cx="40" cy="103" r="10.5" fill={color.fill} stroke={color.stroke} strokeWidth="3.2" />
        <circle cx="80" cy="103" r="10.5" fill={color.fill} stroke={color.stroke} strokeWidth="3.2" />
        <circle cx="40" cy="104" r="4.8" fill={color.tint} />
        <circle cx="80" cy="104" r="4.8" fill={color.tint} />

        {/* Bear ears & big head */}
        <circle cx="35" cy="30" r="10.5" fill={color.fill} stroke={color.stroke} strokeWidth="3.4" />
        <circle cx="85" cy="30" r="10.5" fill={color.fill} stroke={color.stroke} strokeWidth="3.4" />
        <circle cx="35" cy="30" r="5" fill={color.tint} />
        <circle cx="85" cy="30" r="5" fill={color.tint} />

        <ellipse cx="60" cy="48" rx="26" ry="22" fill={color.fill} stroke={color.stroke} strokeWidth="3.4" />
        <ellipse cx="60" cy="56" rx="13" ry="9.5" fill={color.tint} />

        {/* Eyes */}
        <circle cx="49" cy="45" r="3.7" fill={DARK_INK} />
        <circle cx="71" cy="45" r="3.7" fill={DARK_INK} />
        <circle cx="50.3" cy="43.7" r="1.4" fill="#FFFFFF" />
        <circle cx="72.3" cy="43.7" r="1.4" fill="#FFFFFF" />

        {/* Bear snout & smile */}
        <ellipse cx="60" cy="53" rx="5.2" ry="3.6" fill={DARK_INK} />
        <path d="M53 59Q60 64 67 59" fill="none" stroke={DARK_INK} strokeWidth="2.5" strokeLinecap="round" />

        {suspect.hasGlasses && (
          <GlassesOverlay leftX={49} rightX={71} y={45} radius={8.8} armLeft={34} armRight={86} strokeWidth={3.4} />
        )}
        {suspect.hasHat && (
          <DetectiveHat cx={60} brimY={29} brimRx={20} crownRx={14} crownHeight={17} />
        )}
      </svg>
    );
  }

  if (suspect.species === 'bunny') {
    return (
      <svg viewBox="0 0 120 120" aria-hidden="true" className={cn('select-none', className)}>
        {/* Iconic fluffy white cotton-ball tail peeking on right */}
        <path
          d="M78 86C84 80 95 81 97 89C102 91 101 100 94 102C91 107 81 106 78 100Z"
          fill="#FFFFFF"
          stroke={DARK_INK}
          strokeWidth="3.2"
          strokeLinejoin="round"
        />

        {/* Super-tall upright bunny ears */}
        <g stroke={color.stroke} strokeWidth="3.4" strokeLinejoin="round">
          <ellipse cx="44" cy="24" rx="7.8" ry="18.5" transform="rotate(-7 44 24)" fill={color.fill} />
          <ellipse cx="44" cy="25" rx="3.7" ry="11.8" transform="rotate(-7 44 25)" fill={color.tint} strokeWidth="1.4" />
          <ellipse cx="66" cy="24" rx="7.8" ry="18.5" transform="rotate(8 66 24)" fill={color.fill} />
          <ellipse cx="66" cy="25" rx="3.7" ry="11.8" transform="rotate(8 66 25)" fill={color.tint} strokeWidth="1.4" />
        </g>

        {/* Slender pear sitting bunny body (shifted slightly left so tail shines) */}
        <path
          d="M55 69C69 69 78 83 78 97C78 108 69 111 55 111C41 111 32 108 32 97C32 83 41 69 55 69Z"
          fill={color.fill}
          stroke={color.stroke}
          strokeWidth="3.4"
        />
        <ellipse cx="55" cy="95" rx="12" ry="13" fill={color.tint} />

        {/* Long bunny feet */}
        <ellipse cx="40" cy="109" rx="10" ry="5.5" fill={color.fill} stroke={color.stroke} strokeWidth="3.2" />
        <ellipse cx="69" cy="109" rx="10" ry="5.5" fill={color.fill} stroke={color.stroke} strokeWidth="3.2" />

        {/* Neat front paws tucked over tummy */}
        <ellipse cx="47" cy="86" rx="5.5" ry="7.5" transform="rotate(14 47 86)" fill={color.fill} stroke={color.stroke} strokeWidth="2.6" />
        <ellipse cx="63" cy="86" rx="5.5" ry="7.5" transform="rotate(-14 63 86)" fill={color.fill} stroke={color.stroke} strokeWidth="2.6" />

        {/* Slim oval head */}
        <ellipse cx="55" cy="54" rx="20" ry="18.5" fill={color.fill} stroke={color.stroke} strokeWidth="3.4" />
        <ellipse cx="55" cy="61" rx="11" ry="7.5" fill={color.tint} />

        {/* Eyes */}
        <circle cx="47" cy="51" r="3.6" fill={DARK_INK} />
        <circle cx="63" cy="51" r="3.6" fill={DARK_INK} />
        <circle cx="48.2" cy="49.7" r="1.3" fill="#FFFFFF" />
        <circle cx="64.2" cy="49.7" r="1.3" fill="#FFFFFF" />

        {/* Outlined pink nose & cute toothless smile */}
        <path
          d="M50.5 57.5C50.5 55 59.5 55 59.5 57.5C59.5 59.5 57 61.5 55 61.5C53 61.5 50.5 59.5 50.5 57.5Z"
          fill={BUNNY_NOSE}
          stroke={DARK_INK}
          strokeWidth="1.8"
        />
        <path d="M55 61V62.6" stroke={DARK_INK} strokeWidth="2.1" strokeLinecap="round" />
        <path d="M48.5 62.5Q51.8 66 55 62.6Q58.2 66 61.5 62.5" fill="none" stroke={DARK_INK} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

        {suspect.hasGlasses && (
          <GlassesOverlay leftX={47} rightX={63} y={51} radius={7.5} armLeft={35} armRight={75} strokeWidth={3.2} />
        )}
        {suspect.hasHat && (
          <DetectiveHat cx={55} brimY={38} brimRx={18} crownRx={12.5} crownHeight={14} />
        )}
      </svg>
    );
  }

  // Cat with dramatic curling striped tail
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className={cn('select-none', className)}>
      {/* Long S-curved striped tail curling high on right */}
      <path
        d="M68 100C92 100 104 86 98 68C94 56 104 42 96 36"
        fill="none"
        stroke={color.stroke}
        strokeWidth="13"
        strokeLinecap="round"
      />
      <path
        d="M68 100C92 100 104 86 98 68C94 56 104 42 96 36"
        fill="none"
        stroke={color.fill}
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      {/* Tail stripes centered on the curved tail */}
      <path d="M94 65L101 62M96 79L103 79M96 51L103 49" stroke={DARK_INK} strokeWidth="2.8" strokeLinecap="round" opacity="0.58" />

      {/* Slender seated cat body */}
      <path
        d="M52 67C65 67 74 82 74 99C74 109 67 111 52 111C37 111 30 109 30 99C30 82 39 67 52 67Z"
        fill={color.fill}
        stroke={color.stroke}
        strokeWidth="3.4"
      />
      <ellipse cx="52" cy="92" rx="10" ry="13" fill={color.tint} />

      {/* Front paws side-by-side */}
      <path d="M43 111V91" stroke={color.stroke} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M61 111V91" stroke={color.stroke} strokeWidth="2.5" strokeLinecap="round" />
      <ellipse cx="47" cy="110" rx="5.5" ry="4" fill={color.fill} stroke={color.stroke} strokeWidth="2.6" />
      <ellipse cx="57" cy="110" rx="5.5" ry="4" fill={color.fill} stroke={color.stroke} strokeWidth="2.6" />

      {/* Sharp triangular ears */}
      <g stroke={color.stroke} strokeWidth="3.4" strokeLinejoin="round">
        <polygon points="30,49 27,20 47,36" fill={color.fill} />
        <polygon points="74,49 77,20 57,36" fill={color.fill} />
        <polygon points="34,45 32,27 44,37" fill={color.tint} strokeWidth="1.4" />
        <polygon points="70,45 72,27 60,37" fill={color.tint} strokeWidth="1.4" />
      </g>

      {/* Cat head */}
      <ellipse cx="52" cy="52" rx="23" ry="19" fill={color.fill} stroke={color.stroke} strokeWidth="3.4" />
      {/* Tabby forehead stripes */}
      <path d="M52 34V43M45 36L47 43M59 36L57 43" stroke={DARK_INK} strokeWidth="2.6" strokeLinecap="round" opacity="0.5" />
      <ellipse cx="52" cy="58" rx="10" ry="7.5" fill={color.tint} />

      {/* Eyes */}
      <ellipse cx="42" cy="49" rx="4.4" ry="3.8" fill="#FFFFFF" stroke={DARK_INK} strokeWidth="1.8" />
      <ellipse cx="62" cy="49" rx="4.4" ry="3.8" fill="#FFFFFF" stroke={DARK_INK} strokeWidth="1.8" />
      <ellipse cx="42.5" cy="49" rx="1.9" ry="3.2" fill={DARK_INK} />
      <ellipse cx="61.5" cy="49" rx="1.9" ry="3.2" fill={DARK_INK} />

      {/* Nose & ω mouth */}
      <polygon points="48.5,55 55.5,55 52,59.5" fill={DARK_INK} />
      <path d="M45 61Q48.5 65 52 59.5Q55.5 65 59 61" fill="none" stroke={DARK_INK} strokeWidth="2.1" strokeLinecap="round" />

      {/* Bold long whiskers */}
      <g stroke={DARK_INK} strokeWidth="2.2" strokeLinecap="round">
        <path d="M12 52L32 55" />
        <path d="M13 60L32 58" />
        <path d="M92 52L72 55" />
        <path d="M91 60L72 58" />
      </g>

      {suspect.hasGlasses && (
        <GlassesOverlay leftX={42} rightX={62} y={49} radius={8.2} armLeft={29} armRight={75} strokeWidth={3.2} />
      )}
      {suspect.hasHat && (
        <DetectiveHat cx={52} brimY={35} brimRx={18} crownRx={12.5} crownHeight={15} />
      )}
    </svg>
  );
}
