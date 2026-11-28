import { Component } from 'react'

/** Last line of defence: a crashed screen shows a friendly page instead of a blank one. */
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Unhandled UI error', error, info)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-6 text-center" role="alert">
        <div className="mb-4 text-5xl" aria-hidden>
          💔
        </div>
        <h1 className="text-2xl">Oops, something broke</h1>
        <p className="mt-2 max-w-md text-ink-soft">Sorry about that. Your data is safe. Try reloading the page.</p>
        <div className="mt-6 flex gap-3">
          <button onClick={() => window.location.reload()} className="rounded-2xl bg-primary-600 px-5 py-3 font-bold text-white hover:bg-primary-700">
            Reload
          </button>
          <a href={import.meta.env.BASE_URL} className="rounded-2xl border border-primary-200 bg-white px-5 py-3 font-bold text-primary-700">
            Go home
          </a>
        </div>
      </div>
    )
  }
}
