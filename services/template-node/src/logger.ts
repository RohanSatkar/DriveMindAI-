export interface LogContext {
  service: string;
  trace_id?: string;
  user_id?: string;
  [key: string]: unknown;
}

/**
 * Structured JSON logger conforming to DriveMind observability standards.
 */
export function createLogger(service: string) {
  const log = (level: 'info' | 'warn' | 'error', message: string, ctx: Omit<LogContext, 'service'> = {}) => {
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      service,
      trace_id: ctx.trace_id ?? 'none',
      user_id: ctx.user_id ?? 'anonymous',
      message,
      ...ctx,
    };
    process.stdout.write(`${JSON.stringify(entry)}\n`);
  };

  return {
    info: (msg: string, ctx?: Omit<LogContext, 'service'>) => log('info', msg, ctx),
    warn: (msg: string, ctx?: Omit<LogContext, 'service'>) => log('warn', msg, ctx),
    error: (msg: string, ctx?: Omit<LogContext, 'service'>) => log('error', msg, ctx),
  };
}

