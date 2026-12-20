import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, type HistoryRow } from '../api'

export default function History() {
  const [rows, setRows] = useState<HistoryRow[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    api<{ analyses: HistoryRow[] }>('/api/history')
      .then(d => setRows(d.analyses))
      .catch(err => setError(err instanceof Error ? err.message : 'Failed to load'))
      .finally(() => setLoading(false))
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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">History</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Your past cost analyses — click one to reopen the report.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300"
        >
          {error}
        </div>
      )}
      {loading && <p className="text-sm text-zinc-500">Loading…</p>}

      {!loading && !error && rows.length === 0 && (
        <p className="rounded-2xl border border-dashed border-zinc-800 px-6 py-10 text-center text-sm text-zinc-500">
          No analyses yet — run your first one from the dashboard.
        </p>
      )}

      {rows.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-zinc-800">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-900 text-left text-xs font-semibold uppercase tracking-wide text-zinc-500">
                <th className="px-5 py-3.5">Resource Group</th>
                <th className="px-5 py-3.5">Date</th>
                <th className="px-5 py-3.5">Issues</th>
                <th className="px-5 py-3.5 text-right">Est. Savings</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr
                  key={row.id}
                  onClick={() => open(row)}
                  className="cursor-pointer border-b border-zinc-800/60 bg-zinc-950/40 transition-colors last:border-0 hover:bg-zinc-900"
                >
                  <td className="px-5 py-3.5 font-mono text-zinc-100">
                    {row.resource_group}
                  </td>
                  <td className="px-5 py-3.5 text-zinc-400">
                    {new Date(row.created_at).toLocaleString()}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        row.issues_found > 0
                          ? 'bg-amber-500/10 text-amber-400'
                          : 'bg-emerald-500/10 text-emerald-400'
                      }`}
                    >
                      {row.issues_found}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right text-emerald-400">
                    {row.estimated_savings ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
