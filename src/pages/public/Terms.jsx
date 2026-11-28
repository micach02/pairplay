import { useDocumentTitle } from '@/hooks/useMisc'

const SECTIONS = [
  ['Using PairPlay', 'PairPlay is for adults (18+) to enjoy games and activities with a consenting partner. You are responsible for your account and for keeping your password secure.'],
  ['Respect & consent', 'Only play with someone who wants to play. Every question and dare can be skipped, and you agree not to pressure your partner to answer or do anything they are not comfortable with.'],
  ['Your content', 'You own the content you create. You grant PairPlay permission to store and display it to you and your connected partner so the service can work. Do not upload unlawful content or content showing people who have not consented.'],
  ['Acceptable use', 'Do not attempt to access other couples’ data, abuse invitations or rooms, interfere with the service, or use it to harass anyone. We may suspend accounts that do.'],
  ['Not professional advice', 'PairPlay is entertainment. It is not therapy, counselling or a psychological assessment. If you need support with your relationship or wellbeing, please talk to a qualified professional.'],
  ['Availability', 'We aim to keep PairPlay running smoothly but cannot guarantee uninterrupted service. Features may change over time.'],
  ['Ending your use', 'You can unlink from your partner and delete your account at any time from Settings.'],
  ['Changes', 'We may update these terms; continued use means you accept the updated terms.'],
]

export default function Terms() {
  useDocumentTitle('Terms & Conditions')
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="text-4xl">Terms & Conditions</h1>
      <p className="mt-2 text-sm text-ink-soft">Plain-language terms. Operators should have these reviewed against local law before launch.</p>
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
