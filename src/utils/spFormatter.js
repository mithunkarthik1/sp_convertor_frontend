/**
 * Unescape literal newline/tab sequences (e.g. from JSON, Postman, logs, or Swagger)
 * outside SQL single-quoted string literals, while keeping already-formatted SQL intact.
 */
function unescapeOutsideSqlStrings(input) {
  let result = '';
  let inSingleQuote = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inSingleQuote) {
      result += ch;
      if (ch === "'") {
        // Handle escaped single quote '' inside SQL string literals
        if (input[i + 1] === "'") {
          result += "'";
          i++;
        } else {
          inSingleQuote = false;
        }
      } else if (ch === '\\' && i + 1 < input.length) {
        // Keep backslash-escaped characters inside MySQL-style strings intact
        result += input[i + 1];
        i++;
      }
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      result += ch;
      continue;
    }

    // Handle double-escaped sequences like \\r\\n, \\n, \\t
    if (ch === '\\' && input[i + 1] === '\\') {
      const nextTwo = input.slice(i + 2, i + 6);
      if (nextTwo.startsWith('r\\n') || input.slice(i + 2, i + 6) === 'r\\\\n') {
        result += '\n';
        i += nextTwo.startsWith('r\\\\n') ? 5 : 4;
        continue;
      }
      if (input[i + 2] === 'n') {
        result += '\n';
        i += 2;
        continue;
      }
      if (input[i + 2] === 'r' && input[i + 3] === 'n') {
        result += '\n';
        i += 3;
        continue;
      }
      if (input[i + 2] === 't') {
        result += '    ';
        i += 2;
        continue;
      }
    }

    // Handle standard escaped sequences \r\n, \n, \r, \t, \"
    if (ch === '\\') {
      const next = input[i + 1];
      if (next === 'r' && input[i + 2] === '\\' && input[i + 3] === 'n') {
        result += '\n';
        i += 3;
        continue;
      }
      if (next === 'n') {
        result += '\n';
        i += 1;
        continue;
      }
      if (next === 'r') {
        result += '\n';
        i += 1;
        continue;
      }
      if (next === 't') {
        result += '    ';
        i += 1;
        continue;
      }
      if (next === '"') {
        result += '"';
        i += 1;
        continue;
      }
    }

    result += ch;
  }

  return result;
}

/**
 * Format pasted stored procedure text:
 * - Unwraps JSON-quoted string payloads ("CREATE PROCEDURE ...\n...")
 * - Converts literal \n / \r\n / \t sequences outside SQL strings into real newlines/spaces
 * - Normalizes CRLF to LF without adding extra blank lines
 * - Is idempotent: already-formatted SQL is returned unchanged
 *
 * @param {string} rawText
 * @returns {string}
 */
export function formatPastedSp(rawText) {
  if (typeof rawText !== 'string' || !rawText) {
    return rawText ?? '';
  }

  const normalizedLineEndings = rawText.replace(/\r\n?/g, '\n');
  const trimmed = normalizedLineEndings.trim();

  // Case 1: Entire pasted value is a JSON-encoded string containing escape sequences
  if (
    trimmed.startsWith('"') &&
    trimmed.endsWith('"') &&
    trimmed.length >= 2 &&
    /\\(?:n|r|t|"|\\)/.test(trimmed)
  ) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'string') {
        return formatPastedSp(parsed);
      }
    } catch {
      // Not valid JSON string; fall through to SQL-safe unescaping
    }
  }

  // Case 2: Unquoted SQL containing literal \n / \r\n / \t escapes
  if (/\\(?:n|r|t|\\n|\\r|\\t)/.test(normalizedLineEndings)) {
    return unescapeOutsideSqlStrings(normalizedLineEndings).replace(/\r\n?/g, '\n');
  }

  return normalizedLineEndings;
}

const INDENT_UNIT = '    ';

