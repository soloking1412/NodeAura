'use client';
import Link from 'next/link';
import { useState } from 'react';

const NAV_LINKS = [
  { label: 'How It Works', href: '#how-it-works' },
  { label: 'B2B Pricing', href: '#pricing' },
  { label: 'Network', href: '#network' },
  { label: 'Docs', href: 'https://docs.nodeaura.io', external: true },
];

export function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <nav className="fixed top-0 inset-x-0 z-50 border-b border-white/6 bg-[#09090b]/80 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600
            flex items-center justify-center text-xs font-black text-white shadow-lg shadow-indigo-500/25">
            N
          </div>
          <span className="font-bold text-base tracking-tight">NodeAura</span>
        </Link>

        {/* Desktop links */}
        <div className="hidden md:flex items-center gap-6">
          {NAV_LINKS.map(({ label, href, external }) => (
            <a
              key={label}
              href={href}
              target={external ? '_blank' : undefined}
              rel={external ? 'noopener noreferrer' : undefined}
              className="text-sm text-slate-400 hover:text-white transition-colors"
            >
              {label}
            </a>
          ))}
        </div>

        {/* Desktop CTA */}
        <div className="hidden md:flex items-center gap-3">
          <a
            href="mailto:b2b@nodeaura.io"
            className="text-sm text-slate-400 hover:text-white transition-colors"
          >
            Contact Sales
          </a>
          <a
            href="#download"
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg
              bg-indigo-600 hover:bg-indigo-500 transition-colors text-sm font-semibold"
          >
            Download App
          </a>
        </div>

        {/* Mobile hamburger */}
        <button
          className="md:hidden text-slate-400 p-2 -mr-2 hover:text-white transition-colors"
          onClick={() => setOpen(o => !o)}
          aria-label="Toggle menu"
        >
          {open ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>
      </div>

      {/* Mobile drawer */}
      {open && (
        <div className="md:hidden bg-[#0f0f15] border-t border-white/6 px-4 pt-3 pb-5 flex flex-col gap-1">
          {NAV_LINKS.map(({ label, href, external }) => (
            <a
              key={label}
              href={href}
              target={external ? '_blank' : undefined}
              rel={external ? 'noopener noreferrer' : undefined}
              onClick={() => setOpen(false)}
              className="py-2.5 text-sm text-slate-400 hover:text-white transition-colors border-b border-white/4 last:border-0"
            >
              {label}
            </a>
          ))}
          <a
            href="#download"
            onClick={() => setOpen(false)}
            className="mt-3 text-center py-3 rounded-lg bg-indigo-600 text-sm font-bold text-white"
          >
            Download App
          </a>
        </div>
      )}
    </nav>
  );
}
