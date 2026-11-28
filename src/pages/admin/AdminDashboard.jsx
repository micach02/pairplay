import { Card, ErrorState, Skeleton } from '@/components/common/Display'
import { useAsync } from '@/hooks/useAsync'
import { fetchAdminStats } from '@/services/admin/adminService'
import { friendlyError } from '@/utils/errors'

const TILES = [
  ['users', 'Users'],
  ['new_users_7d', 'New users (7d)'],
  ['couples_active', 'Connected couples'],
  ['rooms_total', 'Game rooms'],
  ['rooms_completed', 'Games completed'],
  ['rooms_7d', 'Rooms (7d)'],
  ['games_active', 'Active games'],
  ['questions_active', 'Active questions'],
  ['challenges_active', 'Active challenges'],
  ['open_reports', 'Open reports'],
]

export default function AdminDashboard() {
  const stats = useAsync(fetchAdminStats, [])
  if (stats.loading) return <Skeleton className="h-64 w-full rounded-3xl" />
  if (stats.error) return <ErrorState message={friendlyError(stats.error)} onRetry={stats.reload} />
  const s = stats.data
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {TILES.map(([k, label]) => (
          <Card key={k} className="text-center">
            <p className="text-3xl font-extrabold tabular-nums">{s[k]}</p>
            <p className="mt-1 text-xs font-bold text-ink-soft">{label}</p>
          </Card>
        ))}
      </div>
      <Card>
        <h2 className="text-lg">Most played games</h2>
        {s.top_games?.length ? (
          <ol className="mt-3 space-y-2">
            {s.top_games.map((g, i) => (
              <li key={g.title} className="flex items-center justify-between rounded-2xl bg-canvas px-4 py-2.5">
                <span className="font-bold">{i + 1}. {g.title}</span>
                <span className="text-sm font-extrabold tabular-nums text-primary-700">{g.plays} rooms</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-sm text-ink-soft">No games played yet.</p>
        )}
      </Card>
      <p className="text-xs text-ink-soft">Statistics are aggregate counts only. Admins cannot read couples' private answers, notes or photos (enforced by row-level security).</p>
    </div>
  )
}
