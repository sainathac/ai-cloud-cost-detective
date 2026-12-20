export default function ProgressTracker({
  messages,
  running,
}: {
  messages: string[]
  running: boolean
}) {
  if (messages.length === 0 && !running) return null
  return (
    <section>
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
        Analysis Progress
      </h2>
      <ol className="space-y-2">
        {messages.map((m, i) => {
          const isLast = i === messages.length - 1
          const active = isLast && running
          return (
            <li
              key={i}
              className={`flex items-center gap-3 rounded-lg border px-4 py-2.5 text-sm transition-colors ${
                active
                  ? 'border-indigo-500/50 bg-indigo-500/10 ring-1 ring-indigo-500/40'
                  : 'border-emerald-500/30 bg-emerald-500/5'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                  active
                    ? 'bg-indigo-500/20 text-indigo-300'
                    : 'bg-emerald-500/15 text-emerald-400'
                }`}
                aria-hidden
              >
                {active ? (
                  <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent" />
                ) : (
                  '✓'
                )}
              </span>
              <span className={active ? 'font-medium text-zinc-100' : 'text-zinc-300'}>
                {m}
              </span>
              {active && (
                <span className="ml-auto text-xs text-indigo-300/80">in progress…</span>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
