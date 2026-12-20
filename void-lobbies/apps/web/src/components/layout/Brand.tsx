import { Link } from 'react-router-dom';

export function BrandMark({ className = 'h-7 w-7' }: { className?: string }) {
  // A ring with a gap: the "void" the lobby opens into.
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden>
      <path d="M16 3a13 13 0 1 0 13 13" stroke="rgb(var(--accent))" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="16" cy="16" r="3.2" fill="rgb(var(--text))" />
    </svg>
  );
}

export function Brand({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="flex items-center gap-2.5" aria-label="VOID LOBBIES home">
      <BrandMark />
      <span className="font-display text-lg font-bold tracking-wide">VOID LOBBIES</span>
    </Link>
  );
}
