import { Component, type ErrorInfo, type ReactNode } from 'react'

type AppErrorBoundaryProps = {
  children: ReactNode
}

type AppErrorBoundaryState = {
  hasError: boolean
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('AeroSafe encountered a rendering error.', error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return (
        <main
          aria-labelledby="error-title"
          className="flex min-h-screen items-center justify-center bg-canvas px-6 text-ink"
          id="main-content"
          role="alert"
          tabIndex={-1}
        >
          <div className="max-w-md rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
            <h1
              className="font-display text-2xl font-semibold tracking-tight"
              id="error-title"
            >
              We hit a small snag.
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted">
              AeroSafe could not load this view. Try refreshing the page.
            </p>
            <button
              className="focus-ring mt-5 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-deep"
              onClick={() => window.location.reload()}
              type="button"
            >
              Refresh page
            </button>
          </div>
        </main>
      )
    }

    return this.props.children
  }
}
