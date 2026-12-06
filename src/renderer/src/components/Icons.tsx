import type { SVGProps } from 'react'

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'width' | 'height'> {
  size?: number
}

function iconProps({ size = 20, ...rest }: IconProps): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.7,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    ...rest
  }
}

export function LogoMark({ size = 24 }: IconProps): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="logo-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8fe3ff" />
          <stop offset="1" stopColor="#2f8fd8" />
        </linearGradient>
        <linearGradient id="logo-b" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe28a" />
          <stop offset="1" stopColor="#f2a33c" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="13" height="13" rx="3.4" fill="url(#logo-a)" />
      <rect x="17" y="2" width="13" height="13" rx="3.4" fill="url(#logo-b)" opacity="0.95" />
      <rect x="2" y="17" width="13" height="13" rx="3.4" fill="url(#logo-b)" opacity="0.95" />
      <rect x="17" y="17" width="13" height="13" rx="3.4" fill="url(#logo-a)" />
      <path d="M7 9.5h3M8.5 8v3" stroke="#082033" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

export function SearchIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.2" />
      <path d="m15.4 15.4 4.3 4.3" />
    </svg>
  )
}

export function PlusIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function FolderIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h4l2 2.4h7A2 2 0 0 1 20.5 10v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z" />
    </svg>
  )
}

export function SettingsIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <circle cx="12" cy="12" r="3.1" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06A2 2 0 1 1 7.03 4.14l.06.06A1.7 1.7 0 0 0 8.96 4.5H9a1.7 1.7 0 0 0 1-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.56 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z" />
    </svg>
  )
}

export function BackIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  )
}

export function RefreshIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <path d="M20 11a8 8 0 1 0-.6 4.2" />
      <path d="M20 4v7h-7" />
    </svg>
  )
}

export function TrashIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12" />
    </svg>
  )
}

export function MoreIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <circle cx="5.5" cy="12" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="18.5" cy="12" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function CloseIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  )
}

export function MinimizeIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <path d="M5 12h14" />
    </svg>
  )
}

export function MaximizeIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="1.4" />
    </svg>
  )
}

export function RestoreIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <rect x="5" y="8" width="10" height="10" rx="1.2" />
      <path d="M9 8V5.6A1.6 1.6 0 0 1 10.6 4H18a2 2 0 0 1 2 2v7.4A1.6 1.6 0 0 1 18.4 15H16" />
    </svg>
  )
}

export function FullscreenIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <path d="M9 4H4v5M15 4h5v5M20 15v5h-5M4 15v5h5" />
    </svg>
  )
}

export function ExitFullscreenIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <path d="M4 9h5V4M20 9h-5V4M15 20v-5h5M9 20v-5H4" />
    </svg>
  )
}

export function SparkIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9Z" />
      <path d="M18.5 16.5 19.2 19l2.3.8-2.3.8-.7 2.4" opacity="0.7" />
    </svg>
  )
}

export function SolitaireIcon({ size = 48 }: IconProps): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <g transform="rotate(-13 18 27)">
        <rect x="7" y="13" width="21" height="29" rx="3.6" fill="#f7fbff" stroke="#9fc6e4" strokeWidth="1.2" />
        <text x="11" y="21" fontSize="7" fontWeight="700" fill="#1b3b57" fontFamily="Segoe UI, sans-serif">A</text>
        <text x="22" y="37" fontSize="14" fill="#1b3b57" textAnchor="middle" fontFamily="Segoe UI Symbol, sans-serif">♠</text>
      </g>
      <g transform="rotate(9 31 25)">
        <rect x="21" y="9" width="21" height="29" rx="3.6" fill="#ffffff" stroke="#e9a8bd" strokeWidth="1.2" />
        <text x="25" y="17" fontSize="7" fontWeight="700" fill="#d81b60" fontFamily="Segoe UI, sans-serif">K</text>
        <text x="31.5" y="34" fontSize="16" fill="#d81b60" textAnchor="middle" fontFamily="Segoe UI Symbol, sans-serif">♥</text>
      </g>
    </svg>
  )
}

export function HeartsIcon({ size = 48 }: IconProps): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="8" y="7" width="32" height="34" rx="5" fill="#fff6f8" stroke="#f0b6c8" strokeWidth="1.2" />
      <text x="12" y="16" fontSize="8" fontWeight="700" fill="#d81b60" fontFamily="Segoe UI, sans-serif">Q</text>
      <path
        d="M24 36c-6.8-4.4-11-8.3-11-13a5.3 5.3 0 0 1 9.2-3.6L24 21l1.8-1.6A5.3 5.3 0 0 1 35 23c0 4.7-4.2 8.6-11 13Z"
        fill="#e83a6d"
      />
      <path d="M20 8.6 24 6l4 2.6-4 2.2Z" fill="#ffd166" stroke="#e2a300" strokeWidth="0.8" />
    </svg>
  )
}

export function MineIcon({ size = 48 }: IconProps): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="6" y="6" width="36" height="36" rx="8" fill="#0f2740" stroke="#3d6f9c" strokeWidth="1.2" />
      <g stroke="#7fd3f7" strokeWidth="2" strokeLinecap="round">
        <path d="M24 12v5M24 31v5M12 24h5M31 24h5M15.5 15.5l3.5 3.5M29 29l3.5 3.5M32.5 15.5 29 19M19 29l-3.5 3.5" />
      </g>
      <circle cx="24" cy="24" r="8" fill="#123a5c" stroke="#8fe3ff" strokeWidth="1.3" />
      <circle cx="21" cy="21" r="2.2" fill="#d7f4ff" opacity="0.9" />
    </svg>
  )
}

export function ReversiIcon({ size = 48 }: IconProps): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="6" y="6" width="36" height="36" rx="6" fill="#0d4a36" stroke="#2d8f6b" strokeWidth="1.2" />
      <g fill="none" stroke="#1f6b50" strokeWidth="1">
        <path d="M18 6v36M30 6v36M6 18h36M6 30h36" />
      </g>
      <circle cx="18" cy="18" r="5.2" fill="#0b1c16" stroke="#9ef0c8" strokeWidth="1" />
      <circle cx="30" cy="30" r="5.2" fill="#f2fff9" stroke="#bfe8d6" strokeWidth="1" />
    </svg>
  )
}

export function TrophyIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <path d="M8 5h8v5a4 4 0 0 1-8 0Z" />
      <path d="M8 7H5.5a2.5 2.5 0 0 0 2.5 3.5M16 7h2.5A2.5 2.5 0 0 1 16 10.5" />
      <path d="M12 14v3M9 20h6M10 17h4l.6 3H9.4Z" />
    </svg>
  )
}

export function PlayIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <path d="M8 5.5v13l10-6.5Z" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function DownloadIcon(props: IconProps): React.JSX.Element {
  return (
    <svg {...iconProps(props)} aria-hidden="true">
      <path d="M12 4v10M8 10.5 12 14l4-3.5M5 17v2h14v-2" />
    </svg>
  )
}
