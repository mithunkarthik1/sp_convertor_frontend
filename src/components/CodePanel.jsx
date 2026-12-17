import { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  FileCode2,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { tokenizeSql } from '../utils/sqlHighlighter';
import { formatPastedSp } from '../utils/spFormatter';
import { copyToClipboard } from '../utils/clipboard';
import { useTextareaHistory } from '../hooks/useTextareaHistory';

function HighlightedSql({ code, dialect, theme }) {
  const tokens = useMemo(() => tokenizeSql(code, dialect, theme), [code, dialect, theme]);

  return (
    <>
      {tokens.map((token, index) => (
        <span key={index} className={token.className}>
          {token.text}
        </span>
      ))}
      {/* Zero-width space keeps trailing newline height matched with textarea */}
      {code.endsWith('\n') ? '\u200b' : null}
    </>
  );
}

/**
 * Shared W3Schools-style split code panel for either editable input or read-only output.
 */
export default function CodePanel({
  title,
  value = '',
  dialect = 'mssql',
  theme = 'light',
  onChange,
  onFileLoad,
  onKeyDown,
  placeholder = '',
  emptyTitle = '',
  emptyHint = '',
  readOnly = false,
  headerBadge = null,
  headerAction = null,
  isLoading = false,
  loadingText = 'Converting stored procedure...',
  error = null,
  onRetry,
  onDismissError,
  errorAction = null,
  issues = [],
  textareaId,
  className = '',
}) {
  const gutterRef = useRef(null);
  const contentRef = useRef(null);
  const highlightRef = useRef(null);
  const dragCounterRef = useRef(0);

  const [isDragOver, setIsDragOver] = useState(false);
  const [errorCopied, setErrorCopied] = useState(false);

  const isDark = theme === 'dark';
  const lineCount = value ? value.split('\n').length : 1;
  const gutterWidthClass = lineCount >= 1000 ? 'w-14' : 'w-11';

  const syncScroll = useCallback(() => {
    const contentEl = contentRef.current;
    if (!contentEl) return;

    if (gutterRef.current) {
      gutterRef.current.scrollTop = contentEl.scrollTop;
    }
    if (highlightRef.current) {
      highlightRef.current.scrollTop = contentEl.scrollTop;
      highlightRef.current.scrollLeft = contentEl.scrollLeft;
    }
  }, []);

  const {
    handleChange: handleHistoryChange,
    commitDiscreteEdit,
    captureCursor,
    undo,
    redo,
  } = useTextareaHistory({
    value,
    onChange,
    textareaRef: contentRef,
    readOnly,
    onAfterApply: syncScroll,
  });

  const handleIndent = (target, outdent) => {
    const start = target.selectionStart;
    const end = target.selectionEnd;
    const hasMultiLineSelection = value.slice(start, end).includes('\n');

    if (!outdent && !hasMultiLineSelection && start === end) {
      const updated = `${value.slice(0, start)}  ${value.slice(end)}`;
      commitDiscreteEdit(updated, start + 2);
      return;
    }

    const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const lineEndIndex = value.indexOf('\n', end);
    const blockEnd = lineEndIndex === -1 ? value.length : lineEndIndex;
    const block = value.slice(lineStart, blockEnd);
    const lines = block.split('\n');

    let firstLineDelta = 0;
    let totalDelta = 0;

    const updatedLines = lines.map((line, index) => {
      if (outdent) {
        const leadingSpaces = line.startsWith('  ')
          ? 2
          : line.startsWith(' ') || line.startsWith('\t')
            ? 1
            : 0;
        if (index === 0) firstLineDelta = -leadingSpaces;
        totalDelta -= leadingSpaces;
        return line.slice(leadingSpaces);
      }

      if (index === 0) firstLineDelta = 2;
      totalDelta += 2;
      return `  ${line}`;
    });

    const updated = `${value.slice(0, lineStart)}${updatedLines.join('\n')}${value.slice(blockEnd)}`;
    const nextStart = Math.max(lineStart, start + firstLineDelta);
    const nextEnd = Math.max(nextStart, end + totalDelta);
    commitDiscreteEdit(updated, nextStart, nextEnd);
  };

  const handleTextareaKeyDown = (event) => {
    captureCursor();

    const isMod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();

    if (!readOnly && isMod && !event.altKey && key === 'z') {
      event.preventDefault();
      if (event.shiftKey) {
        redo();
      } else {
        undo();
      }
      return;
    }

    if (!readOnly && event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && key === 'y') {
      event.preventDefault();
      redo();
      return;
    }

    if (event.key === 'Tab' && !readOnly && onChange) {
      event.preventDefault();
      handleIndent(event.currentTarget, event.shiftKey);
      return;
    }

    onKeyDown?.(event);
  };

  const handleTextareaPaste = (event) => {
    if (readOnly || !onChange) return;

    const pastedText = event.clipboardData?.getData('text');
    if (!pastedText) return;

    const formatted = formatPastedSp(pastedText);
    if (formatted === pastedText) return;

    event.preventDefault();
    const target = event.currentTarget;
    const start = target.selectionStart;
    const end = target.selectionEnd;
    const updated = `${value.slice(0, start)}${formatted}${value.slice(end)}`;
    commitDiscreteEdit(updated, start + formatted.length);
  };

  const handleDragEnter = (event) => {
    if (readOnly || !onFileLoad) return;
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    dragCounterRef.current += 1;
    setIsDragOver(true);
  };

  const handleDragOver = (event) => {
    if (readOnly || !onFileLoad) return;
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (event) => {
    if (readOnly || !onFileLoad) return;
    event.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (event) => {
    if (readOnly || !onFileLoad) return;
    event.preventDefault();
    dragCounterRef.current = 0;
    setIsDragOver(false);

    const file = event.dataTransfer?.files?.[0];
    if (file) {
      onFileLoad(file);
    }
  };

  const normalizedError =
    typeof error === 'string' && error
      ? { title: 'Conversion Error', message: error, status: null, detail: '' }
      : error;

  const showErrorOnly = readOnly && Boolean(normalizedError);
  const isWarningError = normalizedError?.status === 501;

  const handleCopyError = async () => {
    if (!normalizedError) return;
    const text = [normalizedError.title, normalizedError.message, normalizedError.detail]
      .filter(Boolean)
      .join('\n');
    const ok = await copyToClipboard(text);
    if (!ok) return;
    setErrorCopied(true);
    setTimeout(() => setErrorCopied(false), 1800);
  };

  return (
    <section
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative flex min-h-[240px] flex-1 flex-col overflow-hidden rounded-xl border shadow-sm transition-[border-color,box-shadow] lg:min-h-0 ${
        isDark
          ? 'border-slate-700/90 bg-slate-950'
          : 'border-slate-200/90 bg-white'
      } ${
        readOnly
          ? ''
          : 'focus-within:border-emerald-500/70 focus-within:ring-2 focus-within:ring-emerald-500/15'
      } ${className}`}
    >
      {/* Panel top bar */}
      <div
        className={`flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3.5 ${
          isDark
            ? 'border-slate-800 bg-slate-900/95'
            : 'border-slate-200/80 bg-slate-50/85'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <label
            htmlFor={textareaId}
            title={title}
            className={`truncate text-xs font-semibold tracking-wider uppercase ${
              isDark ? 'text-slate-200' : 'text-slate-700'
            }`}
          >
            {title}
          </label>
          {!showErrorOnly ? (
            <span
              className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap ${
                isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-300'
                  : 'border-slate-200/80 bg-white text-slate-500'
              }`}
            >
              {lineCount} {lineCount === 1 ? 'line' : 'lines'}
            </span>
          ) : null}
          {headerBadge}
        </div>

        {headerAction && <div className="flex shrink-0 items-center gap-1.5">{headerAction}</div>}
      </div>

      {/* Conversion warnings/issues returned alongside converted output */}
      {!showErrorOnly && issues.length > 0 ? (
        <div
          role="status"
          className={`code-scroll mx-3 mt-3 flex max-h-32 shrink-0 items-start gap-2.5 overflow-y-auto rounded-lg border px-3.5 py-2.5 ${
            isDark
              ? 'border-amber-500/30 bg-amber-950/50 text-amber-200'
              : 'border-amber-200 bg-amber-50/90 text-amber-800'
          }`}
        >
          <AlertTriangle
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              isDark ? 'text-amber-400' : 'text-amber-600'
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold">Conversion Notes ({issues.length})</p>
            <ul
              className={`mt-1 space-y-0.5 text-xs ${
                isDark ? 'text-amber-300/90' : 'text-amber-700'
              }`}
            >
              {issues.map((issue, idx) => {
                const text =
                  typeof issue === 'string'
                    ? issue
                    : issue?.message || issue?.detail || Object.values(issue || {}).join(': ');
                return (
                  <li key={idx} className="break-words">
                    • {text}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : null}

      {/* Editor / Viewer body */}
      <div
        className={`relative flex min-h-0 flex-1 overflow-hidden ${
          isDark ? 'bg-slate-950' : 'bg-white'
        }`}
      >
        {showErrorOnly ? (
          <div
            role="alert"
            className={`code-scroll min-h-0 flex-1 overflow-y-auto p-4 sm:p-5 ${
              isDark ? 'bg-slate-950' : 'bg-slate-50/50'
            }`}
          >
            <div
              className={`w-full rounded-lg border border-l-4 p-4 sm:p-5 shadow-xs ${
                isWarningError
                  ? isDark
                    ? 'border-slate-800 border-l-amber-500 bg-slate-900'
                    : 'border-slate-200 border-l-amber-500 bg-white'
                  : isDark
                    ? 'border-slate-800 border-l-red-500 bg-slate-900'
                    : 'border-slate-200 border-l-red-500 bg-white'
              }`}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  {isWarningError ? (
                    <AlertTriangle
                      className={`h-4.5 w-4.5 shrink-0 ${
                        isDark ? 'text-amber-400' : 'text-amber-500'
                      }`}
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertCircle
                      className={`h-4.5 w-4.5 shrink-0 ${
                        isDark ? 'text-red-400' : 'text-red-500'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <h3
                    className={`text-sm font-semibold ${
                      isDark ? 'text-slate-100' : 'text-slate-900'
                    }`}
                  >
                    {normalizedError.title || 'Conversion Error'}
                  </h3>
                  {normalizedError.status ? (
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-medium ${
                        isWarningError
                          ? isDark
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-amber-50 text-amber-700'
                          : isDark
                            ? 'bg-red-500/15 text-red-300'
                            : 'bg-red-50 text-red-600'
                      }`}
                    >
                      {normalizedError.status}
                    </span>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={handleCopyError}
                  title="Copy error message"
                  aria-label="Copy error message"
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded p-1 text-xs transition-colors ${
                    isDark
                      ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                      : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                  }`}
                >
                  {errorCopied ? (
                    <Check className="h-3.5 w-3.5 text-[#04AA6D]" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Message */}
              <p
                className={`mt-2.5 text-[13px] leading-6 break-words whitespace-pre-wrap ${
                  isDark ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                {normalizedError.message}
              </p>

              {normalizedError.detail ? (
                <p
                  className={`mt-2 rounded border px-2.5 py-1.5 font-mono text-xs leading-5 break-words whitespace-pre-wrap ${
                    isDark
                      ? 'border-slate-800 bg-slate-950/70 text-slate-400'
                      : 'border-slate-100 bg-slate-50 text-slate-500'
                  }`}
                >
                  {normalizedError.detail}
                </p>
              ) : null}

              {/* Actions */}
              <div
                className={`mt-4 flex flex-wrap items-center gap-2 border-t pt-3 ${
                  isDark ? 'border-slate-800' : 'border-slate-100'
                }`}
              >
                {errorAction}
                {onRetry ? (
                  <button
                    type="button"
                    onClick={onRetry}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      isDark
                        ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry
                  </button>
                ) : null}
                {onDismissError ? (
                  <button
                    type="button"
                    onClick={onDismissError}
                    className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      isDark
                        ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                    }`}
                  >
                    Dismiss
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Line numbers gutter */}
            <div
              ref={gutterRef}
              aria-hidden="true"
              className={`${gutterWidthClass} shrink-0 overflow-hidden border-r py-3 pr-2.5 text-right font-mono text-xs leading-6 select-none ${
                isDark
                  ? 'border-slate-800 bg-slate-900/70 text-slate-500'
                  : 'border-slate-200/70 bg-slate-50/60 text-slate-400'
              }`}
            >
              {Array.from({ length: lineCount }, (_, index) => (
                <div key={index + 1}>{index + 1}</div>
              ))}
            </div>

            {readOnly ? (
              <div
                ref={contentRef}
                onScroll={syncScroll}
                className={`code-scroll min-h-0 flex-1 overflow-auto p-3 font-mono text-[13px] leading-6 ${
                  isDark ? 'text-slate-100' : 'text-slate-800'
                }`}
              >
                {value ? (
                  <pre className="m-0 whitespace-pre font-mono text-[13px] leading-6 [font-variant-ligatures:none] [tab-size:2]">
                    <code>
                      <HighlightedSql code={value} dialect={dialect} theme={theme} />
                    </code>
                  </pre>
                ) : (
                  <div className="flex h-full min-h-[180px] flex-col items-center justify-center px-6 text-center font-sans select-none">
                    <span
                      className={`mb-2.5 inline-flex h-10 w-10 items-center justify-center rounded-full ${
                        isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      <FileCode2 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <p
                      className={`text-sm font-medium ${
                        isDark ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {emptyTitle || placeholder}
                    </p>
                    {emptyHint ? (
                      <p
                        className={`mt-1 max-w-xs text-xs ${
                          isDark ? 'text-slate-500' : 'text-slate-400'
                        }`}
                      >
                        {emptyHint}
                      </p>
                    ) : null}
                  </div>
                )}
              </div>
            ) : (
              <div className="relative min-h-0 flex-1 overflow-hidden">
                <pre
                  ref={highlightRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre p-3 pr-6 pb-6 font-mono text-[13px] leading-6 [font-variant-ligatures:none] [tab-size:2]"
                >
                  <code>
                    {value ? <HighlightedSql code={value} dialect={dialect} theme={theme} /> : null}
                  </code>
                </pre>
                <textarea
                  id={textareaId}
                  ref={contentRef}
                  value={value}
                  onChange={(e) => {
                    handleHistoryChange(e.target.value);
                    requestAnimationFrame(syncScroll);
                  }}
                  onKeyDown={handleTextareaKeyDown}
                  onPaste={handleTextareaPaste}
                  onSelect={captureCursor}
                  onClick={captureCursor}
                  onScroll={syncScroll}
                  placeholder={placeholder}
                  wrap="off"
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  autoCorrect="off"
                  className={`code-scroll relative z-10 h-full w-full resize-none overflow-auto border-0 bg-transparent p-3 font-mono text-[13px] leading-6 [font-variant-ligatures:none] [tab-size:2] text-transparent focus:outline-none ${
                    isDark
                      ? 'caret-slate-100 selection:bg-sky-500/35 placeholder:text-slate-500'
                      : 'caret-slate-900 selection:bg-sky-200/60 placeholder:text-slate-400'
                  }`}
                />
              </div>
            )}
          </>
        )}

        {/* Drag-and-Drop .sql overlay */}
        {isDragOver ? (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center border-2 border-dashed border-[#04AA6D] bg-emerald-500/10 backdrop-blur-[1px]">
            <div
              className={`flex items-center gap-2.5 rounded-xl border px-5 py-3 text-sm font-semibold shadow-md ${
                isDark
                  ? 'border-emerald-500/50 bg-slate-900 text-emerald-300'
                  : 'border-emerald-300 bg-white text-emerald-700'
              }`}
            >
              <Upload className="h-4.5 w-4.5" aria-hidden="true" />
              Drop .sql file to load into editor
            </div>
          </div>
        ) : null}

        {/* Loading overlay on output pane */}
        {isLoading && (
          <div
            role="status"
            aria-live="polite"
            className={`absolute inset-0 z-20 flex items-center justify-center backdrop-blur-[1px] ${
              isDark ? 'bg-slate-950/80' : 'bg-white/85'
            }`}
          >
            <div
              className={`flex items-center gap-2.5 rounded-lg border px-4 py-2.5 text-sm font-medium shadow-sm ${
                isDark
                  ? 'border-slate-700 bg-slate-900 text-slate-200'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-[#04AA6D]" />
              {loadingText}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
