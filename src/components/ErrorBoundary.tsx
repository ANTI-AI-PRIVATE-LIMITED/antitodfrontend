import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface Props {
  children: ReactNode;
  fullScreen?: boolean;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      const containerClass = this.props.fullScreen
        ? 'flex flex-col items-center justify-center w-full min-h-screen p-6 text-center bg-[#0a0a0a] text-white'
        : 'flex flex-col items-center justify-center w-full h-full min-h-[300px] p-6 text-center bg-[#111] rounded-lg border border-[#222]';

      return (
        <div className={containerClass}>
          <AlertTriangle className="w-12 h-12 text-red-500 mb-4" />
          <h2 className="text-xl font-bold text-white mb-2">Something went wrong</h2>
          <p className="text-sm text-neutral-400 max-w-md">
            {this.state.error?.message || 'An unexpected error occurred in this component.'}
          </p>
          {this.props.fullScreen && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-4 py-2 text-xs font-mono font-semibold rounded-lg bg-[#d62828] hover:bg-[#ef4444] text-white transition-colors"
            >
              Reload Page
            </button>
          )}
        </div>
      );
    }

    return this.props.children;
  }
}
