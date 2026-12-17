const DDL_KEYWORDS = new Set([
  'CREATE',
  'ALTER',
  'DROP',
  'REPLACE',
  'PROCEDURE',
  'PROC',
  'FUNCTION',
  'TRIGGER',
  'VIEW',
  'TABLE',
  'INDEX',
  'DATABASE',
  'SCHEMA',
  'AS',
  'BEGIN',
  'END',
  'DECLARE',
  'LANGUAGE',
  'RETURNS',
  'RETURN',
  'IN',
  'OUT',
  'INOUT',
  'VARIADIC',
  'DEFAULT',
  'SECURITY',
  'DEFINER',
  'INVOKER',
  'DETERMINISTIC',
  'DELIMITER',
  'CONSTRAINT',
  'PRIMARY',
  'KEY',
  'FOREIGN',
  'REFERENCES',
  'UNIQUE',
  'CHECK',
  'CASCADE',
  'RESTRICT',
  'TEMP',
  'TEMPORARY',
]);

const DML_KEYWORDS = new Set([
  'SELECT',
  'FROM',
  'WHERE',
  'INSERT',
  'INTO',
  'VALUES',
  'UPDATE',
  'SET',
  'DELETE',
  'MERGE',
  'JOIN',
  'INNER',
  'LEFT',
  'RIGHT',
  'FULL',
  'CROSS',
  'OUTER',
  'NATURAL',
  'ON',
  'USING',
  'GROUP',
  'BY',
  'HAVING',
  'ORDER',
  'ASC',
  'DESC',
  'NULLS',
  'FIRST',
  'LAST',
  'LIMIT',
  'OFFSET',
  'FETCH',
  'NEXT',
  'ROWS',
  'ONLY',
  'TOP',
  'DISTINCT',
  'UNION',
  'INTERSECT',
  'EXCEPT',
  'ALL',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'IF',
  'ELSIF',
  'ELSEIF',
  'WHILE',
  'LOOP',
  'FOR',
  'FOREACH',
  'EXIT',
  'CONTINUE',
  'LEAVE',
  'ITERATE',
  'REPEAT',
  'UNTIL',
  'OPEN',
  'CLOSE',
  'DEALLOCATE',
  'EXEC',
  'EXECUTE',
  'CALL',
  'PERFORM',
  'TRY',
  'CATCH',
  'EXCEPTION',
  'RAISE',
  'NOTICE',
  'RAISERROR',
  'THROW',
  'SIGNAL',
  'SQLSTATE',
  'COMMIT',
  'ROLLBACK',
  'TRANSACTION',
  'TRAN',
  'SAVEPOINT',
  'WITH',
  'RECURSIVE',
  'NOCOUNT',
  'NOLOCK',
  'GO',
  'USE',
  'OUTPUT',
  'RETURNING',
]);

const OPERATOR_KEYWORDS = new Set([
  'AND',
  'OR',
  'NOT',
  'IS',
  'NULL',
  'EXISTS',
  'BETWEEN',
  'LIKE',
  'ILIKE',
  'SIMILAR',
  'TO',
  'TRUE',
  'FALSE',
  'UNKNOWN',
  'ANY',
  'SOME',
  'ESCAPE',
]);

const TYPE_KEYWORDS = new Set([
  'DECIMAL',
  'NUMERIC',
  'INT',
  'INTEGER',
  'BIGINT',
  'SMALLINT',
  'TINYINT',
  'MEDIUMINT',
  'BIT',
  'BOOL',
  'BOOLEAN',
  'VARCHAR',
  'NVARCHAR',
  'VARCHAR2',
  'CHAR',
  'NCHAR',
  'TEXT',
  'NTEXT',
  'MEDIUMTEXT',
  'LONGTEXT',
  'TINYTEXT',
  'DATE',
  'DATETIME',
  'DATETIME2',
  'SMALLDATETIME',
  'TIMESTAMP',
  'TIMESTAMPTZ',
  'TIME',
  'YEAR',
  'FLOAT',
  'DOUBLE',
  'PRECISION',
  'REAL',
  'MONEY',
  'SMALLMONEY',
  'UNIQUEIDENTIFIER',
  'UUID',
  'JSON',
  'JSONB',
  'XML',
  'VARBINARY',
  'BINARY',
  'BLOB',
  'BYTEA',
  'REFCURSOR',
  'CURSOR',
  'RECORD',
  'VOID',
  'SERIAL',
  'BIGSERIAL',
  'SMALLSERIAL',
  'PLPGSQL',
  'SQL',
  'SYSNAME',
]);

