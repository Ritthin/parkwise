/** PARKWISE mark: a location pin whose window is a "P" — "find a place to park". */
export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 40 44" role="img" aria-label="PARKWISE logo">
      <defs>
        <linearGradient id="pwGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--logo-a)" />
          <stop offset="1" stopColor="var(--logo-b)" />
        </linearGradient>
      </defs>
      <path d="M20 42C20 42 4 27.5 4 16a16 16 0 0 1 32 0C36 27.5 20 42 20 42Z" fill="url(#pwGold)" />
      <path fillRule="evenodd" fill="var(--logo-ink)" d="M14.5 8.5h6.6a5.4 5.4 0 0 1 0 10.8H18v6.2h-3.5Zm3.5 3.3v4.2h2.9a2.1 2.1 0 0 0 0-4.2Z" />
      <path d="M11 33.5h18" stroke="var(--logo-b)" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="3 3" opacity=".0" />
    </svg>
  )
}

export function Logo() {
  return <span className="logo"><LogoMark /><span className="logo-word">PARK<span>WISE</span></span></span>
}
