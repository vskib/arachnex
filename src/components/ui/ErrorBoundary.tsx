import { Component, type ErrorInfo, type ReactNode } from 'react'
import { reportError } from '@/services/errorReporting'
import { Button } from './Button'

/** Last resort for a crash, or a page whose code couldn't be downloaded. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[app] crashed', error, info.componentStack)
    reportError(error)
  }

  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="mx-auto flex h-full max-w-sm flex-col items-start justify-center px-6">
        <h1 className="text-2xl">This page couldn’t be shown</h1>
        <p className="mt-2 text-silver">Check your connection and reload. Your circles and settings are safe.</p>
        <Button className="mt-6" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    )
  }
}
