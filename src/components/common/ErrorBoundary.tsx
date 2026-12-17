import React from 'react';
import { FiAlertTriangle, FiRefreshCw } from 'react-icons/fi';
import { translateStatic } from '../../context/LanguageContext';
import { recordErrorReport } from '../../services/monitoringService';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || translateStatic('errors.generic') };
  }

  override componentDidCatch(error: Error) {
    console.error('Zakovat ErrorBoundary caught error:', error);
    void recordErrorReport({
      source: 'react_frontend',
      error,
      errorCode: 'react_error_boundary',
      severity: 'ERROR',
    });
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F7FB] dark:bg-[#0B1020] text-[#172033] dark:text-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-2xl border border-[#E2E8F0] dark:border-[#263449] bg-[#FFFFFF] dark:bg-[#172033] shadow-lg p-8 space-y-5">
            <div className="flex items-center gap-3 text-[#DC2626] dark:text-[#F87171]">
              <FiAlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-xl font-display font-bold">{translateStatic('system.appErrorTitle')}</h1>
            </div>
            <p className="text-sm text-[#64748B] dark:text-[#94A3B8] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] dark:bg-[#818CF8] dark:hover:bg-[#6366F1] text-white dark:text-[#0B1020] font-semibold text-sm transition-colors cursor-pointer"
            >
              <FiRefreshCw className="w-4 h-4" />
              {translateStatic('system.reloadPlatform')}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
