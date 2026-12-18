import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode; fallback?: ReactNode; label?: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: unknown) { console.error(`[PARKWISE] ${this.props.label || 'Component'} failed:`, error) }
  render() {
    if (!this.state.failed) return this.props.children
    if (this.props.fallback !== undefined) return this.props.fallback
    return (
      <div className="fatal-box">
        <h2>Something went wrong.</h2>
        <p>PARKWISE hit an unexpected problem. Your saved data is safe.</p>
        <button className="button button-light" onClick={() => location.reload()}>Reload app</button>
      </div>
    )
  }
}
