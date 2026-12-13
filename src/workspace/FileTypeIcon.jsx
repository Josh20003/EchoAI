import React, { useId } from 'react'

const palettes = {
  PDF: ['#ff9eb8', '#f4507c', '#c62356'],
  DOCX: ['#a5ceff', '#548cf5', '#2b52ba'],
  XLSX: ['#99edcb', '#36c795', '#16835f'],
  PPTX: ['#ffdb9f', '#ffac4c', '#d06a25'],
  Images: ['#e8b0ff', '#ba67f1', '#7e35bd'],
  CSV: ['#a1e6e1', '#44b6b6', '#247a87'],
  Text: ['#d6d9ed', '#929bbd', '#596581'],
}

export default function FileTypeIcon({ type = 'FILE' }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const extension = type.toUpperCase()
  const image = ['PNG', 'JPG', 'JPEG', 'WEBP', 'SVG', 'GIF'].includes(extension)
  const [light, mid, dark] = palettes[image ? 'Images' : extension] || palettes.Text
  let symbol
  if (image) symbol = <><rect x="19" y="18" width="26" height="21" rx="3" /><circle cx="37" cy="24" r="2" fill="currentColor" stroke="none" /><path d="m20 34 7-8 7 8 5-5 5 6" /></>
  else if (['XLSX', 'CSV'].includes(extension)) symbol = <><rect x="19" y="18" width="26" height="22" rx="3" /><path d="M19 25h26M19 32h26M28 25v15m8-15v15" /><path d="M22 21.5h8" opacity=".55" /></>
  else if (extension === 'PPTX') symbol = <><rect x="18" y="18" width="28" height="20" rx="3" /><path d="M32 38v4m-6 0h12M37 23h5m-5 4h5m-5 4h3" /><path d="M29 23a6 6 0 1 0 6 6h-6Z" fill="currentColor" fillOpacity=".2" /><path d="M31 21v6h6a6 6 0 0 0-6-6Z" fill="currentColor" stroke="none" /></>
  else if (extension === 'PDF') symbol = <><path d="M26 18h13m-13 5h13m-13 5h9" opacity=".8" /><path d="M23 35c4-6 6-9 7-8 2 1-1 10-3 10-1 0-1-3 2-4 3-2 8-1 12 1" /></>
  else if (extension === 'DOCX') symbol = <><path d="M26 19h15m-15 6h15m-15 6h15m-15 6h9" /><rect x="16" y="21" width="15" height="17" rx="3" fill={dark} stroke="#ffffff45" /><path d="m19 26 2 8 2.5-6 2.5 6 2-8" strokeWidth="1.5" /></>
  else if (extension === 'MD') symbol = <><path d="M22 20v16m7-16v16m-10-11h13m-13 6h13m4-2 4 5 4-5m-4-9v14" /></>
  else symbol = <><path d="M22 20h20m-20 6h20m-20 6h20m-20 6h12" /><path d="M22 20h4" strokeWidth="2.6" /></>

  return <svg className="file-type-art" viewBox="0 0 64 72" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-paper`} x1="10" y1="4" x2="52" y2="65" gradientUnits="userSpaceOnUse"><stop stopColor={light} /><stop offset=".45" stopColor={mid} /><stop offset="1" stopColor={dark} /></linearGradient>
      <linearGradient id={`${id}-fold`} x1="42" y1="5" x2="53" y2="18" gradientUnits="userSpaceOnUse"><stop stopColor="#ffffffb3" /><stop offset="1" stopColor="#ffffff33" /></linearGradient>
      <linearGradient id={`${id}-label`} x1="8" y1="46" x2="55" y2="64" gradientUnits="userSpaceOnUse"><stop stopColor={dark} /><stop offset="1" stopColor={mid} /></linearGradient>
    </defs>
    <path d="M17 5h23l13 13v39a6 6 0 0 1-6 6H17a6 6 0 0 1-6-6V11a6 6 0 0 1 6-6Z" fill={`url(#${id}-paper)`} stroke="#ffffff38" />
    <path d="M40 5v9a4 4 0 0 0 4 4h9" fill={`url(#${id}-fold)`} />
    <path d="M17 6h22M12 12v42" stroke="white" strokeOpacity=".22" strokeLinecap="round" />
    <g stroke="currentColor" color="#fff" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{symbol}</g>
    <rect x="6" y="45" width="50" height="20" rx="6" fill="#080615" fillOpacity=".13" transform="translate(1 2)" />
    <rect x="6" y="44" width="50" height="20" rx="6" fill={`url(#${id}-label)`} stroke="#ffffff40" strokeWidth=".8" />
    <path d="M12 45h38" stroke="#ffffff25" strokeLinecap="round" />
    <text x="31" y="57.5" fill="white" textAnchor="middle" fontFamily="-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" fontSize="10" fontWeight="750" letterSpacing=".7">{extension.slice(0, 4)}</text>
  </svg>
}
