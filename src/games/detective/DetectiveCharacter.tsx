/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { LOGIC_COLORS } from '../../shared/game/logic/logicPalette';
import { cn } from '../../shared/ui';
import type { DetectiveSuspect } from './detectiveLogic';

export function DetectiveCharacter({
  suspect,
  className,
}: {
  suspect: DetectiveSuspect;
  className?: string;
}) {
  const color = LOGIC_COLORS[suspect.color];

  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={cn('select-none', className)}
    >
      {/* Ears behind head */}
      {suspect.species === 'bear' && (
        <g>
          <circle cx="27" cy="30" r="11" fill={color.fill} stroke={color.stroke} strokeWidth="3.5" />
          <circle cx="73" cy="30" r="11" fill={color.fill} stroke={color.stroke} strokeWidth="3.5" />
          <circle cx="27" cy="30" r="5.5" fill={color.tint} />
          <circle cx="73" cy="30" r="5.5" fill={color.tint} />
        </g>
      )}

      {suspect.species === 'bunny' && (
        <g>
          <ellipse cx="36" cy="20" rx="8.5" ry="20" transform="rotate(-8 36 20)" fill={color.fill} stroke={color.stroke} strokeWidth="3.5" />
          <ellipse cx="64" cy="20" rx="8.5" ry="20" transform="rotate(8 64 20)" fill={color.fill} stroke={color.stroke} strokeWidth="3.5" />
          <ellipse cx="36" cy="21" rx="4" ry="13" transform="rotate(-8 36 21)" fill={color.tint} />
          <ellipse cx="64" cy="21" rx="4" ry="13" transform="rotate(8 64 21)" fill={color.tint} />
        </g>
      )}

      {suspect.species === 'cat' && (
        <g>
          <polygon points="22,44 26,15 44,32" fill={color.fill} stroke={color.stroke} strokeWidth="3.5" strokeLinejoin="round" />
          <polygon points="78,44 74,15 56,32" fill={color.fill} stroke={color.stroke} strokeWidth="3.5" strokeLinejoin="round" />
          <polygon points="27,39 29,22 39,33" fill={color.tint} />
          <polygon points="73,39 71,22 61,33" fill={color.tint} />
        </g>
      )}

      {/* Main head */}
      <ellipse cx="50" cy="58" rx="28" ry="26" fill={color.fill} stroke={color.stroke} strokeWidth="3.5" />

      {/* Warm muzzle patch */}
      <ellipse cx="50" cy="66" rx="14" ry="10" fill={color.tint} />

      {/* Eyes */}
      <circle cx="39" cy="52" r="4" fill="#1E293B" />
      <circle cx="61" cy="52" r="4" fill="#1E293B" />
      <circle cx="40.3" cy="50.7" r="1.4" fill="#FFFFFF" />
      <circle cx="62.3" cy="50.7" r="1.4" fill="#FFFFFF" />

      {/* Glasses */}
      {suspect.hasGlasses && (
        <g fill="none" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round">
          <circle cx="39" cy="52" r="8.5" fill="rgba(255,255,255,0.22)" />
          <circle cx="61" cy="52" r="8.5" fill="rgba(255,255,255,0.22)" />
          <path d="M47.5 52h5" />
          <path d="M23 50l7.5 1.5M77 50l-7.5 1.5" />
        </g>
      )}

      {/* Nose & friendly smile */}
      <ellipse cx="50" cy="62" rx="4.2" ry="3" fill={suspect.species === 'bunny' ? '#EC4899' : '#1E293B'} />
      <path d="M44 68q6 5 12 0" fill="none" stroke="#1E293B" strokeWidth="2.6" strokeLinecap="round" />

      {/* Cat whiskers */}
      {suspect.species === 'cat' && (
        <g stroke={color.stroke} strokeWidth="2.2" strokeLinecap="round">
          <path d="M18 60l11 2M18 67l11-1" />
          <path d="M82 60l-11 2M82 67l-11-1" />
        </g>
      )}

      {/* Detective hat */}
      {suspect.hasHat && (
        <g>
          <path
            d="M32 34c0-11 8-18 18-18s18 7 18 18z"
            fill="#1E293B"
            stroke="#0F172A"
            strokeWidth="2.5"
          />
          <rect x="33" y="29" width="34" height="5" rx="2" fill="#F59E0B" />
          <ellipse cx="50" cy="35" rx="26" ry="4.5" fill="#1E293B" stroke="#0F172A" strokeWidth="2.2" />
        </g>
      )}
    </svg>
  );
}
