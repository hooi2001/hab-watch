import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Trash2, ChevronDown, ChevronUp } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  showDetails: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
    showDetails: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error in component tree:', error, errorInfo);
    this.setState({ errorInfo });
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleClearCacheAndReset = () => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('hab_') || k.includes('learning') || k.includes('weights') || k.includes('thresholds'))) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      sessionStorage.clear();
    } catch (e) {
      console.warn('Failed clearing cached state:', e);
    }
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-lg w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl space-y-4">
            <div className="w-14 h-14 bg-rose-950/80 border border-rose-600/60 rounded-2xl flex items-center justify-center mx-auto text-rose-400">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold text-white">System Safe Recovery</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              A temporary display glitch was intercepted safely. Click below to refresh the oceanographic monitoring session, or clear local browser cache if an outdated configuration was stored.
            </p>
            {this.state.error && (
              <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-[11px] font-mono text-rose-300 text-left overflow-x-auto">
                {this.state.error.message}
              </div>
            )}

            {/* Collapsible Technical Stack Trace */}
            <div className="text-left border border-slate-800/80 rounded-xl bg-slate-950/60 overflow-hidden">
              <button
                type="button"
                onClick={() => this.setState((prev) => ({ showDetails: !prev.showDetails }))}
                className="w-full px-3 py-2 text-[11px] font-semibold text-slate-400 hover:text-slate-200 flex items-center justify-between transition cursor-pointer"
              >
                <span>Diagnostic Error & Component Stack</span>
                {this.state.showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              {this.state.showDetails && (
                <div className="p-3 border-t border-slate-800 text-[10px] font-mono text-slate-400 space-y-2 max-h-48 overflow-y-auto">
                  {this.state.error?.stack && (
                    <div>
                      <div className="text-slate-300 font-bold mb-1">Error Stack:</div>
                      <pre className="whitespace-pre-wrap break-all text-rose-400/90">{this.state.error.stack}</pre>
                    </div>
                  )}
                  {this.state.errorInfo?.componentStack && (
                    <div>
                      <div className="text-slate-300 font-bold mb-1">Component Stack:</div>
                      <pre className="whitespace-pre-wrap break-all text-amber-400/80">{this.state.errorInfo.componentStack}</pre>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                onClick={this.handleReload}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold rounded-lg shadow-lg shadow-cyan-900/40 transition text-xs cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reload Ocean Surveillance
              </button>
              <button
                onClick={this.handleClearCacheAndReset}
                className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-800 hover:bg-rose-950/70 hover:border-rose-700/60 text-slate-300 hover:text-rose-200 border border-slate-700 font-semibold rounded-lg transition text-xs cursor-pointer"
                title="Clears cached weights, logs, and sessions from browser storage"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                <span>Reset Local Cache</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
