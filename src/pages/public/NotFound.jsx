import { Link } from 'react-router-dom'
import Button from '@/components/common/Button'
import { useDocumentTitle } from '@/hooks/useMisc'

export default function NotFound({ inApp = false }) {
  useDocumentTitle('Page not found')
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center px-6 text-center">
      <div className="text-6xl" aria-hidden>
        🧭
      </div>
      <h1 className="mt-4 text-3xl">We couldn't find that page</h1>
      <p className="mt-2 max-w-sm text-ink-soft">The link may be broken or the page may have moved.</p>
      <Button as={Link} to={inApp ? '/dashboard' : '/'} className="mt-6">
        {inApp ? 'Back to dashboard' : 'Back home'}
      </Button>
    </div>
  )
}
