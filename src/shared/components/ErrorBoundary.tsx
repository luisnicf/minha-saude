import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  title?: string;
  message?: string;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erro ao renderizar a aplicação:', error, info.componentStack);
  }

  private retry = () => {
    this.setState({ error: null });
  };

  private reload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-6 text-on-background">
        <section
          role="alert"
          className="w-full max-w-sm space-y-3 rounded-xl bg-surface-container-low px-5 py-5 text-center shadow-soft"
        >
          <h1 className="text-base font-semibold text-on-surface">
            {this.props.title ?? 'Não foi possível abrir esta tela.'}
          </h1>
          <p className="text-sm text-on-surface-variant">
            {this.props.message ??
              'O conteúdo permaneceu protegido. Tente abrir a tela novamente ou recarregue o aplicativo.'}
          </p>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={this.retry}
              className="min-h-[44px] rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={this.reload}
              className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-semibold text-on-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Recarregar aplicativo
            </button>
          </div>
        </section>
      </main>
    );
  }
}
