export const communityApi = (process.env.NEXT_PUBLIC_COMMUNITY_API || '/api/community').replace(/\/$/, '');

export function isWorkerApiMode(): boolean {
  return communityApi.endsWith('/api/v1') || /^https?:\/\//i.test(communityApi);
}

export async function request<T>(route: string, data?: unknown): Promise<T> {
  const form = data instanceof FormData;
  const response = await fetch(communityApi + route, {
    method: data === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: data === undefined || form ? {} : { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : form ? data : JSON.stringify(data),
  });
  const result = await response.json().catch(() => {
    throw Object.assign(new Error('The community service is offline.'), { status: 503 });
  });
  if (!response.ok) {
    throw Object.assign(
      new Error((result as { error?: string | { message?: string } })?.error?.toString() || 'The request could not be completed.'),
      { status: response.status }
    );
  }
  return result as T;
}

export async function workerRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    token?: string | null;
  } = {}
): Promise<T> {
  const isForm = options.body instanceof FormData;
  const headers = new Headers();
  if (options.token) {
    headers.set('Authorization', `Bearer ${options.token}`);
  }
  if (options.body !== undefined && !isForm) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${communityApi}${path}`, {
    method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
    cache: 'no-store',
    headers,
    body:
      options.body === undefined
        ? undefined
        : isForm
          ? (options.body as FormData)
          : JSON.stringify(options.body),
  });

  const payload = await response.json().catch(() => {
    throw Object.assign(new Error('The PixelMint API service is unreachable.'), { status: response.status || 503 });
  });

  if (!response.ok) {
    const errField = (payload as { error?: string | { code?: string; message?: string } }).error;
    const message =
      typeof errField === 'string'
        ? errField
        : errField?.message || 'The request could not be completed.';
    const code = typeof errField === 'object' ? errField?.code : undefined;
    throw Object.assign(new Error(message), { status: response.status, code });
  }

  return payload as T;
}

export async function workerDownloadBlob(path: string, token: string): Promise<{ blob: Blob; filename: string | null }> {
  const response = await fetch(`${communityApi}${path}`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw Object.assign(new Error('Protected file download failed.'), { status: response.status });
  }
  const disp = response.headers.get('content-disposition') ?? '';
  const match = /filename="?([^";]+)"?/i.exec(disp);
  return {
    blob: await response.blob(),
    filename: match?.[1] ?? null,
  };
}
