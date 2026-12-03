export const apiBaseUrl = (
  import.meta.env.VITE_API_BASE_URL?.trim()
  || (import.meta.env.DEV
    ? 'http://localhost:8787'
    : 'https://api.sushilpokharel00.com.np')
).replace(/\/+$/, '');

export async function apiRequest(path, { method = 'GET', body, headers, ...options } = {}) {
  const requestHeaders = new Headers(headers);
  let requestBody = body;
  if (body !== undefined && !(body instanceof FormData) && !(body instanceof Blob)) {
    requestHeaders.set('content-type', 'application/json');
    requestBody = JSON.stringify(body);
  }
  const response = await fetch(new URL(path, `${apiBaseUrl}/`), {
    ...options,
    method,
    body: requestBody,
    headers: requestHeaders,
    credentials: 'include',
  });
  const contentType = response.headers.get('content-type') ?? '';
  const result = contentType.includes('application/json')
    ? await response.json()
    : await response.text();
  if (!response.ok) {
    const error = new Error(typeof result?.error === 'string' ? result.error : `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return result;
}

export function fileUrl(bucket, path) {
  return new URL(`/api/files/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`, `${apiBaseUrl}/`).toString();
}

export async function uploadFile(bucket, path, file) {
  if (import.meta.env.VITE_DIRECT_BLOB_UPLOAD === 'true') {
    const { upload } = await import('@vercel/blob/client');
    await upload(`${bucket}/${path}`, file, {
      access: 'private',
      contentType: file.type,
      handleUploadUrl: new URL('/api/files/upload', `${apiBaseUrl}/`).toString(),
    });
    return { path };
  }

  const form = new FormData();
  form.set('path', path);
  form.set('file', file);
  return apiRequest(`/api/files/${bucket}`, { method: 'POST', body: form });
}

export async function deleteFile(bucket, path) {
  return apiRequest(`/api/files/${bucket}`, { method: 'DELETE', body: { path } });
}
