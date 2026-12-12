import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { SeverityNumber, type AnyValueMap } from '@opentelemetry/api-logs';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs';
import type { EnvVars } from './config.ts';

export type LogLevel = 'info' | 'warn' | 'error';

/** Emits one structured log line. Never throws and never waits on delivery. */
export type ServerLog = (level: LogLevel, message: string, attributes?: AnyValueMap) => void;

export interface PostHogLogs {
  log: ServerLog;
  /** Sends what is still buffered. Call at shutdown only; it is bounded by a short timeout. */
  shutdown: () => Promise<void>;
}

const SEVERITY = {
  info: SeverityNumber.INFO,
  warn: SeverityNumber.WARN,
  error: SeverityNumber.ERROR,
} as const satisfies Record<LogLevel, SeverityNumber>;

const SHUTDOWN_TIMEOUT_MS = 3000;

const noop: PostHogLogs = { log: () => undefined, shutdown: () => Promise.resolve() };

function warnMissing(name: string, env: EnvVars) {
  if (env.NODE_ENV === 'production') return;
  console.warn(
    `${name} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${name} is configured`,
  );
}

/**
 * PostHog log export for the Node server. Only lines emitted through the returned `log` are
 * exported: this logger is dedicated to PostHog and is not attached to console or any other
 * existing output. Without POSTHOG_PROJECT_TOKEN and POSTHOG_HOST it is a no-op.
 */
export function createPostHogLogs(env: EnvVars): PostHogLogs {
  const token =
    typeof env.POSTHOG_PROJECT_TOKEN === 'string' ? env.POSTHOG_PROJECT_TOKEN.trim() : '';
  const host = typeof env.POSTHOG_HOST === 'string' ? env.POSTHOG_HOST.trim() : '';
  if (!token) warnMissing('POSTHOG_PROJECT_TOKEN', env);
  if (!host) warnMissing('POSTHOG_HOST', env);
  if (!token || !host) return noop;

  try {
    const provider = new LoggerProvider({
      resource: resourceFromAttributes({ 'service.name': 'glosa-server' }),
      processors: [
        new BatchLogRecordProcessor({
          exporter: new OTLPLogExporter({
            url: new URL('/i/v1/logs', host).href,
            headers: { Authorization: `Bearer ${token}` },
          }),
        }),
      ],
    });
    // The logger comes from this provider, not the global `logs` API, which can stay a no-op.
    const logger = provider.getLogger('glosa-server');

    return {
      log: (level, message, attributes) => {
        try {
          logger.emit({
            // The rule misreads this enum's declaration; the value is a SeverityNumber member.
            // eslint-disable-next-line @typescript-eslint/no-unsafe-enum-assignment
            severityNumber: SEVERITY[level],
            severityText: level,
            body: message,
            ...(attributes && { attributes }),
          });
        } catch {
          // Logging must never affect the app.
        }
      },
      shutdown: async () => {
        try {
          await Promise.race([
            provider.shutdown(),
            new Promise<void>((resolve) => setTimeout(resolve, SHUTDOWN_TIMEOUT_MS).unref()),
          ]);
        } catch {
          // Best effort.
        }
      },
    };
  } catch (error) {
    console.warn('PostHog log export could not start:', error);
    return noop;
  }
}
