// Catches render failures for one feature section and lets the user retry that section.
import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  section?: string
}

interface State {
  hasError: boolean
}

export default class SectionErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`Section "${this.props.section ?? 'feature'}" failed to render.`, error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className="section-error" role="alert" aria-live="polite">
          <strong>This section couldn’t be loaded.</strong>
          <p>Other parts of your workspace are still available.</p>
          <button type="button" className="button button-primary" onClick={() => this.setState({ hasError: false })}>
            Retry
          </button>
        </section>
      )
    }
    return this.props.children
  }
}
