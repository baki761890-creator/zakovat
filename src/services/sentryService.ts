import * as Sentry from '@sentry/react';

let sentryInitialized = false;

const SENSITIVE_PATTERN =
  /(Bearer\s+[A-Za-z0-9\-._~+/]+=*|AIza[0-9A-Za-z\-_]{20,}|sk-[A-Za-z0-9]{16,}|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/gi;

function scrubString(val: string): string {
  return val.replace(SENSITIVE_PATTERN, '[REDACTED]').slice(0, 300);
}

export function isSentryEnabled(): boolean {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  return Boolean(typeof dsn === 'string' && dsn.trim().startsWith('https://'));
}

export function initSentry(): boolean {
  if (sentryInitialized) return true;
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (typeof dsn !== 'string' || !dsn.trim().startsWith('https://')) {
    return false;
  }

  Sentry.init({
    dsn: dsn.trim(),
    environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE || 'production',
    tracesSampleRate: 0.2,
    dataCollection: { userInfo: false },
    beforeSend(event) {
      if (event.user) {
        event.user = event.user.id ? { id: String(event.user.id) } : undefined;
      }
      if (event.message) {
        event.message = scrubString(event.message);
      }
      if (event.exception?.values) {
        event.exception.values = event.exception.values.map((ex) => ({
          ...ex,
          value: ex.value ? scrubString(ex.value) : ex.value,
        }));
      }
      if (event.extra) {
        const cleanedExtra: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(event.extra)) {
          if (/text|chat|password|token|secret|apikey|email|cookie|auth/i.test(k)) continue;
          cleanedExtra[k] = typeof v === 'string' ? scrubString(v) : v;
        }
        event.extra = cleanedExtra;
      }
      return event;
    },
    beforeBreadcrumb(breadcrumb) {
      if (breadcrumb.message) {
        breadcrumb.message = scrubString(breadcrumb.message);
      }
      if (breadcrumb.data) {
        const cleanData: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(breadcrumb.data)) {
          if (/text|chat|password|token|secret|apikey|email|authorization|cookie/i.test(k)) {
            continue;
          }
          cleanData[k] = typeof v === 'string' ? scrubString(v) : v;
        }
        breadcrumb.data = cleanData;
      }
      return breadcrumb;
    },
  });

  sentryInitialized = true;
  return true;
}

export function setSentryUserContext(uid: string | null): void {
  if (!sentryInitialized) return;
  if (!uid) {
    Sentry.setUser(null);
  } else {
    Sentry.setUser({ id: uid });
  }
}

export function captureSentryError(
  error: unknown,
  context?: {
    source?: string;
    route?: string;
    requestId?: string;
    errorCode?: string;
  }
): string | undefined {
  if (!sentryInitialized) return undefined;
  try {
    const errObj = error instanceof Error ? error : new Error(String(error));
    return Sentry.captureException(errObj, {
      tags: {
        source: context?.source || 'app',
        errorCode: context?.errorCode || 'unknown',
      },
      extra: {
        route: context?.route || '',
        requestId: context?.requestId || '',
      },
    });
  } catch {
    return undefined;
  }
}
