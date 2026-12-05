import { motion } from 'framer-motion'
import { EyeOff } from 'lucide-react'
import Avatar from '@/components/common/Avatar'
import Button from '@/components/common/Button'

/** Together mode: hides the screen between turns so answers stay secret. */
export default function PassPhone({ player, onContinue, hint }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      className="mx-auto flex max-w-md flex-col items-center rounded-4xl bg-brand-gradient px-6 py-10 text-center text-white shadow-glow"
      role="group"
      aria-label={`Pass the phone to ${player.display_name}`}
    >
      <EyeOff className="mb-3 h-6 w-6 text-white/70" aria-hidden />
      <p className="text-sm font-bold uppercase tracking-wider text-white/80">Pass the phone to</p>
      <div className="my-4 animate-float">
        <Avatar name={player.display_name} src={player.avatar_url} size="xl" ring />
      </div>
      <h2 className="text-3xl">{player.display_name}</h2>
      {hint && <p className="mt-2 text-sm font-semibold text-white/90">{hint}</p>}
      <ol className="mt-5 w-full max-w-xs space-y-2 text-left text-sm font-bold" aria-label="What to do">
        <li className="flex items-center gap-3 rounded-2xl bg-white/15 px-3 py-2"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs text-primary-700" aria-hidden>1</span>Hand the phone to {player.display_name}.</li>
        <li className="flex items-center gap-3 rounded-2xl bg-white/15 px-3 py-2"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs text-primary-700" aria-hidden>2</span>{player.display_name} taps the button below.</li>
      </ol>
      <Button size="lg" variant="white" className="mt-5" onClick={onContinue} data-autofocus>
        I'm {player.display_name}, show me
      </Button>
      <p className="mt-4 text-xs text-white/70">Everyone else, look away 🙈</p>
    </motion.div>
  )
}
