import { ArrowRight, Loader2, Play, RefreshCw } from 'lucide-react';

const DIALECT_LABELS = {
  mssql: 'MSSQL',
  mysql: 'MySQL',
  postgres: 'PostgreSQL',
};

export default function ConvertFooter({
  onConvert,
  isLoading,
  disabled,
  durationMs,
  sourceDialect = 'mssql',
  targetDialect = 'postgres',
  theme = 'light',
  health = { status: 'checking', message: 'Checking backend...' },
  onRecheckHealth,
}) {
  const isDark = theme === 'dark';
  const isOffline = health.status === 'offline';
  const isOnline = health.status === 'online';

  return (
    <footer
      className={`shrink-0 border-t px-4 py-3 backdrop-blur-xs transition-colors sm:px-6 ${
        isDark
          ? 'border-slate-800 bg-slate-900/95'
          : 'border-slate-200/90 bg-white/95'
      }`}
    >
      <div className="relative mx-auto flex flex-wrap items-center justify-between gap-3 sm:justify-center">
        {/* Left: Subtle Backend Health + Dialect Indicator */}
        <div className="flex items-center gap-2.5 text-xs md:absolute md:left-0">
          <button
            type="button"
            onClick={onRecheckHealth}
            title={`${health.message} (click to recheck)`}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              isOffline
                ? isDark
                  ? 'border-red-500/35 bg-red-950/60 text-red-300 hover:bg-red-950'
                  : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100/80'
                : isOnline
                  ? isDark
                    ? 'border-emerald-500/35 bg-emerald-950/60 text-emerald-300 hover:bg-emerald-950'
                    : 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-50'
                  : isDark
                    ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                    : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isOffline
                  ? 'bg-red-500 animate-pulse'
                  : isOnline
                    ? 'bg-[#04AA6D]'
                    : 'bg-slate-400 animate-pulse'
              }`}
            />
            <span>
              {isOffline
                ? 'Backend Offline'
                : isOnline
                  ? 'API Online'
                  : 'Checking API...'}
            </span>
            {isOffline ? <RefreshCw className="h-3 w-3" aria-hidden="true" /> : null}
          </button>

          <span
            className={`hidden items-center gap-1 font-medium lg:inline-flex ${
              isDark ? 'text-slate-400' : 'text-slate-400'
            }`}
          >
            <span>{DIALECT_LABELS[sourceDialect] || 'MSSQL'}</span>
            <ArrowRight
              className={`h-3.5 w-3.5 ${isDark ? 'text-slate-600' : 'text-slate-300'}`}
              aria-hidden="true"
            />
            <span className={isDark ? 'text-slate-200' : 'text-slate-600'}>
              {DIALECT_LABELS[targetDialect] || 'PostgreSQL'}
            </span>
          </span>
        </div>

        {/* Center: Primary Convert Action */}
        <button
          type="button"
          onClick={onConvert}
          disabled={disabled || isLoading}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-lg bg-gradient-to-b from-[#05b876] to-[#04AA6D] px-7 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition-all hover:from-[#04AA6D] hover:to-[#04915d] hover:shadow-md hover:shadow-emerald-600/25 active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#04AA6D] disabled:cursor-not-allowed disabled:shadow-none ${
            isDark
              ? 'disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500'
              : 'disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-400'
          }`}
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Converting...
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              Convert
            </>
          )}
        </button>

        {/* Right: Conversion Duration or Shortcut Hint */}
        <div
          className={`hidden items-center gap-2 text-xs sm:flex md:absolute md:right-0 ${
            isDark ? 'text-slate-400' : 'text-slate-400'
          }`}
        >
          {typeof durationMs === 'number' && !isLoading ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium ${
                isDark
                  ? 'border-emerald-500/35 bg-emerald-950/60 text-emerald-300'
                  : 'border-emerald-200 bg-emerald-50 px-2.5 text-emerald-700'
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#04AA6D]" />
              Converted in {durationMs} ms
            </span>
          ) : isOffline ? (
            <span
              className={`text-[11px] font-medium ${
                isDark ? 'text-red-400' : 'text-red-600'
              }`}
            >
              Start backend to convert
            </span>
          ) : (
            <span className="inline-flex items-center gap-1">
              Shortcut
              <kbd
                className={`rounded border px-1.5 py-0.5 font-mono text-[11px] ${
                  isDark
                    ? 'border-slate-700 bg-slate-800 text-slate-300'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
                }`}
              >
                Ctrl + Enter
              </kbd>
            </span>
          )}
        </div>
      </div>
    </footer>
  );
}
