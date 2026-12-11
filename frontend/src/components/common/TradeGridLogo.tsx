import { useId } from "react";

interface TradeGridLogoProps {
  size?: number;
  className?: string;
}

export function TradeGridLogo({ size = 38, className = "" }: TradeGridLogoProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `tg-logo-bg-${uid}`;
  const borderId = `tg-logo-border-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`.trim()}
      aria-label="TradeGrid Monogram Logo"
      role="img"
    >
      <defs>
        <linearGradient id={bgId} x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4F46E5" />
          <stop offset="55%" stopColor="#3730A3" />
          <stop offset="100%" stopColor="#312E81" />
        </linearGradient>
        <linearGradient id={borderId} x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#818CF8" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#090D16" stopOpacity="0.85" />
        </linearGradient>
      </defs>

      {/* Obsidian / Indigo Rounded-Square Container */}
      <rect
        x="1.5"
        y="1.5"
        width="37"
        height="37"
        rx="9.5"
        fill={`url(#${bgId})`}
        stroke={`url(#${borderId})`}
        strokeWidth="1.5"
      />

      {/* Subtle architectural corner grid hairlines */}
      <path
        d="M27.5 1.5V12.5H38.5"
        stroke="#FFFFFF"
        strokeOpacity="0.1"
        strokeWidth="1"
      />

      {/* Geometric 'T' */}
      <path
        d="M7.5 9.5H24.5V13.3H17.8V28.5H13.8V13.3H7.5V9.5Z"
        fill="#FFFFFF"
      />

      {/* Interlocking Geometric 'G' */}
      <path
        d="M19.5 15.5H32V19H23V26H28.5V23.2H25.2V20.2H32V29.5H19.5V15.5Z"
        fill="#E0E7FF"
      />

      {/* Top-Right Emerald Grid-Node Accent Dot */}
      <circle cx="32.2" cy="7.8" r="4.4" fill="#090D16" fillOpacity="0.45" />
      <circle cx="32.2" cy="7.8" r="3" fill="#10B981" />
    </svg>
  );
}
