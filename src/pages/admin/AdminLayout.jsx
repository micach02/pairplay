import { NavLink, Outlet } from 'react-router-dom'
import { BarChart3, Gamepad2, HelpCircle, Layers, Shield } from 'lucide-react'
import { PageHeader } from '@/components/common/Display'
import { useDocumentTitle } from '@/hooks/useMisc'
import { cn } from '@/utils/cn'

const TABS = [
  { to: '/admin', label: 'Overview', icon: BarChart3, end: true },
  { to: '/admin/games', label: 'Games & categories', icon: Gamepad2 },
  { to: '/admin/questions', label: 'Questions', icon: HelpCircle },
  { to: '/admin/content', label: 'Challenges, daily & reports', icon: Layers },
]

/** Reached only through <RequireAdmin>; every request is ALSO enforced by RLS in the database. */
export default function AdminLayout() {
  useDocumentTitle('Admin')
  return (
    <div>
      <PageHeader icon={Shield} title="Admin" subtitle="Manage content and see how PairPlay is doing." />
      <nav aria-label="Admin sections" className="no-scrollbar -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) =>
              cn('inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 text-sm font-bold', isActive ? 'bg-primary-600 text-white' : 'bg-white text-ink-soft shadow-soft hover:bg-primary-50')
            }
          >
            <t.icon className="h-4 w-4" aria-hidden />
            {t.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  )
}
