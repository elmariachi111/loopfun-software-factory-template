import { Component, type ReactNode } from 'react';

interface Props {
  readonly children: ReactNode;
  /** Where errors go: your telemetry. Called once per caught error. */
  readonly onError: (error: unknown) => void;
  /** Show the error's message. On in development; users see a generic message. */
  readonly showDetails: boolean;
}

interface State {
  readonly error: unknown;
}

/**
 * The last line for bugs, such as a violated invariant (docs/runtime.md): the app stops
 * instead of carrying on with corrupt state, the error is reported, and users see a
 * generic message rather than internals.
 */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error };
  }

  override componentDidCatch(error: unknown): void {
    this.props.onError(error);
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (error === null) return this.props.children;
    return (
      <div role="alert">
        <p>Something went wrong. Reload the page to try again.</p>
        {this.props.showDetails && error instanceof Error && <pre>{error.message}</pre>}
      </div>
    );
  }
}
