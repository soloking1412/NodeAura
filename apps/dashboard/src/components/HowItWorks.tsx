const steps = [
  {
    n: '01',
    title: 'Install the App',
    desc: 'Download NodeAura on Android or iOS. Connect your EVM wallet or we generate one for you in-app.',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round"
          d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 8.25h3m-3 3h3m-3 3h3" />
      </svg>
    ),
    accent: 'text-indigo-400',
    glow: 'group-hover:shadow-indigo-500/10',
  },
  {
    n: '02',
    title: 'Connect & Go',
    desc: 'Toggle your node on. The app runs silently in the background — WiFi-only, auto-pauses below 20% battery.',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round"
          d="M5.636 5.636a9 9 0 1012.728 0M12 3v9" />
      </svg>
    ),
    accent: 'text-emerald-400',
    glow: 'group-hover:shadow-emerald-500/10',
  },
  {
    n: '03',
    title: 'Bandwidth is Routed',
    desc: 'AI companies and proxy buyers route traffic through your residential IP. Each request earns you USDC.',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round"
          d="M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
      </svg>
    ),
    accent: 'text-purple-400',
    glow: 'group-hover:shadow-purple-500/10',
  },
  {
    n: '04',
    title: 'Claim Weekly',
    desc: 'Every Sunday, rewards are distributed on-chain via smart contract. Withdraw to USDC wallet, PayPal, UPI, or gift card.',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round"
          d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    accent: 'text-amber-400',
    glow: 'group-hover:shadow-amber-500/10',
  },
];

const badges = [
  { icon: '🛡️', text: 'WiFi-only by default' },
  { icon: '🔐', text: 'peaq Machine DID verified' },
  { icon: '⚡', text: '500 MB/day cap (configurable)' },
  { icon: '🔋', text: 'Auto-pauses below 20% battery' },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="py-20 px-4">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight mb-4">
            How It Works
          </h2>
          <p className="text-slate-400 text-base sm:text-lg max-w-xl mx-auto">
            Four steps from download to earning USDC
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 mb-10">
          {steps.map((step) => (
            <div
              key={step.n}
              className={`group relative p-6 rounded-2xl border border-white/6 bg-white/3
                hover:border-white/12 hover:bg-white/5 hover:shadow-xl ${step.glow} transition-all`}
            >
              <div className="flex items-start gap-4">
                <div className={`shrink-0 w-11 h-11 rounded-xl bg-white/5 border border-white/8
                  flex items-center justify-center ${step.accent}`}>
                  {step.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2.5 mb-2">
                    <span className={`text-[10px] font-mono font-bold ${step.accent} opacity-70`}>{step.n}</span>
                    <h3 className="font-bold text-sm sm:text-base">{step.title}</h3>
                  </div>
                  <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">{step.desc}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-emerald-500/15 bg-emerald-500/5 px-6 py-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {badges.map(({ icon, text }) => (
              <div key={text} className="flex items-center gap-2 text-xs text-slate-400">
                <span>{icon}</span>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
