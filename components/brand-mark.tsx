import {useId} from 'react';

/**
 * Three Clues logo: a play button cut into three slices that get shorter left to right,
 * like a clue worth 300, then 200, then 100. White on the theme's brand gradient tile.
 * The gradient follows the --gz-* theme colors, so each theme recolors the logo.
 */
export function LogoSymbol({size = 40}: {size?: number}) {
  const id = useId().replace(/:/g, '');
  return <svg className="tc-logo-symbol" width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" style={{stopColor: 'var(--gz-c, #22d3ee)'}}/>
        <stop offset=".5" style={{stopColor: 'var(--gz-a, #3d63f5)'}}/>
        <stop offset="1" style={{stopColor: 'var(--gz-b, #a855f7)'}}/>
      </linearGradient>
      <clipPath id={`${id}-t`}><path d="M20 14.5c0-3 3.2-4.8 5.8-3.3l26.4 15.6c2.5 1.5 2.5 5.1 0 6.6L25.8 49c-2.6 1.5-5.8-.3-5.8-3.3z"/></clipPath>
    </defs>
    <rect width="64" height="64" rx="18" fill={`url(#${id}-g)`}/>
    <g clipPath={`url(#${id}-t)`} fill="#fff">
      <rect x="18" y="0" width="9.5" height="64"/>
      <rect x="31" y="0" width="9.5" height="64"/>
      <rect x="44" y="0" width="12" height="64"/>
    </g>
  </svg>;
}

export function BrandMark() {
  return <span className="tc-logo">
    <LogoSymbol size={42}/>
    <span className="tc-logo-word"><span>THREE</span>{" "}<span className="tc-logo-clues">CLUES</span></span>
  </span>;
}