const STRUCTURE_TOKEN_REGEX =
  /(--[^\n]*|\/\*[\s\S]*?\*\/|\$[A-Za-z_][A-Za-z0-9_]*\$|\$\$|(?:N)?'(?:''|\\.|[^'\\])*'|`[^`]*`|\[[^\]]*\]|"(?:""|[^"])*"|##?[A-Za-z_][A-Za-z0-9_]*|@@?[A-Za-z_][A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_#][A-Za-z0-9_$]*)*|\d+(?:\.\d+)?|<>|!=|>=|<=|::|[(),.;=<>+\-*/%])/g;

function tokenizeForStructure(sql) {
  const tokens = [];
  STRUCTURE_TOKEN_REGEX.lastIndex = 0;
  let match;

  while ((match = STRUCTURE_TOKEN_REGEX.exec(sql)) !== null) {
    const text = match[0];
    let type = 'word';
    if (text.startsWith('--')) type = 'line_comment';
    else if (text.startsWith('/*')) type = 'block_comment';
    else if (text.startsWith("'") || text.startsWith("N'")) type = 'string';
    else if (text === '(') type = 'lparen';
    else if (text === ')') type = 'rparen';
    else if (text === ',') type = 'comma';
    else if (text === ';') type = 'semi';
    else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(text)) type = 'keyword_or_ident';
    else if (/^[(),.;=<>+\-*/%]+$/.test(text) || text === '::') type = 'op';

    tokens.push({
      text,
      upper: type === 'keyword_or_ident' ? text.toUpperCase() : '',
      type,
    });
  }

  return tokens;
}

const NO_SPACE_BEFORE = new Set([',', ';', ')', '::', '.']);
const NO_SPACE_AFTER = new Set(['(', '::', '.']);

/**
 * Arrange single-line or unstructured SQL stored procedures into clean,
 * properly indented multi-line SQL without altering strings, comments, or identifiers.
 *
 * @param {string} rawSql
 * @returns {string}
 */
