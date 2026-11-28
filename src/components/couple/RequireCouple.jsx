import { Link } from 'react-router-dom'
import Button from '@/components/common/Button'
import { EmptyState, PageLoader } from '@/components/common/Display'
import { useCouple } from '@/contexts/CoupleContext'

/** Gate for couple-only pages: shows a friendly prompt until a couple space exists. */
export default function RequireCouple({ children, needsPartner = false, feature = 'This feature' }) {
  const { loading, couple, isConnected } = useCouple()
  if (loading) return <PageLoader />
  if (!couple || (needsPartner && !isConnected)) {
    return (
      <EmptyState
        emoji="💞"
        title={`${feature} is for two`}
        description={couple ? 'Your partner has not joined yet. Share your invitation to unlock this.' : 'Create a couple space and invite your partner to get started.'}
        action={
          <Button as={Link} to="/pair" variant="love">
            {couple ? 'View invitation' : 'Set up couple space'}
          </Button>
        }
        className="mx-auto max-w-lg"
      />
    )
  }
  return children
}