const FUNCTION_KEYWORDS = new Set([
  'COUNT',
  'SUM',
  'AVG',
  'MIN',
  'MAX',
  'COALESCE',
  'ISNULL',
  'IFNULL',
  'NULLIF',
  'CAST',
  'CONVERT',
  'TRY_CAST',
  'TRY_CONVERT',
  'GETDATE',
  'GETUTCDATE',
  'SYSDATETIME',
  'NOW',
  'CURRENT_TIMESTAMP',
  'CURRENT_DATE',
  'CURRENT_TIME',
  'DATEADD',
  'DATEDIFF',
  'DATEPART',
  'DATE_TRUNC',
  'DATE_FORMAT',
  'STR_TO_DATE',
  'EXTRACT',
  'LEN',
  'LENGTH',
  'CHAR_LENGTH',
  'DATALENGTH',
  'SUBSTRING',
  'SUBSTR',
  'TRIM',
  'LTRIM',
  'RTRIM',
  'UPPER',
  'LOWER',
  'CONCAT',
  'CONCAT_WS',
  'STRING_AGG',
  'GROUP_CONCAT',
  'ROUND',
  'FLOOR',
  'CEIL',
  'CEILING',
  'ABS',
  'MOD',
  'POWER',
  'ROW_NUMBER',
  'RANK',
  'DENSE_RANK',
  'LAG',
  'LEAD',
  'FIRST_VALUE',
  'LAST_VALUE',
  'OVER',
  'PARTITION',
  'SCOPE_IDENTITY',
  'IDENT_CURRENT',
  'LAST_INSERT_ID',
  'FOUND_ROWS',
  'FORMAT',
  'PRINT',
  'IIF',
]);

/**
 * Dialect-specific Tailwind class palettes (SSMS-inspired for MSSQL,
 * Workbench-inspired for MySQL, pgAdmin-inspired for PostgreSQL).
 */
const DIALECT_STYLES_LIGHT = {
  mssql: {
    ddl: 'text-violet-700',
    dml: 'text-blue-700',
    operator: 'text-sky-700',
    type: 'text-teal-700',
    function: 'text-fuchsia-700',
    variable: 'text-orange-700',
    identifier: 'text-cyan-700',
    string: 'text-rose-700',
    number: 'text-amber-700',
    comment: 'text-emerald-700/80',
    dollarTag: 'text-emerald-700',
    punctuation: 'text-slate-500',
    plain: 'text-slate-800',
  },
  mysql: {
    ddl: 'text-indigo-700',
    dml: 'text-blue-700',
    operator: 'text-sky-700',
    type: 'text-teal-700',
    function: 'text-purple-700',
    variable: 'text-amber-700',
    identifier: 'text-orange-700',
    string: 'text-emerald-700',
    number: 'text-rose-700',
    comment: 'text-slate-400',
    dollarTag: 'text-teal-700',
    punctuation: 'text-slate-500',
    plain: 'text-slate-800',
  },
  postgres: {
    ddl: 'text-violet-700',
    dml: 'text-blue-700',
    operator: 'text-indigo-600',
    type: 'text-teal-700',
    function: 'text-fuchsia-700',
    variable: 'text-amber-700',
    identifier: 'text-sky-700',
    string: 'text-rose-700',
    number: 'text-amber-700',
    comment: 'text-slate-400',
    dollarTag: 'text-emerald-700',
    punctuation: 'text-slate-500',
    plain: 'text-slate-800',
  },
};

