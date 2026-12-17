import { useMemo } from 'react';
import { Check, Copy, GitCompare, Moon, Sun, X } from 'lucide-react';
import { computeSideBySideDiff } from '../utils/sqlDiff';
import { tokenizeSql } from '../utils/sqlHighlighter';

function SqlLine({ text, dialect, theme }) {
  if (!text) return <span>&nbsp;</span>;
  const tokens = tokenizeSql(text, dialect, theme);
  return tokens.map((token, idx) => (
    <span key={idx} className={token.className}>
      {token.text}
    </span>
  ));
}

const DIALECT_LABELS = {
  mssql: 'MSSQL',
  mysql: 'MySQL',
  postgres: 'PostgreSQL',
};

export default function DiffViewer({
  sourceCode,
  convertedCode,
  sourceDialect = 'mssql',
  targetDialect = 'postgres',
  theme = 'light',
  onToggleTheme,
  onCopy,
  copied = false,
  onClose,
}) {
  const isDark = theme === 'dark';

  const { rows, stats } = useMemo(
    () => computeSideBySideDiff(sourceCode, convertedCode),
    [sourceCode, convertedCode]
  );

  const getLeftCellClass = (type) => {
    if (type === 'removed') {
      return isDark ? 'bg-red-950/45' : 'bg-red-50/90';
    }
    if (type === 'modified') {
      return isDark ? 'bg-red-950/25' : 'bg-red-50/55';
    }
    if (type === 'added') {
      return isDark ? 'bg-slate-900/50' : 'bg-slate-50/70';
    }
    return '';
  };

  const getRightCellClass = (type) => {
    if (type === 'added') {
      return isDark ? 'bg-emerald-950/45' : 'bg-emerald-50/90';
    }
    if (type === 'modified') {
      return isDark ? 'bg-emerald-950/25' : 'bg-emerald-50/55';
    }
    if (type === 'removed') {
      return isDark ? 'bg-slate-900/50' : 'bg-slate-50/70';
    }
    return '';
  };

  return (
    <section
      className={`flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border shadow-sm ${
        isDark ? 'border-slate-700/90 bg-slate-950' : 'border-slate-200/90 bg-white'
      }`}
    >
      {/* Top Bar */}
      <div
        className={`flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2 ${
          isDark
            ? 'border-slate-800 bg-slate-900/95'
            : 'border-slate-200/80 bg-slate-50/85'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase ${
              isDark ? 'text-slate-200' : 'text-slate-700'
            }`}
          >
            <GitCompare className="h-3.5 w-3.5 text-[#04AA6D]" aria-hidden="true" />
            Side-by-Side Diff
          </span>

          <div className="flex items-center gap-1.5 font-mono text-[11px]">
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-600">
              +{stats.added}
            </span>
            <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-red-500">
              -{stats.removed}
            </span>
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-600">
              ~{stats.modified}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleTheme}
            title={isDark ? 'Switch to Light editor theme' : 'Switch to Dark editor theme'}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
              isDark
                ? 'border-slate-700 bg-slate-800 text-amber-300 hover:bg-slate-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            {isDark ? (
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
          </button>

          <button
            type="button"
            onClick={onCopy}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              copied
                ? 'border-emerald-500/40 bg-emerald-500/15 text-[#04AA6D]'
                : isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              isDark
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Exit Diff
          </button>
        </div>
      </div>

      {/* Column Subheaders */}
      <div
        className={`grid shrink-0 grid-cols-2 border-b text-[11px] font-semibold tracking-wider uppercase ${
          isDark
            ? 'border-slate-800 bg-slate-900/70 text-slate-400'
            : 'border-slate-200 bg-slate-50 text-slate-500'
        }`}
      >
        <div
          className={`border-r px-3 py-1.5 ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          Source ({DIALECT_LABELS[sourceDialect] || sourceDialect.toUpperCase()})
        </div>
        <div className="px-3 py-1.5">
          Converted ({DIALECT_LABELS[targetDialect] || targetDialect.toUpperCase()})
        </div>
      </div>

      {/* Diff Rows */}
      <div className="code-scroll min-h-0 flex-1 overflow-auto font-mono text-[13px] leading-6 [font-variant-ligatures:none] [tab-size:2]">
        <div className="min-w-full">
          {rows.map((row, idx) => (
            <div
              key={idx}
              className={`grid grid-cols-2 border-b last:border-b-0 ${
                isDark ? 'border-slate-800/70' : 'border-slate-100'
              }`}
            >
              {/* Left (Source) */}
              <div
                className={`flex min-w-0 border-r ${
                  isDark ? 'border-slate-800' : 'border-slate-200'
                } ${getLeftCellClass(row.type)}`}
              >
                <span
                  className={`w-11 shrink-0 select-none border-r pr-2 text-right text-xs leading-6 ${
                    isDark
                      ? 'border-slate-800/80 text-slate-500'
                      : 'border-slate-200/70 text-slate-400'
                  }`}
                >
                  {row.leftLineNo ?? ''}
                </span>
                <span
                  className={`w-5 shrink-0 select-none text-center text-xs leading-6 ${
                    row.type === 'removed' || row.type === 'modified'
                      ? 'text-red-500'
                      : 'text-transparent'
                  }`}
                >
                  {row.type === 'removed' ? '-' : row.type === 'modified' ? '~' : ' '}
                </span>
                <div className="code-scroll min-w-0 flex-1 overflow-x-auto pr-3 whitespace-pre">
                  <SqlLine text={row.leftText} dialect={sourceDialect} theme={theme} />
                </div>
              </div>

              {/* Right (PostgreSQL) */}
              <div className={`flex min-w-0 ${getRightCellClass(row.type)}`}>
                <span
                  className={`w-11 shrink-0 select-none border-r pr-2 text-right text-xs leading-6 ${
                    isDark
                      ? 'border-slate-800/80 text-slate-500'
                      : 'border-slate-200/70 text-slate-400'
                  }`}
                >
                  {row.rightLineNo ?? ''}
                </span>
                <span
                  className={`w-5 shrink-0 select-none text-center text-xs leading-6 ${
                    row.type === 'added'
                      ? 'text-emerald-500'
                      : row.type === 'modified'
                        ? 'text-amber-500'
                        : 'text-transparent'
                  }`}
                >
                  {row.type === 'added' ? '+' : row.type === 'modified' ? '~' : ' '}
                </span>
                <div className="code-scroll min-w-0 flex-1 overflow-x-auto pr-3 whitespace-pre">
                  <SqlLine text={row.rightText} dialect={targetDialect} theme={theme} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
