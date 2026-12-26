import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
  componentStack: string;
}

interface Props {
  children: React.ReactNode;
  fallbackTitle?: string;
}

export class AppErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '', componentStack: '' };
  }

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : String(error || 'Lỗi hiển thị giao diện'),
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('[ERPi ErrorBoundary]', error, info.componentStack);
    this.setState({ componentStack: info.componentStack || '' });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[260px] bg-[#EDF1F6] border border-[#BFC9D6] rounded-2xl p-6 m-4 flex flex-col items-center justify-center text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-[#DC2626] flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="font-bold text-[#1E293B] text-base">
            {this.props.fallbackTitle || 'Không thể hiển thị phân hệ này'}
          </h2>
          <p className="text-xs text-slate-500 max-w-md break-words">
            {this.state.errorMessage}
          </p>
          {this.state.componentStack && (
            <pre className="text-[10px] text-left text-slate-500 bg-white/70 p-2 rounded-lg max-w-md max-h-24 overflow-auto">
              {this.state.componentStack.trim().split('\n').slice(0, 5).join('\n')}
            </pre>
          )}
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, errorMessage: '' });
            }}
            className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4" />
            Thử hiển thị lại
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