const DIALECT_STYLES_DARK = {
  mssql: {
    ddl: 'text-violet-400',
    dml: 'text-sky-400',
    operator: 'text-cyan-300',
    type: 'text-teal-300',
    function: 'text-fuchsia-300',
    variable: 'text-orange-300',
    identifier: 'text-sky-200',
    string: 'text-rose-300',
    number: 'text-amber-300',
    comment: 'text-emerald-400/75',
    dollarTag: 'text-emerald-400',
    punctuation: 'text-slate-400',
    plain: 'text-slate-100',
  },
  mysql: {
    ddl: 'text-indigo-300',
    dml: 'text-sky-400',
    operator: 'text-cyan-300',
    type: 'text-teal-300',
    function: 'text-purple-300',
    variable: 'text-amber-300',
    identifier: 'text-orange-300',
    string: 'text-emerald-300',
    number: 'text-rose-300',
    comment: 'text-slate-400',
    dollarTag: 'text-teal-300',
    punctuation: 'text-slate-400',
    plain: 'text-slate-100',
  },
  postgres: {
    ddl: 'text-violet-400',
    dml: 'text-sky-400',
    operator: 'text-indigo-300',
    type: 'text-teal-300',
    function: 'text-fuchsia-300',
    variable: 'text-amber-300',
    identifier: 'text-cyan-300',
    string: 'text-rose-300',
    number: 'text-amber-300',
    comment: 'text-slate-400',
    dollarTag: 'text-emerald-400',
    punctuation: 'text-slate-400',
    plain: 'text-slate-100',
  },
};

const SQL_TOKEN_PATTERN =
  /(--[^\n]*|\/\*[\s\S]*?\*\/|\$[A-Za-z_][A-Za-z0-9_]*\$|\$\$|(?:N)?'(?:''|\\.|[^'\\])*'|`[^`]*`|\[[^\]]*\]|##?[A-Za-z_][A-Za-z0-9_]*|@@?[A-Za-z_][A-Za-z0-9_]*|\$\d+|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|[(),.;=<>!+\-*/]+)/g;

const MYSQL_TOKEN_PATTERN =
  /(--[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|\$[A-Za-z_][A-Za-z0-9_]*\$|\$\$|(?:N)?'(?:''|\\.|[^'\\])*'|`[^`]*`|\[[^\]]*\]|@@?[A-Za-z_][A-Za-z0-9_]*|\$\d+|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|[(),.;=<>!+\-*/]+)/g;

function classifyWord(word) {
  const upper = word.toUpperCase();
  if (DDL_KEYWORDS.has(upper)) return 'ddl';
  if (DML_KEYWORDS.has(upper)) return 'dml';
  if (OPERATOR_KEYWORDS.has(upper)) return 'operator';
  if (TYPE_KEYWORDS.has(upper)) return 'type';
  if (FUNCTION_KEYWORDS.has(upper)) return 'function';
  return 'plain';
}

function classifyToken(token, dialect) {
  if (token.startsWith('--') || token.startsWith('/*')) {
    return 'comment';
  }
  if (token.startsWith('#')) {
    return dialect === 'mysql' ? 'comment' : 'identifier';
  }
  if (token === '$$' || (token.startsWith('$') && token.endsWith('$') && token.length > 2)) {
    return 'dollarTag';
  }
  if (token.startsWith("'") || token.startsWith("N'")) {
    return 'string';
  }
  if (token.startsWith('`') || token.startsWith('[')) {
    return 'identifier';
  }
  if (token.startsWith('@') || /^\$\d+$/.test(token)) {
    return 'variable';
  }
  if (/^\d+(?:\.\d+)?$/.test(token)) {
    return 'number';
  }
  if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(token)) {
    return classifyWord(token);
  }
  return 'punctuation';
}

/**
 * Tokenize SQL text into syntax-highlighted segments preserving all whitespace.
 *
 * @param {string} code
 * @param {'mssql' | 'mysql' | 'postgres'} [dialect='mssql']
 * @param {'light' | 'dark'} [theme='light']
 * @returns {Array<{ text: string, className: string }>}
 */
export function tokenizeSql(code, dialect = 'mssql', theme = 'light') {
  if (!code) return [];

  const themeMap = theme === 'dark' ? DIALECT_STYLES_DARK : DIALECT_STYLES_LIGHT;
  const palette = themeMap[dialect] || themeMap.mssql;
  const tokens = [];
  let lastIndex = 0;

  const pattern = dialect === 'mysql' ? MYSQL_TOKEN_PATTERN : SQL_TOKEN_PATTERN;
  pattern.lastIndex = 0;
  let match;

  while ((match = pattern.exec(code)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({
        text: code.slice(lastIndex, match.index),
        className: palette.plain,
      });
    }

    const text = match[0];
    const kind = classifyToken(text, dialect);
    tokens.push({
      text,
      className: palette[kind] || palette.plain,
    });

    lastIndex = match.index + text.length;
  }

  if (lastIndex < code.length) {
    tokens.push({
      text: code.slice(lastIndex),
      className: palette.plain,
    });
  }

  return tokens;
}
