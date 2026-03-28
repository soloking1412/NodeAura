export function Footer() {
  const year = new Date().getFullYear();

  const cols = [
    {
      title: 'Product',
      links: [
        { label: 'How It Works', href: '#how-it-works' },
        { label: 'Download App', href: '#download' },
        { label: 'B2B Pricing', href: '#pricing' },
        { label: 'Roadmap', href: '#' },
      ],
    },
    {
      title: 'Developers',
      links: [
        { label: 'API Docs', href: '#' },
        { label: 'GitHub', href: 'https://github.com/nodeaura' },
        { label: 'Smart Contracts', href: '#' },
        { label: 'Contact B2B', href: 'mailto:b2b@nodeaura.io' },
      ],
    },
    {
      title: 'Community',
      links: [
        { label: 'Discord', href: '#' },
        { label: 'Twitter / X', href: 'https://twitter.com/nodeaura' },
        { label: 'Telegram', href: '#' },
        { label: 'peaq Ecosystem', href: 'https://peaq.network' },
      ],
    },
  ];

  return (
    <footer className="border-t border-white/6 py-14 px-4">
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 md:gap-10 mb-12">
          <div className="col-span-2 md:col-span-1">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600
                flex items-center justify-center text-xs font-black">N</div>
              <span className="font-bold text-sm">NodeAura</span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed max-w-[220px]">
              DePIN bandwidth protocol on peaq network. Share idle bandwidth, earn USDC.
            </p>
          </div>

          {cols.map(col => (
            <div key={col.title}>
              <div className="text-xs font-semibold text-white uppercase tracking-widest mb-4">{col.title}</div>
              <ul className="space-y-2.5">
                {col.links.map(({ label, href }) => (
                  <li key={label}>
                    <a href={href} className="text-xs text-slate-500 hover:text-white transition-colors">
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-8 border-t border-white/6">
          <p className="text-xs text-slate-600">© {year} NodeAura. Built on peaq.</p>
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            All systems operational
          </div>
        </div>
      </div>
    </footer>
  );
}
