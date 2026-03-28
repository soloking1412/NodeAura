const SPLIT = [
  { pct: '60%', label: 'Node Operators', sub: 'That\'s you', color: 'bg-indigo-500', text: 'text-indigo-400', w: 'w-[60%]', from: 'from-indigo-600', to: 'to-indigo-400' },
  { pct: '30%', label: 'Protocol Treasury', sub: 'Operations & growth', color: 'bg-purple-500', text: 'text-purple-400', w: 'w-[30%]', from: 'from-purple-600', to: 'to-purple-400' },
  { pct: '10%', label: 'peaq Ecosystem', sub: 'Network fund', color: 'bg-emerald-500', text: 'text-emerald-400', w: 'w-[10%]', from: 'from-emerald-600', to: 'to-emerald-400' },
];

const PLANS = [
  {
    plan: 'Starter',
    price: '$4.00',
    unit: '/GB',
    features: ['1,000 req / min rate limit', 'Any-country routing', 'REST API access', 'Email support'],
    highlight: false,
  },
  {
    plan: 'Growth',
    price: '$3.00',
    unit: '/GB',
    features: ['5,000 req / min rate limit', 'Geo-targeted routing', 'Priority node selection', 'Slack support'],
    highlight: true,
  },
  {
    plan: 'Enterprise',
    price: '$2.00',
    unit: '/GB',
    features: ['Unlimited rate limits', 'Dedicated node pools', '99.9% uptime SLA', 'Dedicated account manager'],
    highlight: false,
  },
];

export function RevenueModel() {
  return (
    <section id="pricing" className="py-20 px-4 border-t border-white/6">
      <div className="max-w-5xl mx-auto">

        <div className="text-center mb-14">
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight mb-4">
            Revenue Split
          </h2>
          <p className="text-slate-400 text-base sm:text-lg max-w-xl mx-auto">
            Every dollar earned by the network is split transparently on-chain
          </p>
        </div>

        {/* Bar */}
        <div className="mb-10">
          <div className="h-3 rounded-full overflow-hidden flex gap-px mb-5">
            {SPLIT.map(s => (
              <div key={s.pct} className={`${s.w} bg-gradient-to-r ${s.from} ${s.to}`} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            {SPLIT.map(s => (
              <div key={s.pct} className="flex items-center gap-2.5">
                <div className={`w-2.5 h-2.5 rounded-full ${s.color}`} />
                <span className={`text-sm font-bold ${s.text}`}>{s.pct}</span>
                <span className="text-sm text-slate-400">{s.label}</span>
                <span className="text-xs text-slate-600">— {s.sub}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Pricing cards */}
        <div className="grid md:grid-cols-3 gap-4 mb-12">
          {PLANS.map(plan => (
            <div
              key={plan.plan}
              className={`relative p-6 rounded-2xl border transition-all ${
                plan.highlight
                  ? 'border-indigo-500/40 bg-indigo-500/5 shadow-[0_0_40px_rgba(99,102,241,0.08)]'
                  : 'border-white/6 bg-white/3 hover:border-white/12 hover:bg-white/5'
              }`}
            >
              {plan.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full
                  bg-indigo-600 text-[10px] font-bold text-white uppercase tracking-widest whitespace-nowrap">
                  Most Popular
                </div>
              )}

              <div className="text-base font-bold mb-1">{plan.plan}</div>
              <div className="flex items-end gap-1 mb-6">
                <span className="text-4xl font-extrabold">{plan.price}</span>
                <span className="text-slate-500 text-sm pb-1.5">{plan.unit}</span>
              </div>

              <ul className="space-y-2.5 mb-6">
                {plan.features.map(f => (
                  <li key={f} className="flex items-center gap-2.5 text-sm text-slate-400">
                    <svg className="w-4 h-4 text-emerald-500 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                    {f}
                  </li>
                ))}
              </ul>

              <a
                href="mailto:b2b@nodeaura.io"
                className={`block text-center py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  plan.highlight
                    ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                    : 'border border-white/10 hover:border-indigo-500/40 text-slate-400 hover:text-white'
                }`}
              >
                Get Started
              </a>
            </div>
          ))}
        </div>

        {/* API snippet */}
        <div className="rounded-2xl border border-white/6 bg-[#0d0d12] overflow-hidden">
          <div className="flex items-center gap-2 px-5 py-3 border-b border-white/6">
            <div className="w-3 h-3 rounded-full bg-red-500/70" />
            <div className="w-3 h-3 rounded-full bg-yellow-500/70" />
            <div className="w-3 h-3 rounded-full bg-emerald-500/70" />
            <span className="ml-2 text-xs text-slate-600 font-mono">NodeAura API — quick start</span>
          </div>
          <pre className="text-xs sm:text-sm font-mono text-emerald-400 overflow-x-auto leading-relaxed px-5 py-5 whitespace-pre">
{`curl -X POST https://api.nodeaura.io/v1/proxy \\
  -H "X-API-Key: nodeaura_your_key" \\
  -H "Content-Type: application/json" \\
  -d '{"url": "https://target.com", "country": "IN"}'

# Response
{
  "success": true,
  "status": 200,
  "meta": {
    "nodeId": "nodeaura-3a4fb921",
    "latencyMs": 284,
    "bytesTransferred": 48291,
    "costUsd": 0.000180
  }
}`}
          </pre>
        </div>

      </div>
    </section>
  );
}
