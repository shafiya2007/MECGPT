import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Do not log sensitive user data (NFR-PRV-04)
    console.error("CampusGPT UI boundary caught error:", error.name, info.componentStack?.slice(0, 120));
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background p-6">
          <div className="max-w-md rounded-lg border border-error bg-surface-container p-6 text-center">
            <h1 className="text-lg font-bold text-on-surface">Something went wrong</h1>
            <p className="mt-2 text-xs text-on-surface-variant">
              The interface hit an unexpected error. Your records remain safe.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-md bg-primary-container px-4 py-2 text-xs font-semibold text-on-primary-container"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
