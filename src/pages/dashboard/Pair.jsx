import { Heart } from 'lucide-react'
import PairingPanel from '@/components/couple/PairingPanel'
import { PageHeader, Skeleton } from '@/components/common/Display'
import { useCouple } from '@/contexts/CoupleContext'
import { useDocumentTitle } from '@/hooks/useMisc'

export default function Pair() {
  useDocumentTitle('Couple space')
  const { loading, status } = useCouple()
  const subtitle = {
    connected: "You're connected. Here's your shared space.",
    invitation_pending: 'Waiting for your partner to join.',
    not_connected: 'Create a private space for two, or join your partner’s.',
  }[status]
  return (
    <div className="mx-auto max-w-3xl">
      {status !== 'connected' && <PageHeader icon={Heart} title="Your couple space" subtitle={subtitle} />}
      {loading ? <Skeleton className="h-72 w-full rounded-3xl" /> : <PairingPanel />}
    </div>
  )
}
