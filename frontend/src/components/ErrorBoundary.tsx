import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export interface ErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
  fallbackMessage?: string;
  onReset?: () => void;
  compact?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected runtime exception occurred.',
    };
  }

  public componentDidCatch(_error: Error, _errorInfo: ErrorInfo): void {
    // Error details are captured into fallback state without leaking internals to console in prod.
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const title = this.props.fallbackTitle ?? 'Bureau Subsystem Interrupted';
    const description =
      this.props.fallbackMessage ??
      'A rendering or state anomaly was contained so your investigation archive remains intact.';

    if (this.props.compact) {
      return (
        <div
          role="alert"
          className="noir-panel p-5 flex flex-col gap-3 border border-[var(--accent-danger)]"
        >
          <div className="flex items-center gap-2 text-[var(--accent-highlight)]">
            <AlertTriangle className="w-4 h-4 text-[var(--accent-danger)]" aria-hidden="true" />
            <span className="font-display text-sm tracking-wider uppercase">{title}</span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">{description}</p>
          <button
            type="button"
            onClick={this.handleReset}
            className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[var(--border-strong)] bg-[var(--bg-interactive)] text-[var(--text-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Recover View
          </button>
        </div>
      );
    }

    return (
      <div
        role="alert"
        className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-primary)] text-[var(--text-primary)]"
      >
        <div className="max-w-lg w-full noir-panel-brass p-8 flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 text-[var(--accent-danger)]" aria-hidden="true" />
            <p className="font-mono-code text-xs uppercase tracking-[0.2em] text-[var(--accent-primary)]">
              PARADOX SAFETY BOUNDARY
            </p>
          </div>
          <h1 className="font-display text-2xl">{title}</h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{description}</p>
          {this.state.errorMessage && (
            <pre className="font-mono-code text-xs p-3 bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-secondary)] overflow-x-auto">
              {this.state.errorMessage}
            </pre>
          )}
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[var(--accent-primary)] text-[#0a0b0f] hover:bg-[var(--accent-highlight)] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Restore Shell
            </button>
            <a
              href="/menu"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm border border-[var(--border-subtle)] bg-[var(--bg-interactive)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
            >
              Return to Main Menu
            </a>
          </div>
        </div>
      </div>
    );
  }
}