export function formatSqlStructure(rawSql) {
  const normalized = formatPastedSp(rawSql).trim();
  if (!normalized) return rawSql ?? '';

  const tokens = tokenizeForStructure(normalized);
  if (tokens.length === 0) return normalized;

  const lines = [];
  let currentLine = '';
  let indentLevel = 0;
  let pendingIndent = 0;
  let parenDepth = 0;
  const subqueryParenDepths = [];
  let inSelectListDepth = null;
  let inProcedureHeader = false;
  let procParamParenDepth = null;
  let sawTsParamInHeader = false;
  let insideCreateTable = false;
  let afterInsertInto = false;
  let openCaseCount = 0;
  let openThenIfCount = 0;
  let inTsIfCondition = false;
  let singleStmtIfDepth = 0;
  let prevToken = null;
  let prevPrevToken = null;

  const indentStr = (level = indentLevel) => INDENT_UNIT.repeat(Math.max(0, level));

  const flushLine = () => {
    const trimmed = currentLine.trimEnd();
    if (trimmed) {
      lines.push(trimmed);
    }
    currentLine = '';
  };

  const startNewLine = (level = indentLevel) => {
    flushLine();
    pendingIndent = level;
  };

  const UNARY_PREFIX_PREV = new Set([
    '=',
    '(',
    ',',
    '<',
    '>',
    '<=',
    '>=',
    '<>',
    '!=',
    '+',
    '-',
    '*',
    '/',
    '%',
    'RETURN',
    'VALUES',
    'AND',
    'OR',
    'THEN',
    'ELSE',
    'WHEN',
    'SELECT',
    'SET',
  ]);

  const appendToken = (text, forceNoSpace = false) => {
    if (!currentLine) {
      currentLine = indentStr(pendingIndent) + text;
      return;
    }

    const isUnaryFollow =
      (prevToken?.text === '-' || prevToken?.text === '+') &&
      (!prevPrevToken ||
        UNARY_PREFIX_PREV.has(prevPrevToken.upper || prevPrevToken.text));

    const lastChar = currentLine[currentLine.length - 1];
    const needsSpace =
      !forceNoSpace &&
      !isUnaryFollow &&
      !NO_SPACE_BEFORE.has(text) &&
      !(prevToken && NO_SPACE_AFTER.has(prevToken.text)) &&
      lastChar !== ' ' &&
      lastChar !== '(';

    if (text === '(' && prevToken) {
      const upperPrev = prevToken.upper;
      const spaceBeforeParenKeywords = new Set([
        'IN',
        'VALUES',
        'INTO',
        'AS',
        'JOIN',
        'ON',
        'WHERE',
        'AND',
        'OR',
        'NOT',
        'EXISTS',
        'USING',
        'TABLE',
      ]);
      if (
        prevToken.type === 'keyword_or_ident' &&
        !spaceBeforeParenKeywords.has(upperPrev) &&
        !afterInsertInto &&
        prevToken.text[0] !== '@'
      ) {
        currentLine += text;
        return;
      }
    }

    currentLine += (needsSpace ? ' ' : '') + text;
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = tokens[i + 1] || null;
    const next2 = tokens[i + 2] || null;
    const upper = tok.upper;

    const advancePrev = (token = tok) => {
      prevPrevToken = prevToken;
      prevToken = token;
    };

    if (tok.type === 'line_comment') {
      if (currentLine.trim()) {
        currentLine += ' ' + tok.text;
        flushLine();
      } else {
        lines.push(indentStr(indentLevel) + tok.text);
      }
      advancePrev();
      continue;
    }

    if (tok.type === 'block_comment') {
      if (currentLine.trim()) {
        appendToken(tok.text);
      } else {
        lines.push(indentStr(indentLevel) + tok.text);
      }
      advancePrev();
      continue;
    }

    // Track procedure header for parameter formatting
    if (
      upper === 'CREATE' &&
      (next?.upper === 'PROCEDURE' ||
        next?.upper === 'PROC' ||
        (next?.upper === 'OR' && (next2?.upper === 'ALTER' || next2?.upper === 'REPLACE')))
    ) {
      if (currentLine.trim()) startNewLine(indentLevel);
      inProcedureHeader = true;
      procParamParenDepth = null;
      sawTsParamInHeader = false;
      insideCreateTable = false;
      appendToken(tok.text);
      advancePrev();
      continue;
    }

    if (upper === 'CREATE' && next?.upper === 'TABLE') {
      if (currentLine.trim()) startNewLine(indentLevel);
      insideCreateTable = true;
      appendToken(tok.text);
      advancePrev();
      continue;
    }

    // Parameter @Name in T-SQL procedure header
    if (
      inProcedureHeader &&
      parenDepth === 0 &&
      tok.text.startsWith('@') &&
      !tok.text.startsWith('@@')
    ) {
      sawTsParamInHeader = true;
      startNewLine(indentLevel + 1);
      appendToken(tok.text);
      advancePrev();
      continue;
    }

    // Procedure-level AS before BEGIN / SELECT / SET
    if (
      inProcedureHeader &&
      parenDepth === 0 &&
      upper === 'AS' &&
      prevToken?.upper !== 'CAST'
    ) {
      inProcedureHeader = false;
      procParamParenDepth = null;
      startNewLine(indentLevel);
      appendToken(tok.text);
      if (next && next.upper !== 'BEGIN') {
        startNewLine(indentLevel);
      }
      advancePrev();
      continue;
    }

    if (upper === 'LANGUAGE' && parenDepth === 0) {
      inProcedureHeader = false;
      procParamParenDepth = null;
      startNewLine(indentLevel);
      appendToken(tok.text);
      advancePrev();
      continue;
    }

    if (upper === 'CASE') {
      openCaseCount += 1;
      appendToken(tok.text);
      advancePrev();
      continue;
    }

    // IF / ELSEIF / ELSIF / THEN / ELSE control flow
    if (upper === 'IF' && parenDepth === 0 && prevToken?.upper !== 'END') {
      if (inTsIfCondition) {
        inTsIfCondition = false;
        singleStmtIfDepth += 1;
        indentLevel += 1;
      }
      if (currentLine.trim()) {
        startNewLine(indentLevel);
      }
      inTsIfCondition = true;
      appendToken(tok.text);
      advancePrev();
      continue;
    }

    if ((upper === 'ELSEIF' || upper === 'ELSIF') && parenDepth === 0 && openCaseCount === 0) {
      inTsIfCondition = true;
      if (openThenIfCount > 0) {
        indentLevel = Math.max(0, indentLevel - 1);
      }
      startNewLine(indentLevel);
      appendToken(tok.text);
      advancePrev();
      continue;
    }

    if (upper === 'THEN' && parenDepth === 0 && openCaseCount === 0 && inTsIfCondition) {
      inTsIfCondition = false;
      appendToken(tok.text);
      if (prevPrevToken?.upper !== 'ELSEIF' && prevPrevToken?.upper !== 'ELSIF') {
        // Check if this THEN belongs to the initial IF (not an ELSEIF)
      }
      if (!currentLine.trimStart().toUpperCase().startsWith('ELSEIF') &&
          !currentLine.trimStart().toUpperCase().startsWith('ELSIF')) {
        openThenIfCount += 1;
      }
      indentLevel += 1;
      startNewLine(indentLevel);
      advancePrev();
      continue;
    }

    if (upper === 'ELSE' && parenDepth === 0 && openCaseCount === 0) {
      inTsIfCondition = false;
      inSelectListDepth = null;
      if (singleStmtIfDepth > 0) {
        indentLevel = Math.max(0, indentLevel - singleStmtIfDepth);
        singleStmtIfDepth = 0;
      }

      if (openThenIfCount > 0) {
        indentLevel = Math.max(0, indentLevel - 1);
        startNewLine(indentLevel);
        appendToken(tok.text);
        indentLevel += 1;
        startNewLine(indentLevel);
        advancePrev();
        continue;
      }

      startNewLine(indentLevel);
      if (next?.upper === 'IF') {
        appendToken(`${tok.text} ${next.text}`);
        inTsIfCondition = true;
        advancePrev(next);
        i += 1;
        continue;
      }

      appendToken(tok.text);
      if (next && next.upper !== 'BEGIN') {
        singleStmtIfDepth += 1;
        indentLevel += 1;
        startNewLine(indentLevel);
      }
      advancePrev();
      continue;
    }

    // BEGIN / END blocks
    if (upper === 'BEGIN') {
      inProcedureHeader = false;
      procParamParenDepth = null;
      inSelectListDepth = null;
      inTsIfCondition = false;
      if (currentLine.trim()) {
        startNewLine(indentLevel);
      }

      if (next?.upper === 'TRY' || next?.upper === 'CATCH') {
        appendToken(`${tok.text} ${next.text}`);
        indentLevel += 1;
        startNewLine(indentLevel);
        advancePrev(next);
        i += 1;
        continue;
      }

      if (
        next?.upper === 'TRAN' ||
        next?.upper === 'TRANSACTION' ||
        next?.upper === 'DISTRIBUTED'
      ) {
        appendToken(tok.text);
        advancePrev();
        continue;
      }

      appendToken(tok.text);
      indentLevel += 1;
      startNewLine(indentLevel);
      advancePrev();
      continue;
    }

    if (upper === 'END') {
      if (openCaseCount > 0) {
        openCaseCount -= 1;
        appendToken(tok.text);
        advancePrev();
        continue;
      }

      inSelectListDepth = null;
      inTsIfCondition = false;
      if (singleStmtIfDepth > 0) {
        indentLevel = Math.max(0, indentLevel - singleStmtIfDepth);
        singleStmtIfDepth = 0;
      }

      if (next?.upper === 'IF' && openThenIfCount > 0) {
        openThenIfCount = Math.max(0, openThenIfCount - 1);
        indentLevel = Math.max(0, indentLevel - 1);
        startNewLine(indentLevel);
        appendToken(`${tok.text} ${next.text}`);
        advancePrev(next);
        i += 1;
        if (tokens[i + 1] && tokens[i + 1].type !== 'semi') {
          startNewLine(indentLevel);
        }
        continue;
      }

      indentLevel = Math.max(0, indentLevel - 1);
      startNewLine(indentLevel);
      appendToken(tok.text);
      if (
        next &&
        next.type !== 'semi' &&
        next.upper !== 'TRY' &&
        next.upper !== 'CATCH' &&
        next.upper !== 'IF' &&
        next.upper !== 'LOOP'
      ) {
        startNewLine(indentLevel);
      }
      advancePrev();
      continue;
    }

    // Opening parenthesis: subquery (SELECT ...) vs procedure parameter list vs normal (...)
    if (tok.type === 'lparen') {
      if (next?.upper === 'SELECT' || next?.upper === 'WITH') {
        appendToken('(');
        afterInsertInto = false;
        parenDepth += 1;
        subqueryParenDepths.push(parenDepth);
        indentLevel += 1;
        startNewLine(indentLevel);
      } else {
        parenDepth += 1;
        if (
          inProcedureHeader &&
          !sawTsParamInHeader &&
          parenDepth === 1 &&
          procParamParenDepth === null
        ) {
          procParamParenDepth = 1;
        }
        appendToken('(');
        afterInsertInto = false;
      }
      advancePrev();
      continue;
    }

    if (tok.type === 'rparen') {
      if (
        subqueryParenDepths.length > 0 &&
        subqueryParenDepths[subqueryParenDepths.length - 1] === parenDepth
      ) {
        subqueryParenDepths.pop();
        if (inSelectListDepth === parenDepth) {
          inSelectListDepth = null;
        }
        indentLevel = Math.max(0, indentLevel - 1);
        startNewLine(indentLevel);
        appendToken(')', true);
      } else {
        if (inProcedureHeader && procParamParenDepth === parenDepth) {
          procParamParenDepth = null;
        }
        appendToken(')', true);
      }
      parenDepth = Math.max(0, parenDepth - 1);
      advancePrev();
      continue;
    }

    if (tok.type === 'semi') {
      inSelectListDepth = null;
      insideCreateTable = false;
      afterInsertInto = false;
      inTsIfCondition = false;
      appendToken(';', true);
      if (singleStmtIfDepth > 0 && parenDepth === 0) {
        indentLevel = Math.max(0, indentLevel - singleStmtIfDepth);
        singleStmtIfDepth = 0;
      }
      if (next && next.type !== 'line_comment') {
        startNewLine(indentLevel);
      }
      advancePrev();
      continue;
    }

    // Commas: break SELECT list items and procedure-level parameters (never inside DECIMAL(12,2))
    if (tok.type === 'comma') {
      appendToken(',', true);
      if (inSelectListDepth === parenDepth) {
        startNewLine(indentLevel + 1);
      } else if (
        inProcedureHeader &&
        ((procParamParenDepth === null && parenDepth === 0) ||
          (procParamParenDepth !== null && parenDepth === procParamParenDepth))
      ) {
        startNewLine(indentLevel + 1);
      }
      advancePrev();
      continue;
    }

    // Major SQL statements inside blocks
    const statementStarters = new Set([
      'INSERT',
      'UPDATE',
      'DELETE',
      'MERGE',
      'DECLARE',
      'EXEC',
      'EXECUTE',
      'RETURN',
      'RAISERROR',
      'THROW',
      'PRINT',
      'TRUNCATE',
      'OPEN',
      'FETCH',
      'CLOSE',
      'DEALLOCATE',
      'WHILE',
      'COMMIT',
      'ROLLBACK',
    ]);

    if (
      statementStarters.has(upper) &&
      parenDepth === 0 &&
      prevToken?.upper !== 'ON' &&
      prevToken?.upper !== 'OR' &&
      prevToken?.upper !== 'END' &&
      !(upper === 'DELETE' && prevToken?.upper === 'ON') &&
      !(upper === 'UPDATE' && prevToken?.upper === 'ON')
    ) {
      inSelectListDepth = null;
      if (inTsIfCondition) {
        inTsIfCondition = false;
        singleStmtIfDepth += 1;
        indentLevel += 1;
        startNewLine(indentLevel);
      } else if (currentLine.trim()) {
        startNewLine(indentLevel);
      }
      afterInsertInto = upper === 'INSERT' && next?.upper === 'INTO';
      appendToken(tok.text);
      advancePrev();
      continue;
    }

    if (upper === 'SET' && parenDepth === 0) {
      inSelectListDepth = null;
      if (inTsIfCondition) {
        inTsIfCondition = false;
        singleStmtIfDepth += 1;
        indentLevel += 1;
      }
      startNewLine(indentLevel);
      appendToken(tok.text);
      advancePrev();
      continue;
    }

    if (upper === 'SELECT') {
      afterInsertInto = false;
      if (inTsIfCondition && parenDepth === 0) {
        inTsIfCondition = false;
        singleStmtIfDepth += 1;
        indentLevel += 1;
        startNewLine(indentLevel);
      } else if (currentLine.trim() && prevToken?.upper !== 'FOR' && prevToken?.type !== 'lparen') {
        startNewLine(indentLevel);
      } else if (prevToken?.upper === 'FOR') {
        startNewLine(indentLevel + 1);
      }
      appendToken(tok.text);

      // Peek whether SELECT has 2+ top-level columns before FROM/;
      let colCommas = 0;
      let scanDepth = 0;
      for (let k = i + 1; k < tokens.length; k++) {
        const t = tokens[k];
        if (t.type === 'lparen') scanDepth++;
        else if (t.type === 'rparen') {
          if (scanDepth === 0) break;
          scanDepth--;
        } else if (scanDepth === 0) {
          if (t.type === 'comma') colCommas++;
          if (t.upper === 'FROM' || t.type === 'semi' || t.upper === 'INTO') break;
        }
      }

      if (colCommas >= 1) {
        inSelectListDepth = parenDepth;
        startNewLine(indentLevel + 1);
      } else {
        inSelectListDepth = null;
      }

      advancePrev();
      continue;
    }

    // Multi-word joins: INNER JOIN, LEFT JOIN, RIGHT JOIN, FULL JOIN, CROSS JOIN, LEFT OUTER JOIN
    if (
      (upper === 'INNER' || upper === 'LEFT' || upper === 'RIGHT' || upper === 'FULL' || upper === 'CROSS') &&
      (next?.upper === 'JOIN' || next?.upper === 'OUTER')
    ) {
      inSelectListDepth = null;
      startNewLine(indentLevel);
      appendToken(tok.text);
      advancePrev();
      continue;
    }

    if (
      upper === 'JOIN' &&
      prevToken?.upper !== 'INNER' &&
      prevToken?.upper !== 'LEFT' &&
      prevToken?.upper !== 'RIGHT' &&
      prevToken?.upper !== 'FULL' &&
      prevToken?.upper !== 'CROSS' &&
      prevToken?.upper !== 'OUTER'
    ) {
      inSelectListDepth = null;
      startNewLine(indentLevel);
      appendToken(tok.text);
      advancePrev();
      continue;
    }

    if (upper === 'ON' && prevToken?.upper !== 'NOCOUNT') {
      inSelectListDepth = null;
      startNewLine(indentLevel + 1);
      appendToken(tok.text);
      advancePrev();
      continue;
    }

    // Clauses that start on a new line
    if (
      upper === 'FROM' ||
      upper === 'WHERE' ||
      upper === 'HAVING' ||
      upper === 'VALUES' ||
      upper === 'OUTPUT' ||
      upper === 'RETURNING' ||
      upper === 'UNION' ||
      upper === 'INTERSECT' ||
      upper === 'EXCEPT' ||
      (upper === 'INTO' && prevToken?.upper !== 'INSERT' && prevToken?.upper !== 'MERGE') ||
      (upper === 'GROUP' && next?.upper === 'BY') ||
      (upper === 'ORDER' && next?.upper === 'BY')
    ) {
      if (!(upper === 'FROM' && prevToken?.upper === 'DELETE') && !insideCreateTable) {
        inSelectListDepth = null;
        afterInsertInto = false;
        startNewLine(indentLevel);
        appendToken(tok.text);
        advancePrev();
        continue;
      }
    }

    if (
      (upper === 'AND' || upper === 'OR') &&
      prevToken?.upper !== 'CREATE' &&
      parenDepth === 0 &&
      !inTsIfCondition
    ) {
      if (currentLine.trim()) {
        startNewLine(indentLevel + 1);
        appendToken(tok.text);
        advancePrev();
        continue;
      }
    }

    appendToken(tok.text);
    advancePrev();
  }

  flushLine();
  return lines.join('\n');
}
