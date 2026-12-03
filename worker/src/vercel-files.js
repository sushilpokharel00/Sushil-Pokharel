import { del, get, list, put } from '@vercel/blob';

export function createVercelFiles() {
  return {
    async put(pathname, body, options = {}) {
      return put(pathname, body, {
        access: 'private',
        allowOverwrite: true,
        contentType: options.httpMetadata?.contentType,
      });
    },
    async get(pathname) {
      const blob = await get(pathname, { access: 'private' });
      if (!blob) return null;

      return {
        body: blob.stream,
        httpEtag: blob.blob.etag,
        writeHttpMetadata(headers) {
          headers.set('content-type', blob.blob.contentType);
          headers.set('content-disposition', blob.blob.contentDisposition);
        },
      };
    },
    async delete(pathnames) {
      return del(pathnames);
    },
    async list({ prefix, limit, cursor }) {
      const result = await list({ prefix, limit, cursor });
      return {
        objects: result.blobs.map((blob) => ({ key: blob.pathname })),
        cursor: result.cursor,
        truncated: result.hasMore,
      };
    },
  };
}
