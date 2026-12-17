import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eraser,
  GitCompare,
  GripVertical,
  Moon,
  Sparkles,
  Sun,
  Upload,
  WrapText,
} from 'lucide-react';
import Navbar from './components/Navbar';
import CodePanel from './components/CodePanel';
import DiffViewer from './components/DiffViewer';
import ConvertFooter from './components/ConvertFooter';
import { checkBackendHealth, convertStoredProcedure } from './services/migrationApi';
import { copyToClipboard } from './utils/clipboard';
import { formatPastedSp, formatSqlStructure } from './utils/spFormatter';

const SAMPLE_SP = {
  mssql: `CREATE PROCEDURE sp_get_customers_by_total_orders
    @MinTotalAmount DECIMAL(12,2)
AS
BEGIN
    SELECT
        c.CustomerID,
        c.CustomerName,
        order_summary.TotalOrders,
        order_summary.TotalAmount
    FROM Customers c
    INNER JOIN (
        SELECT
            CustomerID,
            COUNT(OrderID) AS TotalOrders,
            SUM(TotalAmount) AS TotalAmount
        FROM Orders
        WHERE OrderDate IS NOT NULL
        GROUP BY CustomerID
        HAVING SUM(TotalAmount) >= @MinTotalAmount
    ) AS order_summary
        ON c.CustomerID = order_summary.CustomerID
    ORDER BY order_summary.TotalAmount DESC;
END;`,
  mysql: `CREATE PROCEDURE sp_get_active_customers(IN p_country VARCHAR(50))
BEGIN
    SELECT
        CustomerID,
        CustomerName,
        Email
    FROM Customers
    WHERE Country = p_country
      AND IsActive = 1
    ORDER BY CustomerName ASC;
END;`,
  postgres: `CREATE OR REPLACE PROCEDURE sp_get_customers_by_total_orders(
    IN p_mintotalamount NUMERIC(12,2),
    INOUT p_result refcursor DEFAULT NULL::refcursor
)
LANGUAGE plpgsql
AS $sp_migration$
BEGIN
    OPEN p_result FOR
        SELECT
            c.CustomerID,
            c.CustomerName,
            COUNT(o.OrderID) AS TotalOrders,
            SUM(o.TotalAmount) AS TotalAmount
        FROM Customers AS c
        INNER JOIN Orders AS o
            ON c.CustomerID = o.CustomerID
        WHERE o.OrderDate IS NOT NULL
        GROUP BY c.CustomerID, c.CustomerName
        HAVING SUM(o.TotalAmount) >= p_mintotalamount
        ORDER BY TotalAmount DESC;
END;
$sp_migration$;`,
};

const SOURCE_DIALECTS = [
  { id: 'mssql', label: 'MSSQL' },
  { id: 'mysql', label: 'MySQL' },
  { id: 'postgres', label: 'PostgreSQL' },
];

const TARGET_DIALECTS = [
  { id: 'postgres', label: 'PostgreSQL' },
  { id: 'mssql', label: 'MSSQL' },
  { id: 'mysql', label: 'MySQL' },
];

const DIALECT_LABELS = {
  mssql: 'MSSQL',
  mysql: 'MySQL',
  postgres: 'PostgreSQL',
};

const HEALTH_POLL_INTERVAL_MS = 30000;
const THEME_STORAGE_KEY = 'sp_convertor_editor_theme';

