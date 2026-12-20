import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, type HistoryRow, type ReportData } from '../api'
import ProgressTracker from '../components/ProgressTracker'

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
      {children}
    </h2>
  )
}

function RecentAnalyses() {
  const [rows, setRows] = useState<HistoryRow[]>([])
  const navigate = useNavigate()

  useEffect(() => {
    api<{ analyses: HistoryRow[] }>('/api/history')
      .then(d => setRows(d.analyses.slice(0, 8)))
      .catch(() => setRows([]))
  }, [])

  function open(row: HistoryRow) {
    navigate('/report', {
      state: {
        resource_group: row.resource_group,
        count: row.resources_scanned,
        analysis: row.analysis_result,
      },
    })
  }

  return (
    <aside className="flex flex-col gap-3 lg:sticky lg:top-24">
      <div className="flex items-baseline justify-between">
        <SectionLabel>Recent analyses</SectionLabel>
        {rows.length > 0 && (
          <Link
            to="/history"
            className="text-xs text-indigo-400 transition-colors hover:text-indigo-300"
          >
            View all →
          </Link>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-800 px-4 py-6 text-center text-sm text-zinc-500">
          No analyses yet — run your first one.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map(row => (
            <button
              key={row.id}
              onClick={() => open(row)}
              className="group rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-left transition-colors hover:border-zinc-700 hover:bg-zinc-900/70"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-sm text-zinc-200 group-hover:text-white">
                  {row.resource_group}
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    row.issues_found > 0
                      ? 'bg-amber-500/10 text-amber-400'
                      : 'bg-emerald-500/10 text-emerald-400'
                  }`}
                >
                  {row.issues_found} issue{row.issues_found === 1 ? '' : 's'}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-zinc-500">
                <span>{new Date(row.created_at).toLocaleDateString()}</span>
                <span className="text-emerald-400/90">
                  {row.estimated_savings ?? '—'}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </aside>
  )
}

export default function Dashboard() {
  const [groups, setGroups] = useState<string[]>([])
  const [selected, setSelected] = useState('')
  const [running, setRunning] = useState(false)
  const [messages, setMessages] = useState<string[]>([])
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const wsRef = useRef<WebSocket | null>(null)

  useEffect(() => {
    api<{ resource_groups: { name: string; location: string }[] }>(
      '/api/resource-groups',
    )
      .then(d => setGroups(d.resource_groups.map(g => g.name)))
      .catch(err => setError(err instanceof Error ? err.message : 'Failed to load'))
  }, [])

  useEffect(() => () => wsRef.current?.close(), [])

  async function run(e: FormEvent) {
    e.preventDefault()
    if (!selected || running) return
    setError('')
    setMessages([])
    setRunning(true)

    const analysisId = crypto.randomUUID()
    const ws = new WebSocket(`ws://localhost:8000/ws/progress/${analysisId}`)
    wsRef.current = ws
    ws.onmessage = ev => {
      const data = JSON.parse(ev.data) as { message: string }
      setMessages(prev => [...prev, data.message])
    }

    try {
      const result = await api<ReportData>('/api/analyze', {
        method: 'POST',
        body: JSON.stringify({ resource_group: selected, analysis_id: analysisId }),
      })
      navigate('/report', { state: result })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed')
      setRunning(false)
      ws.close()
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-3 lg:items-start">
      <div className="flex flex-col gap-6 lg:col-span-2">
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-8 text-center sm:p-10">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Run a cost analysis
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Pick an Azure resource group — we'll scan every resource and have AI
            identify cost-saving opportunities.
          </p>

          <form onSubmit={run} className="mx-auto mt-6 flex max-w-xl flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <select
                value={selected}
                onChange={e => setSelected(e.target.value)}
                className="h-11 w-full appearance-none rounded-lg border border-zinc-700 bg-zinc-950 pl-4 pr-10 text-sm text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">
                  {groups.length === 0
                    ? 'No resource groups found in your subscription'
                    : 'Select a resource group…'}
                </option>
                {groups.map(g => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <svg
                className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                  clipRule="evenodd"
                />
              </svg>
            </div>
            <button
              type="submit"
              disabled={!selected || running}
              className="flex h-11 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-6 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {running && (
                <span
                  aria-hidden
                  className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent"
                />
              )}
              {running ? 'Analyzing…' : 'Run Analysis'}
            </button>
          </form>

          <p className="mt-4 text-xs uppercase tracking-wide text-zinc-500">
            System Status:{' '}
            <span className={running ? 'text-indigo-400' : 'text-emerald-400'}>
              {running ? 'Analyzing' : 'Ready'}
            </span>
          </p>
        </section>

        {error && (
          <div
            role="alert"
            className="whitespace-pre-line rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        <ProgressTracker messages={messages} running={running} />
      </div>

      <RecentAnalyses />
    </div>
  )
}
