import { betterAuth } from 'better-auth';
import { admin, twoFactor, username } from 'better-auth/plugins';
import { sendEmail } from './email.js';

function getAllowedOrigins(env) {
  return [
    env.SITE_ORIGIN,
    ...(env.ALLOWED_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean),
  ];
}

export function createAuth(env, requestUrl) {
  const origin = new URL(requestUrl).origin;
  return betterAuth({
    appName: 'Sushil Pokharel',
    baseURL: origin,
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB.pool ?? env.DB,
    trustedOrigins: getAllowedOrigins(env),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      sendResetPassword: async ({ user, url }) => {
        await sendEmail(env, {
          to: user.email,
          subject: 'Reset your password',
          body: 'A password reset was requested for your account. This link can be used once and expires shortly.',
          actionUrl: url,
          actionLabel: 'Reset password',
        });
      },
      onPasswordReset: async ({ user }) => {
        await env.DB.prepare(
          'UPDATE "user" SET forcePasswordReset = FALSE, updatedAt = ? WHERE id = ?',
        ).bind(new Date().toISOString(), user.id).run();
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: false,
      sendVerificationEmail: async ({ user, url }) => {
        await sendEmail(env, {
          to: user.email,
          subject: 'Confirm your email address',
          body: 'Confirm your email address to finish creating your account.',
          actionUrl: url,
          actionLabel: 'Confirm email',
        });
      },
    },
    user: {
      additionalFields: {
        forcePasswordReset: {
          type: 'boolean',
          required: false,
          defaultValue: false,
          input: false,
        },
      },
      changeEmail: {
        enabled: true,
        sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
          await sendEmail(env, {
            to: newEmail,
            subject: 'Confirm your new email address',
            body: `Confirm this email address for your account: ${user.email}`,
            actionUrl: url,
            actionLabel: 'Confirm email change',
          });
        },
      },
    },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 32,
        usernameValidator: (value) => /^[a-z0-9][a-z0-9._-]{2,31}$/.test(value),
      }),
      twoFactor({ issuer: 'Sushil Pokharel' }),
      admin(),
    ],
    advanced: {
      ipAddress: {
        ipAddressHeaders: ['cf-connecting-ip'],
      },
    },
  });
}
