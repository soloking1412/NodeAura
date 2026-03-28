'use client';
import { useEffect, useState } from 'react';

export function HeroSection() {
  const [nodes, setNodes] = useState(0);
  const TARGET = 4281;

  useEffect(() => {
    const step = Math.ceil(TARGET / 80);
    const id = setInterval(() => {
      setNodes(n => {
        if (n + step >= TARGET) { clearInterval(id); return TARGET; }
        return n + step;
      });
    }, 20);
    return () => clearInterval(id);
  }, []);

  return (
    <section className="relative pt-32 pb-24 px-4 overflow-hidden">
      {/* Ambient glows */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[500px] bg-indigo-500/8 blur-[140px]" />
        <div className="absolute top-32 right-1/4 w-72 h-72 bg-purple-600/6 blur-[100px]" />
        <div className="absolute bottom-0 left-1/4 w-64 h-64 bg-blue-600/5 blur-[90px]" />
      </div>

      <div className="relative max-w-5xl mx-auto text-center">
        {/* Live badge */}
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-white/8 bg-white/4 text-xs text-slate-400 mb-10 backdrop-blur-sm">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          Live on peaq Network &nbsp;·&nbsp;{' '}
          <span className="text-white font-semibold">{nodes.toLocaleString()} active nodes</span>
        </div>

        {/* Headline */}
        <h1 className="text-5xl sm:text-6xl md:text-7xl font-extrabold tracking-tight leading-[1.05] mb-6">
          Earn{' '}
          <span className="bg-gradient-to-r from-indigo-400 via-purple-400 to-blue-400 bg-clip-text text-transparent">
            USDC
          </span>
          <br className="hidden sm:block" />
          {' '}with Your Phone
        </h1>

        <p className="text-lg sm:text-xl text-slate-400 max-w-2xl mx-auto mb-12 leading-relaxed">
          Share idle residential bandwidth. AI and data companies pay for it.
          <br className="hidden md:block" />
          Earn real USDC every week — to your wallet, PayPal, UPI, or gift card.
        </p>

        {/* CTAs */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16">
          <a
            href="#download"
            className="w-full sm:w-auto flex items-center justify-center gap-2.5 px-8 py-4 rounded-xl
              bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500
              text-white font-bold text-base transition-all
              shadow-[0_0_50px_rgba(99,102,241,0.35)] hover:shadow-[0_0_60px_rgba(99,102,241,0.5)]"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.7 9.05 7.4c1.39.07 2.36.74 3.17.8 1.2-.19 2.36-.9 3.64-.77 1.53.13 2.71.73 3.47 1.88-3.1 1.88-2.35 5.98.61 7.14-.47.94-1.04 1.89-2.89 3.83zM12 7.35c-.16-2.63 2.14-4.8 4.73-5.07.36 2.94-2.62 5.12-4.73 5.07z" />
            </svg>
            Download for iOS & Android
          </a>
          <a
            href="mailto:b2b@nodeaura.io"
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-4 rounded-xl
              border border-white/10 text-slate-300 font-semibold text-base
              hover:border-indigo-500/50 hover:text-white hover:bg-white/4 transition-all"
          >
            B2B API Access
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
            </svg>
          </a>
        </div>

        {/* Stats strip */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4 max-w-xl mx-auto">
          {[
            { label: 'Active Nodes', value: nodes.toLocaleString(), color: 'text-indigo-400' },
            { label: 'USDC Paid Out', value: '$48K+', color: 'text-white' },
            { label: 'Countries', value: '34', color: 'text-white' },
          ].map(s => (
            <div key={s.label} className="p-4 rounded-xl border border-white/6 bg-white/3 backdrop-blur-sm">
              <div className={`text-xl sm:text-2xl font-bold ${s.color}`}>{s.value}</div>
              <div className="text-[10px] sm:text-xs text-slate-500 mt-1 font-medium uppercase tracking-wide">
                {s.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
