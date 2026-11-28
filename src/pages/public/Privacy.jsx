import { useDocumentTitle } from '@/hooks/useMisc'

const SECTIONS = [
  ['What we collect', 'Account details (email, display name, optional photo and bio), the content you create (game answers, daily answers, love notes, photos, calendar events, custom questions) and basic technical data needed to run the service. We do not sell your data and we do not show advertising.'],
  ['Who can see it', 'Your couple space is visible only to you and your connected partner. Game answers stay hidden from your partner until the round is revealed. Access is enforced with row-level security in the database, not only in the interface. Photos are stored in a private bucket and are only reachable through short-lived signed links for members of your couple. Profile pictures are stored in a public-read bucket so they can be displayed; use initials if you prefer.'],
  ['Pairing & invitations', 'An invitation code is single-use, expires after 48 hours, and can be revoked. Repeated wrong guesses are rate-limited. Unlinking ends the connection for both of you; the shared data becomes inaccessible to both, or you may choose to erase it at that moment.'],
  ['Your choices & deletion', 'You can edit your profile and notification preferences any time. You can unlink from your partner and optionally erase shared data. You can permanently delete your account from Settings, which removes your profile, your uploads and your personal data. If you created the couple space, its shared content is deleted with it.'],
  ['Cookies & storage', 'We use browser storage for your sign-in session. We do not use advertising or cross-site tracking cookies.'],
  ['Security', 'Passwords are handled by the authentication provider and never stored by PairPlay in plain text. Service credentials never reach your browser. No system is perfectly secure, so please use a strong, unique password.'],
  ['Children', 'PairPlay is intended for adults (18+).'],
  ['Contact', 'Questions or requests about your data? Use the contact address provided by the operator of this deployment.'],
]

export default function Privacy() {
  useDocumentTitle('Privacy Policy')
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="text-4xl">Privacy Policy</h1>
      <p className="mt-2 text-sm text-ink-soft">Plain-language summary. Operators should have this reviewed against local law before launch.</p>
      <div className="mt-8 space-y-7">
        {SECTIONS.map(([t, body]) => (
          <section key={t}>
            <h2 className="text-xl">{t}</h2>
            <p className="mt-1.5 leading-relaxed text-ink-soft">{body}</p>
          </section>
        ))}
      </div>
    </div>
  )
}
