import { Link, useNavigate } from 'react-router-dom'
import { getUserEmail, logout } from '../api'

export default function Navbar() {
  const navigate = useNavigate()
  const email = getUserEmail()

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800 bg-zinc-950/85 backdrop-blur">
      <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-10">
        <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight text-zinc-50">
          <span aria-hidden>🔍</span>
          <span>AI Cloud Cost Detective</span>
        </Link>
        <div className="flex items-center gap-2 sm:gap-4">
          <span className="hidden text-sm text-zinc-500 md:inline">{email}</span>
          <nav className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1 text-sm">
            <Link
              to="/"
              className="rounded-md px-3 py-1.5 text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
            >
              Dashboard
            </Link>
            <Link
              to="/history"
              className="rounded-md px-3 py-1.5 text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
            >
              History
            </Link>
          </nav>
          <button
            onClick={() => {
              logout()
              navigate('/login')
            }}
            className="rounded-md border border-zinc-700 px-3 py-1.5 text-sm text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  )
}
