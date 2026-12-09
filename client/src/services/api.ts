const API_URL = import.meta.env.VITE_API_URL;

if (!API_URL) {
  throw new Error('VITE_API_URL is not configured.');
}

let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let onSessionExpired: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function setSessionExpiredHandler(handler: () => void): void {
  onSessionExpired = handler;
}

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

interface RefreshResponse {
  accessToken: string;
}

function isAuthEndpoint(endpoint: string): boolean {
  return endpoint.startsWith('/auth/');
}

function getErrorMessage(data: unknown): string {
  if (
    typeof data === 'object' &&
    data !== null &&
    'message' in data &&
    typeof data.message === 'string'
  ) {
    return data.message;
  }

  return 'Something went wrong.';
}

async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const response = await fetch(`${API_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });

        const data: unknown = await response.json().catch(() => null);

        if (!response.ok) {
          throw new ApiError(getErrorMessage(data), response.status, data);
        }

        const result = data as RefreshResponse;

        if (!result.accessToken) {
          throw new Error('Refresh response did not contain an access token.');
        }

        setAccessToken(result.accessToken);
        return result.accessToken;
      } catch {
        setAccessToken(null);
        onSessionExpired?.();
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const headers = new Headers(options.headers);

  if (options.body !== undefined && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const body =
    options.body === undefined
      ? undefined
      : options.body instanceof FormData
        ? options.body
        : JSON.stringify(options.body);

  const tokenUsed = accessToken;

  if (tokenUsed) {
    headers.set('Authorization', `Bearer ${tokenUsed}`);
  }

  const requestOptions: RequestInit = {
    ...options,
    headers,
    body,
    credentials: 'include',
  };

  let response = await fetch(`${API_URL}${endpoint}`, requestOptions);

  if (response.status === 401 && !isAuthEndpoint(endpoint)) {
    // Another request may already have refreshed the token.
    let newToken: string | null;

    if (tokenUsed && tokenUsed !== accessToken) {
      newToken = accessToken;
    } else {
      newToken = await refreshAccessToken();
    }

    if (newToken) {
      const retryHeaders = new Headers(headers);
      retryHeaders.set('Authorization', `Bearer ${newToken}`);

      response = await fetch(`${API_URL}${endpoint}`, {
        ...requestOptions,
        headers: retryHeaders,
      });
    }
  }

  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(getErrorMessage(data), response.status, data);
  }

  return data as T;
}


export async function streamNotifications(
  onNotification: () => void,
  signal: AbortSignal
): Promise<void> {
  // Reuse the existing access token, refreshing if necessary.
  let token = accessToken ?? await refreshAccessToken();

  if (!token) {
    throw new ApiError('Authentication required.', 401);
  }

  let response = await fetch(`${API_URL}/notifications/stream`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'text/event-stream',
    },
    credentials: 'include',
    signal,
  });

  // Retry once if the access token expired.
  if (response.status === 401) {
    if (accessToken && token !== accessToken) {
      token = accessToken;
    } else {
      token = await refreshAccessToken();
    }

    if (!token) {
      throw new ApiError('Authentication required.', 401);
    }

    response = await fetch(`${API_URL}/notifications/stream`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'text/event-stream',
      },
      credentials: 'include',
      signal,
    });
  }

  if (!response.ok) {
    const data: unknown = await response.json().catch(() => null);
    throw new ApiError(
      getErrorMessage(data),
      response.status,
      data
    );
  }

  if (!response.body) {
    throw new Error('Notification stream response has no body.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read();

      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? '';

      for (const event of events) {
        const lines = event.split(/\r?\n/);
        const eventName = lines
          .find((line) => line.startsWith('event:'))
          ?.slice(6)
          .trim();

        if (eventName === 'notification') {
          onNotification();
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
