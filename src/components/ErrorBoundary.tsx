import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    let message = 'Ocorreu um erro inesperado na interface.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed && parsed.error) {
        message = parsed.error.includes('Missing or insufficient permissions')
          ? 'Permissão insuficiente para realizar esta operação.'
          : parsed.error;
      }
    } catch {
      if (error.message) message = error.message;
    }
    return { hasError: true, message };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught UI error:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-canvas text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface border border-white/10 rounded-2xl p-8 text-center space-y-4">
            <h1 className="text-xl font-bold text-white">Algo deu errado</h1>
            <p className="text-sm text-slate-400 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-sm font-semibold transition-colors"
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
