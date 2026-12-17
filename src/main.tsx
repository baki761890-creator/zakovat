import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initSentry } from './services/sentryService';
import { recordErrorReport } from './services/monitoringService';

initSentry();

let lastGlobalErrorAt = 0;
function reportGlobalRuntimeError(err: unknown, code: string) {
  const now = Date.now();
  if (now - lastGlobalErrorAt < 3000) return;
  lastGlobalErrorAt = now;
  void recordErrorReport({
    source: 'react_frontend',
    error: err,
    errorCode: code,
    severity: 'ERROR',
  });
}

window.addEventListener('error', (event) => {
  reportGlobalRuntimeError(event.error || event.message, 'window_uncaught_error');
});

window.addEventListener('unhandledrejection', (event) => {
  reportGlobalRuntimeError(event.reason, 'unhandled_promise_rejection');
});

createRoot(document.getElementById('root')!).render(<App />);
