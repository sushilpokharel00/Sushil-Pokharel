import React, { useEffect, useRef, useState } from 'react';
import {
  getAuthRedirectUrl,
  getDashboardPath,
  getUsernameError,
  isEmailIdentifier,
  isPasswordRecoveryUrl,
  normalizeUsername,
} from './lib/auth-routing.js';
import { apiRequest } from './lib/api.js';
import { authClient, isSuperAdmin } from './lib/auth-client.js';
import { getPasswordPolicyError } from './lib/password-policy.js';
import { navigateTo, sitePath } from './site-path.js';

const authRedirectOrigin = import.meta.env.VITE_AUTH_REDIRECT_URL?.trim()
  || 'https://sushilpokharel00.com.np';
const adminContact = {
  name: import.meta.env.VITE_ADMIN_CONTACT_NAME?.trim() || '',
  phone: import.meta.env.VITE_ADMIN_CONTACT_PHONE?.trim() || '',
  email: import.meta.env.VITE_ADMIN_CONTACT_EMAIL?.trim() || '',
};

function setPageMetadata(title, description) {
  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', description);
}

function getAuthErrorMessage(error) {
  if (!error) return 'The request could not be completed. Please try again.';
  const code = error.code;
  const message = typeof error.message === 'string' ? error.message.trim() : '';
  if (code === 'INVALID_EMAIL_OR_PASSWORD' || code === 'INVALID_USERNAME_OR_PASSWORD') {
    return 'The username/email or password is incorrect.';
  }
  if (code === 'EMAIL_NOT_VERIFIED') {
    return 'Confirm your email address first. Check the verification email you received.';
  }
  if (code === 'USER_ALREADY_EXISTS') {
    return 'An account already exists with that email or username.';
  }
  if (code === 'USERNAME_IS_ALREADY_TAKEN') {
    return 'That username is already in use. Choose another username.';
  }
  if (message) return message;
  return 'The request could not be completed. Check your connection and try again.';
}

function AuthField({
  id,
  label,
  type = 'text',
  autoComplete,
  inputMode,
  pattern,
  minLength,
  maxLength,
  value,
  onChange,
  required = true,
}) {
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={id}
        type={type}
        autoComplete={autoComplete}
        inputMode={inputMode}
        pattern={pattern}
        minLength={minLength}
        maxLength={maxLength}
        value={value}
        onChange={onChange}
        required={required}
      />
    </div>
  );
}

