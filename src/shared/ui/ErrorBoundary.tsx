import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { requestImmediateResumeFlush } from '../services/resumeState.service';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scopeLabel?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Error Boundary React isolé par domaine fonctionnel :
 * garantit qu'une exception sur un graphique, une fiche ou un onglet
 * ne provoque JAMAIS un écran blanc global ni la coupure de la lecture audio.
 */
export class FeatureErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage:
        error instanceof Error
          ? error.message
          : 'Une erreur inattendue est survenue dans ce module.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error(`[FeatureErrorBoundary:${this.props.scopeLabel || 'App'}]`, error, info.componentStack);
      return;
    }
    try {
      if (typeof fetch !== 'function') return;
      const route = typeof window !== 'undefined' ? window.location.pathname : '/';
      void fetch('/api/telemetry/client-error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          scope: this.props.scopeLabel || 'App',
          message: error?.message || 'Unknown render error',
          stack: (info.componentStack || error?.stack || '').slice(0, 1200),
          route,
        }),
      }).catch(() => {});
    } catch {
      // Telemetry must never crash the fallback UI
    }
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  handleSafeRefresh = (): void => {
    requestImmediateResumeFlush();
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="w-full p-6 rounded-2xl bg-[#0D1017] border border-[#DE1B34]/40 text-[#F5F2EB] flex flex-col items-center justify-center gap-3 text-center my-4"
      >
        <div className="w-11 h-11 rounded-xl bg-[#DE1B34]/15 border border-[#DE1B34]/40 flex items-center justify-center text-[#DE1B34]">
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
        </div>
        <h2 className="text-base font-bold text-[#F5F2EB]">
          Module temporairement indisponible
          {this.props.scopeLabel ? ` — ${this.props.scopeLabel}` : ''}
        </h2>
        <p className="text-sm text-[#A3A9BA] max-w-md">
          Votre lecture audio continue sans interruption. Vous pouvez recharger uniquement cette section.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={this.handleRetry}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#DE1B34] hover:bg-[#c5172e] text-[#F5F2EB] text-sm font-semibold inline-flex items-center gap-2 transition"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Réessayer</span>
          </button>
          <button
            type="button"
            onClick={this.handleSafeRefresh}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#131824] hover:bg-[#1B202E] border border-white/15 text-[#F5F2EB] text-sm font-semibold inline-flex items-center gap-2 transition"
          >
            <span>Actualiser sans perdre la session</span>
          </button>
        </div>
      </div>
    );
  }
}
