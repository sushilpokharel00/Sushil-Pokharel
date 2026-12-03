import { createAuthClient } from 'better-auth/react';
import { adminClient, twoFactorClient, usernameClient } from 'better-auth/client/plugins';
import { apiBaseUrl } from './api.js';

export const authClient = createAuthClient({
  baseURL: apiBaseUrl,
  fetchOptions: {
    credentials: 'include',
  },
  plugins: [
    usernameClient(),
    twoFactorClient(),
    adminClient(),
  ],
});

export function isSuperAdmin(user) {
  return user?.role === 'admin';
}