export default function AuthPage({
  isAccountPage = false,
  isAdminPage = false,
  initialScreen = 'sign-in',
}) {
  const [session, setSession] = useState(null);
  const [screen, setScreen] = useState(() => (
    isPasswordRecoveryUrl(window.location) ? 'new-password' : 'loading'
  ));
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [qrCode, setQrCode] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [backupCodes, setBackupCodes] = useState([]);
  const [verifiedFactor, setVerifiedFactor] = useState(null);
  const [mfaPassword, setMfaPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const recoveryFlowRef = useRef(isPasswordRecoveryUrl(window.location));

  useEffect(() => {
    const titles = {
      'sign-in': 'Sign in',
      'sign-up': 'Create an account',
      'forgot-password': 'Reset your password',
      'verify-recovery-otp': 'Verify your email',
      account: 'Your account',
      'new-password': 'Choose a new password',
      'mfa-challenge': 'Verify your sign-in',
      'mfa-enroll': 'Set up two-factor authentication',
      'mfa-required': 'Secure administrator sign-in',
      'mfa-disable': 'Manage two-factor authentication',
    };
    const title = isAccountPage && screen === 'sign-in' ? 'Your account' : titles[screen] || 'Your account';
    setPageMetadata(
      `${title} | Sushil Pokharel`,
      isAdminPage
        ? 'Sign in to the administrator dashboard with your administrator account.'
        : 'Create an account or sign in securely to access your dashboard.',
    );
  }, [isAccountPage, isAdminPage, screen]);

  useEffect(() => {
    async function initializeSession() {
      const { data, error } = await authClient.getSession();
      if (error) {
        setNotice({ kind: 'error', text: error.message });
        setScreen(initialScreen);
        return;
      }

      setSession(data);
      if (recoveryFlowRef.current) {
        setScreen('new-password');
        if (new URLSearchParams(window.location.search).has('error')) {
          setNotice({ kind: 'error', text: 'This password reset link is invalid or expired. Request a new one to continue.' });
        }
        return;
      }
      if (!data?.user) {
        if (window.location.pathname.replace(/\/+$/, '') === sitePath('/reset-password')) {
          setScreen('forgot-password');
          return;
        }
        setScreen(initialScreen);
        return;
      }
      if (data.user.forcePasswordReset) {
        setScreen('new-password');
        setNotice({ kind: 'info', text: 'Set a new password before continuing.' });
        return;
      }
      if (
        window.location.pathname.replace(/\/+$/, '') === sitePath('/reset-password')
        && !recoveryFlowRef.current
      ) {
        setScreen('forgot-password');
        return;
      }

      const isSecurityPage = window.location.pathname.replace(/\/+$/, '') === sitePath('/account/security');
      await continueWithSession({ redirectToDashboard: !isSecurityPage });
    }

    initializeSession().catch((error) => {
      setNotice({ kind: 'error', text: error.message || 'Could not restore your sign-in session.' });
      setScreen('sign-in');
    });

  }, [initialScreen]);

  async function continueWithSession({ redirectToDashboard = false } = {}) {
    const { data, error } = await authClient.getSession();
    if (error) throw error;
    const user = data?.user;
    if (!user) throw new Error('Your sign-in session is no longer valid. Sign in again.');

    const isAdmin = isSuperAdmin(user);
    if (isAdminPage && !isAdmin) {
      await authClient.signOut();
      setSession(null);
      setScreen('sign-in');
      throw new Error('Administrator sign-in failed. Check your credentials and try again.');
    }

    const factor = user.twoFactorEnabled ? { id: 'totp', status: 'verified' } : null;
    setVerifiedFactor(factor);

    if (isAdmin && !factor) {
      setScreen('mfa-required');
      return 'mfa-required';
    }

    if (recoveryFlowRef.current) {
      setScreen('new-password');
      return 'new-password';
    }
    if (user.forcePasswordReset) {
      setScreen('new-password');
      return 'new-password';
    }
    if (redirectToDashboard) {
      window.location.replace(sitePath(getDashboardPath(isAdmin ? 'super_admin' : 'user')));
      return 'redirected';
    }
    setScreen('account');
    return 'account';
  }

  async function refreshVerifiedFactor() {
    const { data, error } = await authClient.getSession();
    if (error) throw error;
    const factor = data?.user?.twoFactorEnabled ? { id: 'totp', status: 'verified' } : null;
    setVerifiedFactor(factor);
  }

  async function runAction(action, onSuccess) {
    setBusy(true);
    setNotice(null);
    try {
      const { error, ...result } = await action();
      if (error) throw new Error(getAuthErrorMessage(error));
      if (onSuccess) await onSuccess(result);
    } catch (error) {
      setNotice({ kind: 'error', text: error.message || 'The request could not be completed. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleSignIn(event) {
    event.preventDefault();
    const identifier = username.trim();
    const signIn = isEmailIdentifier(identifier)
      ? () => authClient.signIn.email({
          email: identifier,
          password,
          callbackURL: getAuthRedirectUrl(sitePath(isAdminPage ? '/admin/dashboard' : '/user/dashboard'), authRedirectOrigin),
        })
      : () => authClient.signIn.username({
          username: normalizeUsername(identifier),
          password,
          callbackURL: getAuthRedirectUrl(sitePath(isAdminPage ? '/admin/dashboard' : '/user/dashboard'), authRedirectOrigin),
        });
    await runAction(
      signIn,
      async ({ data }) => {
        setPassword('');
        if (data?.twoFactorRedirect) {
          setScreen('mfa-challenge');
          return;
        }
        const nextScreen = await continueWithSession({ redirectToDashboard: true });
        if (!['mfa-required', 'redirected'].includes(nextScreen)) {
          setNotice({ kind: 'success', text: 'You are signed in.' });
        }
      },
    );
  }

  async function handleSignUp(event) {
    event.preventDefault();
    const usernameError = getUsernameError(username);
    if (usernameError) {
      setNotice({ kind: 'error', text: usernameError });
      return;
    }
    const passwordError = getPasswordPolicyError(password);
    if (passwordError) {
      setNotice({ kind: 'error', text: passwordError });
      return;
    }
    await runAction(
      () => authClient.signUp.email({
        name: fullName.trim(),
        email: email.trim(),
        password,
        username: normalizeUsername(username),
        callbackURL: getAuthRedirectUrl(sitePath('/account'), authRedirectOrigin),
      }),
      async ({ data }) => {
        setPassword('');
        setScreen('sign-in');
        setNotice({ kind: 'success', text: 'Check your email to confirm your account, then sign in.' });
      },
    );
  }

  async function handlePasswordReset(event) {
    event.preventDefault();
    const passwordError = getPasswordPolicyError(newPassword);
    if (passwordError) {
      setNotice({ kind: 'error', text: passwordError });
      return;
    }
    await runAction(
      () => apiRequest('/api/account/admin-password-reset', {
        method: 'POST',
        body: {
          email: email.trim(),
          otp: otp.trim(),
          newPassword,
        },
      }),
      () => {
        setOtp('');
        setNewPassword('');
        setScreen('sign-in');
        setNotice({
          kind: 'success',
          text: 'Your password was reset and an administrator confirmed your account ownership. Sign in with your new password.',
        });
      },
    );
  }

  async function handleSetNewPassword(event) {
    event.preventDefault();
    const passwordError = getPasswordPolicyError(newPassword);
    if (passwordError) {
      setNotice({ kind: 'error', text: passwordError });
      return;
    }
    const token = new URLSearchParams(window.location.search).get('token');
    if (token) {
      await runAction(
        () => authClient.resetPassword({ newPassword, token }),
        () => {
          setNewPassword('');
          recoveryFlowRef.current = false;
          window.history.replaceState(null, '', sitePath('/account'));
          setScreen('sign-in');
          setNotice({ kind: 'success', text: 'Your password has been updated. Sign in with your new password.' });
        },
      );
      return;
    }
    await runAction(
      async () => {
        const result = await authClient.changePassword({ currentPassword, newPassword });
        if (result.error) return result;
        await apiRequest('/api/account/password-reset-complete', { method: 'POST', body: {} });
        return result;
      },
      async () => {
        setNewPassword('');
        setCurrentPassword('');
        await continueWithSession({ redirectToDashboard: true });
        setNotice({ kind: 'success', text: 'Your password has been updated.' });
      },
    );
  }

  async function handleMfaChallenge(event) {
    event.preventDefault();
    await runAction(
      () => authClient.twoFactor.verifyTotp({ code: otp.trim() }),
      async () => {
        setOtp('');
        await refreshVerifiedFactor();
        await continueWithSession({ redirectToDashboard: true });
      },
    );
  }

  async function beginMfaEnrollment() {
    if (!mfaPassword) {
      setScreen('mfa-password');
      return;
    }
    await runAction(
      () => authClient.twoFactor.enable({ password: mfaPassword, method: 'totp' }),
      async ({ data }) => {
        const totpUrl = new URL(data.totpURI);
        setQrCode('');
        setTotpSecret(totpUrl.searchParams.get('secret') ?? '');
        setBackupCodes(data.backupCodes ?? []);
        setMfaPassword('');
        setScreen('mfa-enroll');
      },
    );
  }

  async function handleVerifyEnrollment(event) {
    event.preventDefault();
    await runAction(
      () => authClient.twoFactor.verifyTotp({ code: otp.trim() }),
      async () => {
        setOtp('');
        setQrCode('');
        setTotpSecret('');
        setBackupCodes([]);
        await refreshVerifiedFactor();
        await continueWithSession({ redirectToDashboard: true });
        setNotice({ kind: 'success', text: 'Two-factor authentication is enabled.' });
      },
    );
  }

  async function beginMfaRemoval() {
    if (!verifiedFactor) return;
    setScreen('mfa-disable');
  }

  async function cancelMfaEnrollment() {
    setMfaPassword('');
    setScreen(isAdminPage ? 'mfa-required' : 'account');
  }

  async function handleVerifyRemoval(event) {
    event.preventDefault();
    await runAction(
      () => authClient.twoFactor.disable({ password: mfaPassword }),
      async () => {
        setMfaPassword('');
        setVerifiedFactor(null);
        setScreen('account');
        setNotice({ kind: 'success', text: 'Two-factor authentication has been disabled.' });
      },
    );
  }

  async function handleChangePassword(event) {
    event.preventDefault();
    const passwordError = getPasswordPolicyError(newPassword);
    if (passwordError) {
      setNotice({ kind: 'error', text: passwordError });
      return;
    }
    await runAction(
      () => authClient.changePassword({ currentPassword, newPassword }),
      () => {
        setNewPassword('');
        setCurrentPassword('');
        setNotice({ kind: 'success', text: 'Your password has been changed.' });
      },
    );
  }

  async function handleSignOut() {
    await runAction(
      () => authClient.signOut(),
      () => {
        setSession(null);
        setScreen('sign-in');
        setNotice({ kind: 'success', text: 'You have signed out.' });
      },
    );
  }

  async function handleDeleteAccount(event) {
    event.preventDefault();
    if (deleteConfirmation !== 'DELETE') {
      setNotice({ kind: 'error', text: 'Type DELETE exactly to confirm account deletion.' });
      return;
    }

    await runAction(
      () => apiRequest('/api/account/delete', { method: 'POST', body: {} }),
      () => {
        setSession(null);
        setScreen('sign-in');
        setDeleteConfirmation('');
        setShowDeleteConfirmation(false);
        setNotice({ kind: 'success', text: 'Your account and associated support requests have been deleted.' });
      },
    );
  }

  function goTo(nextScreen) {
    setNotice(null);
    if (!isAdminPage && (nextScreen === 'sign-in' || nextScreen === 'sign-up')) {
      navigateTo(sitePath(nextScreen === 'sign-up' ? '/signup' : '/account'));
      return;
    }
    setScreen(nextScreen);
  }

  let content;

  if (screen === 'loading') {
    content = null;
  } else if (screen === 'sign-up') {
    content = (
      <>
        <span className="auth-eyebrow">CREATE AN ACCOUNT</span>
        <h1>Sign up</h1>
        <p className="auth-description">Choose a username, provide your email address, and create a strong password.</p>
        <form className="auth-form" onSubmit={handleSignUp}>
          <AuthField id="signup-name" label="Name" autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} />
          <AuthField id="signup-username" label="Username (3–32 characters; start with a letter or number)" autoComplete="username" minLength={3} maxLength={32} value={username} onChange={(event) => setUsername(event.target.value)} />
          <AuthField id="signup-email" label="Email address" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          <AuthField id="signup-password" label="Password (8+ characters, upper/lowercase, number and symbol)" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} />
          <label className="auth-consent">
            <input type="checkbox" required />
            <span>
              I agree to the <a href={sitePath('/terms')}>Terms &amp; Conditions</a> and have read the{' '}
              <a href={sitePath('/privacy')}>Privacy Policy</a>.
            </span>
          </label>
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
        </form>
        <p className="auth-switch">Already registered? <button type="button" onClick={() => goTo('sign-in')}>Sign in</button></p>
      </>
    );
  } else if (screen === 'forgot-password') {
    content = (
      <>
        <span className="auth-eyebrow">ACCOUNT RECOVERY</span>
        <h1>Reset your password</h1>
        <p className="auth-description">Contact the administrator for an account-recovery code. The administrator must independently confirm account ownership before issuing it.</p>
        <aside className="auth-notice info admin-contact-details" aria-label="Administrator contact details">
          <strong>Contact an administrator</strong>
          {adminContact.name && <p>Name: {adminContact.name}</p>}
          {adminContact.phone && (
            <p>Phone / WhatsApp: <a href={`https://wa.me/${adminContact.phone.replace(/\D/g, '')}`}>{adminContact.phone}</a></p>
          )}
          {adminContact.email && <p>Email: <a href={`mailto:${adminContact.email}`}>{adminContact.email}</a></p>}
          {!adminContact.name && !adminContact.phone && !adminContact.email && (
            <p>Administrator contact details have not been configured. Contact the site owner through a trusted channel.</p>
          )}
        </aside>
        <form className="auth-form" onSubmit={handlePasswordReset}>
          <AuthField id="reset-email" label="Email address" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          <AuthField
            id="reset-otp"
            label="Six-digit administrator code"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            value={otp}
            onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
          />
          <AuthField
            id="reset-new-password"
            label="New password (8+ characters, upper/lowercase, number and symbol)"
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
          <button className="auth-submit" type="submit" disabled={busy || otp.length !== 6}>
            {busy ? 'Resetting password…' : 'Reset password'}
          </button>
        </form>
        <p className="auth-switch"><button type="button" onClick={() => goTo('sign-in')}>Back to sign in</button></p>
      </>
    );
  } else if (screen === 'mfa-password') {
    content = (
      <>
        <span className="auth-eyebrow">TWO-FACTOR SECURITY</span>
        <h1>Confirm your password</h1>
        <p className="auth-description">Enter your current password to start authenticator setup.</p>
        <form className="auth-form" onSubmit={(event) => { event.preventDefault(); beginMfaEnrollment(); }}>
          <AuthField
            id="mfa-password"
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={mfaPassword}
            onChange={(event) => setMfaPassword(event.target.value)}
          />
          <button className="auth-submit" type="submit" disabled={busy || !mfaPassword}>{busy ? 'Starting…' : 'Continue'}</button>
        </form>
        <p className="auth-switch"><button type="button" onClick={cancelMfaEnrollment}>Cancel</button></p>
      </>
    );
  } else if (screen === 'mfa-challenge') {
    content = (
      <>
        <span className="auth-eyebrow">TWO-FACTOR SECURITY</span>
        <h1>Check your authenticator</h1>
        <p className="auth-description">Enter the current six-digit code from your authenticator app to finish signing in.</p>
        <form className="auth-form" onSubmit={handleMfaChallenge}>
          <AuthField id="login-otp" label="Authenticator code" type="text" autoComplete="one-time-code" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} />
          <button className="auth-submit" type="submit" disabled={busy || otp.length !== 6}>{busy ? 'Verifying…' : 'Verify and sign in'}</button>
        </form>
      </>
    );
  } else if (screen === 'mfa-required') {
    content = (
      <>
        <span className="auth-eyebrow">ADMINISTRATOR SECURITY</span>
        <h1>Secure your administrator account</h1>
        <p className="auth-description">Administrator access requires an authenticator app. Set it up before opening the dashboard.</p>
        <button className="auth-submit" type="button" onClick={beginMfaEnrollment} disabled={busy}>
          {busy ? 'Starting setup…' : 'Set up authenticator'}
        </button>
        <button className="auth-signout" type="button" onClick={handleSignOut} disabled={busy}>Sign out</button>
      </>
    );
  } else if (screen === 'mfa-enroll') {
    content = (
      <>
        <span className="auth-eyebrow">TWO-FACTOR SECURITY</span>
        <h1>Set up your authenticator</h1>
        <p className="auth-description">Add the setup key to your authenticator app, then enter the six-digit code it generates.</p>
        {qrCode && <img className="auth-qr" src={qrCode} alt="Authenticator setup QR code" />}
        <p className="auth-secret"><strong>Setup key</strong><br /><code>{totpSecret}</code></p>
        {backupCodes.length > 0 && (
          <div className="auth-secret">
            <strong>Save these recovery codes</strong>
            <p>Each code can be used once if you lose access to your authenticator.</p>
            <code>{backupCodes.join(' · ')}</code>
          </div>
        )}
        <form className="auth-form" onSubmit={handleVerifyEnrollment}>
          <AuthField id="enroll-otp" label="Authenticator code" type="text" autoComplete="one-time-code" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} />
          <button className="auth-submit" type="submit" disabled={busy || otp.length !== 6}>{busy ? 'Verifying…' : 'Enable two-factor authentication'}</button>
        </form>
        <p className="auth-switch"><button type="button" onClick={cancelMfaEnrollment}>Cancel setup</button></p>
      </>
    );
  } else if (screen === 'mfa-disable') {
    content = (
      <>
        <span className="auth-eyebrow">TWO-FACTOR SECURITY</span>
        <h1>Confirm it’s you</h1>
        <p className="auth-description">Enter your current password to disable two-factor authentication.</p>
        <form className="auth-form" onSubmit={handleVerifyRemoval}>
          <AuthField id="disable-password" label="Current password" type="password" autoComplete="current-password" value={mfaPassword} onChange={(event) => setMfaPassword(event.target.value)} />
          <button className="auth-submit" type="submit" disabled={busy || !mfaPassword}>{busy ? 'Verifying…' : 'Verify and disable'}</button>
        </form>
        <p className="auth-switch"><button type="button" onClick={() => goTo('account')}>Cancel</button></p>
      </>
    );
  } else if (screen === 'new-password') {
    content = (
      <>
        <span className="auth-eyebrow">ACCOUNT SECURITY</span>
        <h1>Choose a new password</h1>
        <p className="auth-description">Use at least 8 characters, including uppercase and lowercase letters, a number, and a special character.</p>
        <form className="auth-form" onSubmit={handleSetNewPassword}>
          {!new URLSearchParams(window.location.search).has('token') && session?.user && (
            <AuthField id="required-current-password" label="Current password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
          )}
          <AuthField id="recovery-password" label="New password" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button>
        </form>
      </>
    );
  } else if (session) {
    content = (
      <>
        <span className="auth-eyebrow">ACCOUNT SECURITY</span>
        <h1>Your account</h1>
        <p className="auth-description">Signed in as <strong>{session.user.email}</strong></p>
        <section className="auth-security">
          <div>
            <h2>Two-factor authentication</h2>
            <p>{verifiedFactor ? 'An authenticator app is protecting your account.' : 'Add an authenticator app for an extra sign-in check.'}</p>
          </div>
          {verifiedFactor
            ? <button className="auth-secondary" type="button" onClick={beginMfaRemoval} disabled={busy}>Disable authenticator</button>
            : <button className="auth-secondary" type="button" onClick={beginMfaEnrollment} disabled={busy}>Set up authenticator</button>}
        </section>
        <form className="auth-form auth-password-form" onSubmit={handleChangePassword}>
          <h2>Change password</h2>
          <AuthField id="account-current-password" label="Current password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
          <AuthField id="account-new-password" label="New password (8+ characters, upper/lowercase, number and symbol)" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Updating…' : 'Change password'}</button>
        </form>
        <button className="auth-signout" type="button" onClick={handleSignOut} disabled={busy}>Sign out</button>
        <section className="account-delete">
          <h2>Delete account</h2>
          <p>This permanently deletes your account and associated support requests. This action cannot be undone.</p>
          {!showDeleteConfirmation ? (
            <button
              className="account-delete-button"
              type="button"
              onClick={() => setShowDeleteConfirmation(true)}
              disabled={busy}
            >
              Delete my account
            </button>
          ) : (
            <form className="auth-form" onSubmit={handleDeleteAccount}>
              <div className="auth-field">
                <label htmlFor="delete-account-confirmation">Type DELETE to confirm</label>
                <input
                  id="delete-account-confirmation"
                  autoComplete="off"
                  value={deleteConfirmation}
                  onChange={(event) => setDeleteConfirmation(event.target.value)}
                  required
                />
              </div>
              <div className="account-delete-actions">
                <button className="account-delete-button" type="submit" disabled={busy || deleteConfirmation !== 'DELETE'}>
                  {busy ? 'Deleting account…' : 'Permanently delete account'}
                </button>
                <button
                  className="auth-secondary"
                  type="button"
                  onClick={() => {
                    setDeleteConfirmation('');
                    setShowDeleteConfirmation(false);
                  }}
                  disabled={busy}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </section>
      </>
    );
  } else {
    content = (
      <>
        <span className="auth-eyebrow">{isAdminPage ? 'ADMINISTRATOR ACCESS' : 'WELCOME BACK'}</span>
        <h1>{isAdminPage ? 'Administrator sign in' : 'Sign in'}</h1>
        <p className="auth-description">
          {isAdminPage
            ? 'Use the username and password for your dedicated administrator account.'
            : 'Sign in with your username and password to open your dashboard.'}
        </p>
        <form className="auth-form" onSubmit={handleSignIn}>
          <AuthField id="signin-username" label="Username or email" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} />
          <AuthField id="signin-password" label="Password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <div className="auth-links">
          <button type="button" onClick={() => goTo('forgot-password')}>Forgot password?</button>
          {!isAdminPage && <button type="button" onClick={() => goTo('sign-up')}>Create account</button>}
        </div>
      </>
    );
  }

  return (
    <>
      <main id="main-content" className="auth-page" tabIndex="-1">
        <div className="auth-layout">
          <aside className="auth-aside">
            <span className="auth-aside-mark" aria-hidden="true">SP</span>
            <span className="auth-eyebrow">YOUR ACCOUNT, YOUR CONTROL</span>
            <h1>Good to have you here.</h1>
            <p>{isAdminPage ? 'Super Admin sign-in is restricted to accounts explicitly granted the trusted Super Admin role.' : 'Sign in or create an account to open your secure user dashboard.'}</p>
            <ul className="auth-benefits">
              <li><span>01</span><div><strong>Secure access</strong><small>Email confirmation, usernames, and strong passwords help protect your account.</small></div></li>
              <li><span>02</span><div><strong>Extra protection</strong><small>Enable an authenticator app for two-factor verification.</small></div></li>
              <li><span>03</span><div><strong>Stay in control</strong><small>Manage your password and security preferences any time.</small></div></li>
            </ul>
          </aside>
          <section className="auth-card" aria-live="polite">
            {notice && <p className={`auth-notice ${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>}
            {content}
            <a className="auth-home-link" href={sitePath('/')}>Return to home</a>
          </section>
        </div>
      </main>
    </>
  );
}
