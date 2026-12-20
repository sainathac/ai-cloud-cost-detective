import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import type { ReportData, Severity } from '../api'

const severityStyles: Record<Severity, string> = {
  high: 'border-red-500/40 bg-red-500/10 text-red-400',
  medium: 'border-yellow-500/40 bg-yellow-500/10 text-yellow-400',
  low: 'border-green-500/40 bg-green-500/10 text-green-400',
}

const severityEdge: Record<Severity, string> = {
  high: 'border-l-red-500',
  medium: 'border-l-yellow-500',
  low: 'border-l-green-500',
}

const issueTypeLabels: Record<string, string> = {
  'over-provisioned': 'Over-provisioned',
  unused: 'Unused',
  misconfigured: 'Misconfigured',
  'wrong-pricing-tier': 'Wrong pricing tier',
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
      className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-300 opacity-0 transition-opacity group-hover:opacity-100"
    >
      {copied ? 'Copied!' : 'Copy'}
    </button>
  )
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="px-6 py-5">
      <div className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
        {label}
      </div>
      <div
        className={`mt-1.5 text-2xl font-semibold ${accent ? 'text-emerald-400' : 'text-zinc-50'}`}
      >
        {value}
      </div>
    </div>
  )
}

export default function Report() {
  const location = useLocation()
  const data = location.state as ReportData | null

  if (!data) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900 p-12 text-center">
        <p className="text-zinc-400">No report to show.</p>
        <Link
          to="/"
          className="mt-3 inline-block text-sm text-indigo-400 hover:text-indigo-300"
        >
          Run an analysis from the dashboard →
        </Link>
      </div>
    )
  }

  const { resource_group: rg, count, analysis } = data
  const issueCount = analysis.issues.length

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
          Analysis Report
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Resource group{' '}
          <span className="font-mono text-zinc-300">{rg}</span>
        </p>
      </div>

      <div className="grid grid-cols-1 divide-y divide-zinc-800 rounded-2xl border border-zinc-800 bg-zinc-900 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <Stat label="Resources scanned" value={String(count)} />
        <Stat label="Issues found" value={String(issueCount)} />
        <Stat label="Estimated savings" value={analysis.estimated_savings} accent />
      </div>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
          Summary
        </h2>
        <p className="text-sm leading-relaxed text-zinc-200">{analysis.summary}</p>
      </section>

      <section>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
          Issues ({issueCount})
        </h2>
        {issueCount === 0 && (
          <p className="rounded-2xl border border-zinc-800 bg-zinc-900 p-8 text-sm text-zinc-400">
            No issues found — this resource group looks well optimized. 🎉
          </p>
        )}
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {analysis.issues.map((issue, i) => {
            const typeLabel = issue.issue_type
              ? (issueTypeLabels[issue.issue_type] ?? issue.issue_type)
              : null
            return (
              <div
                key={i}
                className={`rounded-2xl border border-l-4 border-zinc-800 bg-zinc-900 p-5 ${severityEdge[issue.severity]}`}
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono text-sm text-zinc-300">
                    {issue.resource_name || 'general'}
                  </span>
                  {typeLabel && (
                    <span className="rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-xs font-medium text-zinc-300">
                      {typeLabel}
                    </span>
                  )}
                  <span
                    className={`ml-auto rounded-full border px-2.5 py-0.5 text-xs font-medium uppercase tracking-wide ${severityStyles[issue.severity]}`}
                  >
                    {issue.severity}
                  </span>
                </div>
                <h3 className="mt-2.5 font-medium text-zinc-50">{issue.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
                  {issue.description}
                </p>
                {issue.fix_command && (
                  <div className="group mt-4">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                        Suggested fix
                      </span>
                      <CopyButton text={issue.fix_command} />
                    </div>
                    <pre className="whitespace-pre-wrap break-words rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-emerald-300">
                      <code>{issue.fix_command}</code>
                    </pre>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
