import type { ReactNode } from 'react'

/**
 * Split-screen auth shell: brand panel on the left (large screens only),
 * form centered in the right half. Stacks to form-only below lg.
 */
export default function AuthLayout({
  headline,
  subtitle,
  children,
}: {
  headline: string
  subtitle: string
  children: ReactNode
}) {
  return (
    <div className="flex min-h-screen bg-zinc-950">
      <div
        className="relative hidden w-1/2 flex-col justify-between overflow-hidden border-r border-zinc-800 p-10 lg:flex"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 70% 50% at 20% 90%, rgba(79,70,229,0.16), transparent 60%)',
        }}
      >
        <div className="flex items-center gap-2 font-semibold tracking-tight text-zinc-50">
          <span aria-hidden>🔍</span>
          AI Cloud Cost Detective
        </div>

        <div className="max-w-lg">
          <h2 className="text-4xl font-semibold leading-tight tracking-tight text-zinc-50">
            {headline}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-zinc-400">{subtitle}</p>
          <ul className="mt-8 space-y-3 text-sm text-zinc-300">
            <li className="flex items-center gap-2.5">
              <span className="text-emerald-400" aria-hidden>
                ✓
              </span>
              Live scan progress, streamed as it happens
            </li>
            <li className="flex items-center gap-2.5">
              <span className="text-emerald-400" aria-hidden>
                ✓
              </span>
              Severity-ranked issues with estimated savings
            </li>
            <li className="flex items-center gap-2.5">
              <span className="text-emerald-400" aria-hidden>
                ✓
              </span>
              Copy-ready Azure CLI fix commands
            </li>
          </ul>
        </div>

        <p className="text-xs text-zinc-600">
          Reads your Azure subscription through the Azure CLI — nothing leaves your
          machine except the analysis itself.
        </p>
      </div>

      <div className="flex w-full items-center justify-center px-6 py-12 lg:w-1/2">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  )
}
