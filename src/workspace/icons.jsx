import React, { useId } from 'react'

const paths = {
  mail: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm-2 2 10 7L22 7',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  eyeOff: 'm3 3 18 18M9 5.5a10 10 0 0 1 3-.5c6.5 0 10 7 10 7s-.9 1.8-2.7 3.6M6 7.3C3.4 9.3 2 12 2 12s3.5 7 10 7c1.7 0 3.1-.4 4.4-1M10 10a3 3 0 0 0 4 4',
  logout: 'M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5M9 12h12m-5-5 5 5-5 5',
  chat: 'M8 10h8M8 14h5M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-2 2v-9.5A8.5 8.5 0 0 1 10.5 4H13a8 8 0 0 1 8 7.5Z',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8ZM14 2v6h6M8 13h8M8 17h6',
  folder: 'M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
  clock: 'M12 8v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  star: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z',
  layers: 'm12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5',
  search: 'm21 21-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  upload: 'M12 16V4m-5 5 5-5 5 5M4 15v5h16v-5',
  cloud: 'M8 17H6a4 4 0 0 1-.7-7.9 7 7 0 0 1 13.4 0A4 4 0 0 1 18 17h-2M12 21V11m-4 4 4-4 4 4',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  more: 'M4 12h.01M12 12h.01M20 12h.01',
  chevron: 'm9 5 7 7-7 7',
  down: 'm6 9 6 6 6-6',
  back: 'm10 5-7 7 7 7M3 12h18',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  external: 'M14 3h7v7m0-7L10 14M10 3H4v17h17v-6',
  grid: 'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01',
  plus: 'M12 4v16M4 12h16',
  close: 'm5 5 14 14M5 19 19 5',
  check: 'm5 12 4 4L19 6',
  settings: 'M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1Zm7 9a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  user: 'M20 21a8 8 0 0 0-16 0M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  image: 'M3 3h18v18H3Zm0 14 6-6 7 10m-3-4 4-4 4 4M16 7h.01',
  paperclip: 'm8 13 6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7L13 2',
  send: 'm22 2-7 20-4-9L2 9Zm0 0L11 13',
  mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0Zm-4 6v1a7 7 0 0 0 14 0v-1M12 19v3m-4 0h8',
  code: 'm8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18',
  academic: 'm2 9 10-5 10 5-10 5Zm4 3v6c4 3 8 3 12 0v-6m4-3v8',
  database: 'M20 5c0 2-4 3-8 3S4 7 4 5s4-3 8-3 8 1 8 3ZM4 5v14c0 2 4 3 8 3s8-1 8-3V5M4 12c0 2 4 3 8 3s8-1 8-3',
  briefcase: 'M9 6V3h6v3M3 6h18v15H3Zm0 7h18m-11-2v4h4v-4',
  chart: 'M4 21V11h3v10Zm7 0V3h3v18Zm7 0V7h3v14Z',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  pin: 'M16 3H8m1 0v6l-4 4v2h14v-2l-4-4V3M12 15v7',
  unpin: 'm3 3 18 18M9 3h7m-1 0v6l4 4v2h-3M9 9l-4 4v2h7m0 0v7',
  edit: 'm16 3 5 5-12 12-6 1 1-6Zm-2 2 5 5',
  shield: 'm12 2 9 4v6c0 5-5 9-9 10-4-1-9-5-9-10V6Zm-4 10 3 3 5-6',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v12H5Zm7 4v4',
  moon: 'M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10Z',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  menu: 'M3 5h18M3 12h18M3 19h18',
  collapse: 'M9 3v18M3 3h18v18H3Zm12 5-4 4 4 4',
  chevronsRight: 'M5 6l6 6-6 6M13 6l6 6-6 6',
  sparkles: 'm12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4',
  zoomIn: 'M7 10h6m-3-3v6m6 3 5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  zoomOut: 'M7 10h6m3 6 5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  expand: 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',
  info: 'M12 11v6m0-10h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  retry: 'M3 10a9 9 0 1 1 2 8M3 3v7h7',
}

export function GlassIcon({ name, size = 30, className = '', edgeColor, ...props }) {
  const id = useId().replace(/:/g, '')
  const path = paths[name] || paths.file
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round" className={`glass-icon ${className}`} aria-hidden="true" {...props}>
    <defs>
      <linearGradient id={`${id}-edge`} x1="3" y1="2" x2="21" y2="23" gradientUnits="userSpaceOnUse"><stop stopColor="#fff" /><stop offset=".35" stopColor="#e8e8e8" /><stop offset=".55" stopColor="#969696" /><stop offset=".78" stopColor="#fafafa" /><stop offset="1" stopColor="#c8c8c8" /></linearGradient>
      <linearGradient id={`${id}-fill`} x1="4" y1="3" x2="18" y2="22" gradientUnits="userSpaceOnUse"><stop stopColor="#fff" stopOpacity=".22" /><stop offset=".48" stopColor="#fff" stopOpacity=".025" /><stop offset="1" stopColor="#fff" stopOpacity=".09" /></linearGradient>
    </defs>
    <path d={path} stroke="#050b16" strokeOpacity=".5" strokeWidth="2.5" transform="translate(0 .65)" />
    <path d={path} fill={`url(#${id}-fill)`} stroke={edgeColor ?? `url(#${id}-edge)`} strokeWidth="1.6" />
  </svg>
}

export default function Icon({ name, size = 20, className = '', ...props }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" {...props}>{name === 'more' ? <g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></g> : <path d={paths[name] || paths.file} />}</svg>
}
