export const communityApi = process.env.NEXT_PUBLIC_COMMUNITY_API || '/api/community';

export async function request<T>(route: string, data?: unknown): Promise<T> {
  const form = data instanceof FormData;
  const response = await fetch(communityApi + route, {
    method: data === undefined ? 'GET' : 'POST',
    credentials: 'same-origin', cache: 'no-store',
    headers: data === undefined || form ? {} : {'Content-Type':'application/json'},
    body: data === undefined ? undefined : form ? data : JSON.stringify(data)
  });
  const result = await response.json().catch(() => {throw Object.assign(new Error('The community service is offline.'), {status:503});});
  if (!response.ok) throw Object.assign(new Error(result.error || 'The request could not be completed.'), {status:response.status});
  return result as T;
}
