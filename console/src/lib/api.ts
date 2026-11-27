export class ConsoleApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getConsoleApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_COMMUNITY_API?.trim();
  if (configured) {
    return configured.replace(/\/$/, '');
  }
  return 'http://127.0.0.1:8787/api/v1';
}

export type TokenProvider = () => Promise<string | null>;

export async function apiRequest<T>(
  path: string,
  getToken: TokenProvider,
  init: RequestInit = {}
): Promise<T> {
  const token = await getToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${getConsoleApiBaseUrl()}${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  });

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const errObj =
      parsed && typeof parsed === 'object' && 'error' in parsed
        ? (parsed as { error?: { code?: string; message?: string } }).error
        : null;
    throw new ConsoleApiError(
      res.status,
      errObj?.code ?? 'API_ERROR',
      errObj?.message ?? `Request failed (${res.status})`
    );
  }

  return parsed as T;
}

export async function apiDownloadBlob(
  path: string,
  getToken: TokenProvider
): Promise<{ blob: Blob; filename: string | null }> {
  const token = await getToken();
  const headers = new Headers();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(`${getConsoleApiBaseUrl()}${path}`, {
    headers,
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new ConsoleApiError(res.status, 'DOWNLOAD_FAILED', `Download failed (${res.status})`);
  }
  const disp = res.headers.get('content-disposition') ?? '';
  const match = /filename="?([^";]+)"?/i.exec(disp);
  return {
    blob: await res.blob(),
    filename: match?.[1] ?? null,
  };
}