function loadSavedTheme() {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export default function App() {
  const [sourceDialect, setSourceDialect] = useState('mssql');
  const [targetDialect, setTargetDialect] = useState('postgres');
  const [sourceSp, setSourceSp] = useState('');
  const [convertedSp, setConvertedSp] = useState('');
  const [issues, setIssues] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [durationMs, setDurationMs] = useState(null);
  const [splitPercent, setSplitPercent] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [lastConverted, setLastConverted] = useState(null);
  const [loadedFileName, setLoadedFileName] = useState('');

  const [editorTheme, setEditorTheme] = useState(loadSavedTheme);
  const [showDiff, setShowDiff] = useState(false);

  const [health, setHealth] = useState({
    status: 'checking',
    message: 'Checking backend...',
  });

  const workspaceRef = useRef(null);
  const fileInputRef = useRef(null);
  const isDraggingRef = useRef(false);
  const abortControllerRef = useRef(null);
  const healthAbortRef = useRef(null);
  const copyTimerRef = useRef(null);

  const isDark = editorTheme === 'dark';

  useEffect(() => {
    document.documentElement.style.colorScheme = editorTheme;
  }, [editorTheme]);

  const runHealthCheck = useCallback(async () => {
    healthAbortRef.current?.abort();
    const controller = new AbortController();
    healthAbortRef.current = controller;

    try {
      const result = await checkBackendHealth(controller.signal);
      if (healthAbortRef.current !== controller) return;
      setHealth({
        status: result.ok ? 'online' : 'offline',
        message: result.message,
      });
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }, []);

  useEffect(() => {
    runHealthCheck();
    const intervalId = setInterval(runHealthCheck, HEALTH_POLL_INTERVAL_MS);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        runHealthCheck();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      healthAbortRef.current?.abort();
    };
  }, [runHealthCheck]);

  useEffect(() => {
    const handlePointerMove = (event) => {
      if (!isDraggingRef.current || !workspaceRef.current) return;
      const rect = workspaceRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;

      const rawPercent = ((event.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(75, Math.max(25, rawPercent));
      setSplitPercent(clamped);
    };

    const stopDragging = () => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      setIsDragging(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopDragging);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopDragging);
      abortControllerRef.current?.abort();
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleDividerPointerDown = (event) => {
    event.preventDefault();
    isDraggingRef.current = true;
    setIsDragging(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  const handleDividerKeyDown = (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSplitPercent((prev) => Math.max(25, prev - 2));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSplitPercent((prev) => Math.min(75, prev + 2));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSplitPercent(50);
    }
  };

  const toggleEditorTheme = () => {
    setEditorTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const resetOutputState = () => {
    setConvertedSp('');
    setIssues([]);
    setCopied(false);
    setDurationMs(null);
    setLastConverted(null);
    setShowDiff(false);
  };

  const handleSourceChange = (nextValue) => {
    setSourceSp(nextValue);
    if (error) {
      setError(null);
    }
  };

  const handleFileLoad = async (file) => {
    if (!file) return;
    const isAllowed = /\.(sql|txt)$/i.test(file.name) || file.type.startsWith('text/');
    if (!isAllowed) {
      resetOutputState();
      setError({
        title: 'Unsupported File Type',
        message: `Cannot load "${file.name}". Please upload a .sql or plain-text file.`,
      });
      return;
    }

    const content = await file.text();
    const formatted = formatPastedSp(content);
    setSourceSp(formatted);
    setLoadedFileName(file.name);
    resetOutputState();
    setError(null);
    focusSourceEditor();
  };

  const handleFileInputChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) {
      await handleFileLoad(file);
    }
  };

  const handleConvert = async () => {
    const normalizedSp = formatPastedSp(sourceSp);
    if (normalizedSp !== sourceSp) {
      setSourceSp(normalizedSp);
    }

    const trimmed = normalizedSp.trim();
    if (!trimmed) {
      resetOutputState();
      setError({
        title: 'Source Procedure Required',
        message: 'Please paste or upload a stored procedure before converting.',
      });
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    resetOutputState();
    setError(null);
    const startedAt = performance.now();

    try {
      const { convertedCode, issues: returnedIssues } = await convertStoredProcedure({
        sourceCode: normalizedSp,
        source: sourceDialect,
        target: targetDialect,
        signal: controller.signal,
      });
      setConvertedSp(convertedCode);
      setIssues(returnedIssues);
      setDurationMs(Math.round(performance.now() - startedAt));
      setLastConverted({
        code: normalizedSp,
        source: sourceDialect,
        target: targetDialect,
      });
      setHealth({ status: 'online', message: 'Backend service is running' });
    } catch (err) {
      if (err.name === 'AbortError') return;
      resetOutputState();
      if (err.status === 0) {
        setHealth({ status: 'offline', message: err.message });
      }
      setError({
        title: err.title || 'Conversion Error',
        message: err.message || 'Unable to convert stored procedure. Please try again.',
        status: err.status ?? null,
        detail: err.detail || '',
      });
    } finally {
      if (abortControllerRef.current === controller) {
        setIsLoading(false);
      }
    }
  };

  const handleCopy = async () => {
    if (!convertedSp) return;
    const ok = await copyToClipboard(convertedSp);
    if (!ok) return;

    setCopied(true);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadSql = () => {
    if (!convertedSp) return;
    const match = convertedSp.match(
      /CREATE\s+(?:OR\s+REPLACE\s+)?(?:PROCEDURE|FUNCTION)\s+(?:[\w."]+\.)?("?[\w$]+"?)/i
    );
    const procName = match?.[1]?.replace(/"/g, '') || 'converted_procedure';
    const blob = new Blob([convertedSp], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${procName}.sql`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const focusSourceEditor = () => {
    requestAnimationFrame(() => {
      document.getElementById('source-sp-input')?.focus();
    });
  };

  const handleDialectChange = (nextDialect) => {
    if (nextDialect === sourceDialect) return;
    const currentSample = SAMPLE_SP[sourceDialect];
    setSourceDialect(nextDialect);
    setError(null);
    if (sourceSp === currentSample) {
      setSourceSp(SAMPLE_SP[nextDialect] || '');
      resetOutputState();
    }
  };

  const handleTargetDialectChange = (nextTarget) => {
    if (nextTarget === targetDialect) return;
    setTargetDialect(nextTarget);
    setError(null);
  };

  const handleClear = () => {
    abortControllerRef.current?.abort();
    setSourceSp('');
    setLoadedFileName('');
    resetOutputState();
    setError(null);
    setIsLoading(false);
    focusSourceEditor();
  };

  const handleLoadSample = () => {
    setSourceSp(SAMPLE_SP[sourceDialect] || SAMPLE_SP.mssql);
    setLoadedFileName('');
    resetOutputState();
    setError(null);
    focusSourceEditor();
  };

  const handleStructureSourceSp = () => {
    if (!sourceSp.trim()) return;
    const structured = formatSqlStructure(sourceSp);
    if (structured !== sourceSp) {
      setSourceSp(structured);
    }
    if (error) {
      setError(null);
    }
    focusSourceEditor();
  };

  const handleEditorKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      if (!isLoading && sourceSp.trim()) {
        handleConvert();
      }
    }
  };

  const isOutputOutOfSync = Boolean(
    convertedSp &&
      lastConverted &&
      (sourceSp !== lastConverted.code ||
        sourceDialect !== lastConverted.source ||
        targetDialect !== lastConverted.target)
  );

  const toggleBtnClass = (active) =>
    `inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
      active
        ? 'border-emerald-500/40 bg-emerald-500/15 text-[#04AA6D]'
        : isDark
          ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <div
      className={`flex min-h-dvh flex-col transition-colors lg:h-dvh ${
        isDark ? 'dark-theme bg-[#090d16]' : 'bg-slate-100'
      }`}
    >
      <Navbar theme={editorTheme} />

      <input
        ref={fileInputRef}
        type="file"
        accept=".sql,.txt,text/plain"
        onChange={handleFileInputChange}
        className="hidden"
      />

      <main
        ref={workspaceRef}
        className="flex min-h-0 flex-1 flex-col gap-3 p-3 sm:p-4 lg:flex-row lg:gap-0"
      >
        {showDiff && convertedSp ? (
          <DiffViewer
            sourceCode={sourceSp}
            convertedCode={convertedSp}
            sourceDialect={sourceDialect}
            targetDialect={targetDialect}
            theme={editorTheme}
            onToggleTheme={toggleEditorTheme}
            onCopy={handleCopy}
            copied={copied}
            onClose={() => setShowDiff(false)}
          />
        ) : (
          <>
            <div
              style={{ '--split': `${splitPercent}%` }}
              className="flex min-h-0 flex-1 flex-col lg:min-w-0 lg:flex-none lg:basis-[var(--split)]"
            >
              <CodePanel
                textareaId="source-sp-input"
                title="Source Stored Procedure"
                value={sourceSp}
                dialect={sourceDialect}
                theme={editorTheme}
                onChange={handleSourceChange}
                onFileLoad={handleFileLoad}
                onKeyDown={handleEditorKeyDown}
                placeholder={`-- Paste your ${DIALECT_LABELS[sourceDialect] || sourceDialect.toUpperCase()} stored procedure here, or drop a .sql file...\n-- Escaped \\n newlines are formatted automatically.`}
                headerBadge={
                  loadedFileName ? (
                    <span
                      title={loadedFileName}
                      className={`hidden max-w-[130px] truncate rounded-md border px-2 py-0.5 font-mono text-[11px] xl:inline-block ${
                        isDark
                          ? 'border-slate-700 bg-slate-800 text-slate-300'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {loadedFileName}
                    </span>
                  ) : null
                }
                headerAction={
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="source-dialect-select" className="sr-only">
                      Source Dialect
                    </label>
                    <select
                      id="source-dialect-select"
                      value={sourceDialect}
                      onChange={(e) => handleDialectChange(e.target.value)}
                      className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus:border-[#04AA6D] focus:outline-none ${
                        isDark
                          ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {SOURCE_DIALECTS.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={handleStructureSourceSp}
                      disabled={!sourceSp.trim()}
                      title="Format and structure SQL into indented lines"
                      className={`${toggleBtnClass(false)} disabled:cursor-not-allowed disabled:opacity-50`}
                    >
                      <WrapText className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden xl:inline">Wrap</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title="Upload .sql file"
                      className={toggleBtnClass(false)}
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Upload</span>
                    </button>

                    {sourceSp ? (
                      <button
                        type="button"
                        onClick={handleClear}
                        title="Clear editor"
                        className={toggleBtnClass(false)}
                      >
                        <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Clear</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleLoadSample}
                        title="Load sample stored procedure"
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                          isDark
                            ? 'border-slate-700 bg-slate-800 text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:bg-emerald-50/70 hover:text-emerald-700'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Sample</span>
                      </button>
                    )}
                  </div>
                }
              />
            </div>

            {/* Draggable split divider on desktop */}
            <div
              role="separator"
              tabIndex={0}
              aria-orientation="vertical"
              aria-label="Resize panels"
              aria-valuemin={25}
              aria-valuemax={75}
              aria-valuenow={Math.round(splitPercent)}
              title="Drag to resize panels (double-click or press Home to reset)"
              onPointerDown={handleDividerPointerDown}
              onKeyDown={handleDividerKeyDown}
              onDoubleClick={() => setSplitPercent(50)}
              className="group hidden w-3 shrink-0 cursor-col-resize items-center justify-center select-none focus:outline-none lg:flex"
            >
              <div
                className={`flex h-10 w-1.5 items-center justify-center rounded-full transition-colors ${
                  isDragging
                    ? 'bg-[#04AA6D]'
                    : isDark
                      ? 'bg-slate-700 group-hover:bg-[#04AA6D] group-focus-visible:bg-[#04AA6D]'
                      : 'bg-slate-300/70 group-hover:bg-[#04AA6D] group-focus-visible:bg-[#04AA6D]'
                }`}
              >
                <GripVertical
                  className={`h-3.5 w-3.5 transition-opacity ${
                    isDragging
                      ? 'text-white opacity-100'
                      : 'text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                  }`}
                  aria-hidden="true"
                />
              </div>
            </div>

            <div className="flex min-h-0 flex-1 flex-col lg:min-w-0">
              <CodePanel
                textareaId="converted-sp-output"
                title="Converted Stored Procedure"
                value={convertedSp}
                dialect={targetDialect}
                theme={editorTheme}
                readOnly
                isLoading={isLoading}
                error={error}
                onRetry={sourceSp.trim() ? handleConvert : undefined}
                onDismissError={() => setError(null)}
                errorAction={
                  error?.status === 501 &&
                  (sourceDialect !== 'mssql' || targetDialect !== 'postgres') ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSourceDialect('mssql');
                        setTargetDialect('postgres');
                        setError(null);
                        focusSourceEditor();
                      }}
                      className="inline-flex cursor-pointer items-center rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-amber-700"
                    >
                      Use MSSQL → PostgreSQL
                    </button>
                  ) : null
                }
                issues={issues}
                emptyTitle={`${DIALECT_LABELS[targetDialect] || 'Converted'} output will appear here`}
                emptyHint="Paste or drop a .sql file on the left and click Convert (or press Ctrl + Enter)."
                headerAction={
                  <div className="flex items-center gap-1.5">
                    {isOutputOutOfSync ? (
                      <span
                        title="Source or dialect changed since last conversion"
                        className={`hidden rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap sm:inline-flex ${
                          isDark
                            ? 'border-amber-500/35 bg-amber-950/60 text-amber-300'
                            : 'border-amber-200 bg-amber-50 text-amber-700'
                        }`}
                      >
                        Out of sync
                      </span>
                    ) : null}

                    <div
                      className={`inline-flex items-center gap-1.5 rounded-md border pl-2 pr-1 py-0.5 text-xs font-medium ${
                        isDark
                          ? 'border-slate-700 bg-slate-800 text-slate-200'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          error
                            ? error.status === 501
                              ? 'bg-amber-500'
                              : 'bg-red-500'
                            : convertedSp
                              ? 'bg-[#04AA6D]'
                              : 'bg-slate-400'
                        }`}
                      />
                      <label htmlFor="target-dialect-select" className="sr-only">
                        Target Dialect
                      </label>
                      <select
                        id="target-dialect-select"
                        value={targetDialect}
                        onChange={(e) => handleTargetDialectChange(e.target.value)}
                        className={`cursor-pointer bg-transparent py-0.5 pr-1 text-xs font-medium focus:outline-none ${
                          isDark ? 'bg-slate-800 text-slate-100' : 'bg-white text-slate-700'
                        }`}
                      >
                        {TARGET_DIALECTS.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={toggleEditorTheme}
                      title={isDark ? 'Switch to Light editor theme' : 'Switch to Dark editor theme'}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                        isDark
                          ? 'border-slate-700 bg-slate-800 text-amber-300 hover:bg-slate-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {isDark ? (
                        <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>

                    {convertedSp ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowDiff(true)}
                          title="Compare source and converted SQL side by side"
                          className={toggleBtnClass(false)}
                        >
                          <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">Diff</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleDownloadSql}
                          title="Download converted SQL"
                          className={toggleBtnClass(false)}
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden xl:inline">.sql</span>
                        </button>
                      </>
                    ) : null}

                    <button
                      type="button"
                      onClick={handleCopy}
                      disabled={!convertedSp}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                        copied
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-[#04AA6D]'
                          : isDark
                            ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900'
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
                  </div>
                }
              />
            </div>
          </>
        )}
      </main>

      <ConvertFooter
        onConvert={handleConvert}
        isLoading={isLoading}
        disabled={!sourceSp.trim()}
        durationMs={durationMs}
        sourceDialect={sourceDialect}
        targetDialect={targetDialect}
        theme={editorTheme}
        health={health}
        onRecheckHealth={runHealthCheck}
      />
    </div>
  );
}
