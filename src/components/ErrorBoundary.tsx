import { Component, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { t } from '@/lib/i18n';

interface State {
  error: Error | null;
  /** resetKey when the error happened; navigating elsewhere clears it. */
  errorKey?: string;
}

/** Shows the error with a reload button instead of a blank screen. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  static getDerivedStateFromProps(props: { resetKey?: string }, state: State): Partial<State> | null {
    if (state.error && state.errorKey !== undefined && props.resetKey !== state.errorKey) {
      return { error: null, errorKey: undefined };
    }
    return null;
  }

  componentDidCatch(error: Error) {
    console.error('[ui]', error);
    this.setState({ errorKey: this.props.resetKey });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto mt-10 max-w-md rounded-xl border border-amber-200 bg-white p-6 text-center shadow-md">
        <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-amber-500" />
        <p className="font-medium">{t('common.errorPage')}</p>
        <p className="mt-1 break-words text-sm text-muted-foreground">{this.state.error.message}</p>
        <Button className="mt-4" onClick={() => window.location.reload()}>
          <RefreshCw /> {t('common.reload')}
        </Button>
      </div>
    );
  }
}
