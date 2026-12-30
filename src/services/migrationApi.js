const RAW_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';
const BASE_URL = RAW_BASE_URL.replace(/\/+$/, '');
const RAW_API_TOKEN = (import.meta.env.VITE_API_TOKEN ?? '').trim();
const API_TOKEN = RAW_API_TOKEN.replace(/^Bearer\s+/i, '').trim();

// In Vite dev mode, use the proxy paths configured in vite.config.js to avoid browser CORS blocks.
export const MIGRATIONS_ENDPOINT = import.meta.env.DEV
  ? '/api/v1/migrations'
  : `${BASE_URL}/api/v1/migrations`;

export const HEALTH_CHECK_ENDPOINT = import.meta.env.DEV
  ? '/health_check'
  : `${BASE_URL}/health_check`;

export class MigrationApiError extends Error {
  constructor({ title, message, status = null, detail = '' }) {
    super(message);
    this.name = 'MigrationApiError';
    this.title = title;
    this.status = status;
    this.detail = detail;
  }
}

/**
 * Extract the converted stored procedure string from the MigrationResponse envelope
 * or common fallback response shapes.
 */
function extractConvertedSp(payload) {
  if (typeof payload === 'string') {
    return payload.replace(/\r\n?/g, '\n');
  }

  if (payload && typeof payload === 'object') {
    if (typeof payload.data?.converted_code === 'string') {
      return payload.data.converted_code.replace(/\r\n?/g, '\n');
    }

    const candidateKeys = [
      'converted_code',
      'converted_sp',
      'converted_sql',
      'migrated_sp',
      'target_sp',
      'output',
      'result',
      'sql',
      'content',
    ];

    for (const key of candidateKeys) {
      if (typeof payload[key] === 'string') {
        return payload[key].replace(/\r\n?/g, '\n');
      }
      if (payload.data && typeof payload.data[key] === 'string') {
        return payload.data[key].replace(/\r\n?/g, '\n');
      }
    }

    return JSON.stringify(payload, null, 2);
  }

  return '';
}

/**
 * Format FastAPI / Pydantic error payloads into a clean, actionable error object.
 */
function buildApiError(data, status) {
  let rawMessage = '';

  if (typeof data === 'string' && data.trim()) {
    rawMessage = data.trim();
  } else if (data && typeof data === 'object') {
    if (Array.isArray(data.detail)) {
      const messages = data.detail
        .map((item) => {
          if (typeof item === 'string') return item;
          const field = Array.isArray(item?.loc) ? item.loc.slice(1).join('.') : '';
          return field ? `${field}: ${item.msg}` : item?.msg;
        })
        .filter(Boolean);
      if (messages.length > 0) {
        rawMessage = messages.join('\n');
      }
    } else if (typeof data.detail === 'string') {
      rawMessage = data.detail;
    } else if (data.detail && typeof data.detail === 'object') {
      rawMessage =
        data.detail.message || data.detail.error || JSON.stringify(data.detail, null, 2);
    } else if (typeof data.message === 'string') {
      rawMessage = data.message;
    } else if (typeof data.error === 'string') {
      rawMessage = data.error;
    } else {
      rawMessage = JSON.stringify(data, null, 2);
    }
  }

  if (status === 401 || status === 403) {
    return new MigrationApiError({
      title: 'Authorization Failed',
      message:
        rawMessage ||
        'Missing, invalid, or expired API token. Update VITE_API_TOKEN in .env (from POST /api/v1/token) and restart the dev server.',
      status,
    });
  }

  if (status === 501) {
    return new MigrationApiError({
      title: 'Dialect Not Supported Yet',
      message:
        rawMessage ||
        'This source SQL dialect is not yet implemented on the migration backend.',
      status,
    });
  }

  if (status === 422) {
    return new MigrationApiError({
      title: 'SQL Parse or Validation Error',
      message:
        rawMessage ||
        'The stored procedure could not be parsed. Verify the SQL syntax and selected dialect.',
      status,
    });
  }

  if (status >= 500) {
    return new MigrationApiError({
      title: 'Migration Server Error',
      message:
        rawMessage ||
        'The backend encountered an unexpected error while converting this stored procedure.',
      status,
    });
  }

  return new MigrationApiError({
    title: 'Conversion Failed',
    message: rawMessage || `Request failed with HTTP status ${status}.`,
    status,
  });
}

/**
 * Send a stored procedure to the migration endpoint and return the converted result.
 *
 * @param {object} params
 * @param {string} params.sourceCode - Raw stored procedure SQL pasted by the user.
 * @param {'mssql' | 'mysql'} [params.source='mssql'] - Source SQL dialect.
 * @param {string} [params.target='postgres'] - Target SQL dialect.
 * @param {AbortSignal} [params.signal] - Optional abort signal to cancel an in-flight request.
 * @returns {Promise<{ convertedCode: string, issues: Array<Record<string, string>> }>}
 */
export async function convertStoredProcedure({
  sourceCode,
  source = 'mssql',
  target = 'postgres',
  signal,
}) {
  if (!API_TOKEN) {
    throw new MigrationApiError({
      title: 'API Token Required',
      message:
        'Missing VITE_API_TOKEN in .env. Generate an access token from POST /api/v1/token, add it to VITE_API_TOKEN in .env, and restart the dev server.',
      status: 401,
    });
  }

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${API_TOKEN}`,
  };

  let response;
  try {
    response = await fetch(MIGRATIONS_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        source,
        target,
        source_code: sourceCode,
      }),
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new MigrationApiError({
      title: 'Cannot Reach Migration Server',
      message:
        'Unable to connect to the migration backend. Verify the API server is running and VITE_API_BASE_URL is configured correctly.',
      status: 0,
      detail: err.message,
    });
  }

  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await response.json().catch(() => null) : await response.text();

  if (!response.ok) {
    throw buildApiError(data, response.status);
  }

  const issues = Array.isArray(data?.data?.issues)
    ? data.data.issues
    : Array.isArray(data?.issues)
      ? data.issues
      : [];

  return {
    convertedCode: extractConvertedSp(data),
    issues,
  };
}

/**
 * Poll the backend /health_check endpoint and return service availability.
 *
 * @param {AbortSignal} [signal]
 * @returns {Promise<{ ok: boolean, message: string }>}
 */
export async function checkBackendHealth(signal) {
  try {
    const response = await fetch(HEALTH_CHECK_ENDPOINT, {
      method: 'GET',
      cache: 'no-store',
      signal,
    });

    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || !contentType.includes('application/json')) {
      return {
        ok: false,
        message: `Backend returned status ${response.status}`,
      };
    }

    const data = await response.json().catch(() => null);
    if (!data || typeof data.message !== 'string') {
      return { ok: false, message: 'Unexpected health check response' };
    }

    return { ok: true, message: data.message };
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    return {
      ok: false,
      message: 'Backend server is unreachable',
    };
  }
}
