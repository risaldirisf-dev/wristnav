import React from 'react';

interface AppLogoProps {
  size?: number;
  className?: string;
}

/**
 * Brand mark matching the Android adaptive launcher icon:
 * rounded smartwatch bezel + bright navigation arrow + emerald GPS dot.
 */
export const AppLogo: React.FC<AppLogoProps> = ({ size = 34, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 108 108"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="wn-logo-bg" x1="8" y1="8" x2="100" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1E3A8A" />
        <stop offset="52%" stopColor="#2563EB" />
        <stop offset="100%" stopColor="#0EA5E9" />
      </linearGradient>
    </defs>
    <rect width="108" height="108" rx="26" fill="url(#wn-logo-bg)" />
    <circle cx="54" cy="54" r="36" fill="#FFFFFF" fillOpacity="0.1" />
    <rect x="40" y="21" width="28" height="10" rx="3.5" fill="#FFFFFF" fillOpacity="0.22" />
    <rect x="40" y="77" width="28" height="10" rx="3.5" fill="#FFFFFF" fillOpacity="0.22" />
    <rect x="75.5" y="46" width="4.5" height="13" rx="2" fill="#E2E8F0" />
    <rect x="31" y="27" width="46" height="54" rx="12" fill="#FFFFFF" />
    <rect x="35" y="31" width="38" height="46" rx="9" fill="#0F172A" />
    <circle cx="54" cy="54" r="15" fill="#3B82F6" fillOpacity="0.22" />
    <path d="M54 39L64.5 64.5L54 58.8L43.5 64.5Z" fill="#38BDF8" />
    <path d="M54 39L64.5 64.5L54 58.8Z" fill="#FFFFFF" />
    <circle cx="65.5" cy="42" r="3.2" fill="#34D399" />
  </svg>
);
