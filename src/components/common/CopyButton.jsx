import { useState } from 'react'
import { Check, Copy, Share2 } from 'lucide-react'
import Button from '@/components/common/Button'
import { useToast } from '@/contexts/ToastContext'

async function copyText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text)
  const ta = document.createElement('textarea') // fallback for older / insecure contexts
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  const ok = document.execCommand('copy')
  ta.remove()
  if (!ok) throw new Error('copy failed')
}

export default function CopyButton({ text, label = 'Copy', copiedLabel = 'Copied!', variant = 'secondary', size = 'md', className }) {
  const [copied, setCopied] = useState(false)
  const toast = useToast()
  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      icon={copied ? Check : Copy}
      onClick={async () => {
        try {
          await copyText(text)
          setCopied(true)
          setTimeout(() => setCopied(false), 1800)
        } catch {
          toast.error('Could not copy. Please copy it manually.')
        }
      }}
    >
      <span aria-live="polite">{copied ? copiedLabel : label}</span>
    </Button>
  )
}

/** Native share sheet where available (mobile), otherwise renders nothing. */
export function ShareButton({ title, text, url, size = 'md', variant = 'love' }) {
  if (typeof navigator === 'undefined' || !navigator.share) return null
  return (
    <Button
      variant={variant}
      size={size}
      icon={Share2}
      onClick={() => navigator.share({ title, text, url }).catch(() => {})}
    >
      Share
    </Button>
  )
}
