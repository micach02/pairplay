import { useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import ResultsView from '@/components/games/ResultsView'
import { ErrorState, PageLoader } from '@/components/common/Display'
import { useAsync } from '@/hooks/useAsync'
import { useDocumentTitle } from '@/hooks/useMisc'
import { getRoomState } from '@/services/multiplayer/roomService'
import { deriveRoom } from '@/utils/room'
import { friendlyError } from '@/utils/errors'

/** Read-only results for a finished game (linked from the dashboard history). */
export default function GameResults() {
  const { roomId } = useParams()
  const res = useAsync(async () => deriveRoom(await getRoomState(roomId)), [roomId])
  useDocumentTitle(res.data?.game.title ? `${res.data.game.title} results` : 'Results')

  if (res.loading) return <PageLoader label="Loading results…" />
  if (res.error) return <ErrorState message={friendlyError(res.error)} onRetry={res.reload} />
  const d = res.data
  if (d.room.status !== 'completed')
    return <ErrorState title="This game isn't finished" message="Results appear once a game has been completed." />
  return (
    <div className="space-y-4">
      <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-bold text-ink-soft hover:text-primary-700">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Dashboard
      </Link>
      <ResultsView d={d} standalone />
    </div>
  )
}
