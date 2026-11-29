import { Link } from 'react-router-dom'
import Button from '@/components/common/Button'
import { EmptyState, PageLoader } from '@/components/common/Display'
import { useCouple } from '@/contexts/CoupleContext'

/**
 * Gate for the shared couple space. It only opens once BOTH partners are connected: the database enforces
 * the same rule (RLS + RPCs), this is the friendly explanation.
 */
export default function RequireCouple({ children, feature = 'This feature' }) {
  const { loading, couple, isConnected } = useCouple()
  if (loading) return <PageLoader />
  if (!couple) {
    return (
      <EmptyState
        emoji="💞"
        title={`${feature} is for two`}
        description="Create a couple space and invite your partner to get started."
        action={<Button as={Link} to="/pair" variant="love">Set up couple space</Button>}
        className="mx-auto max-w-lg"
      />
    )
  }
  if (!isConnected) {
    return (
      <EmptyState
        emoji="⏳"
        title={`${feature} unlocks when your partner joins`}
        description="Your invitation has not been accepted yet. Share your link or code, and this space opens for both of you the moment they join."
        action={<Button as={Link} to="/pair" variant="love">Share my invitation</Button>}
        className="mx-auto max-w-lg"
      />
    )
  }
  return children
}
