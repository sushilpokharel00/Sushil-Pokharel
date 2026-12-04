import React, { useEffect, useState } from 'react';
import CookieConsent, { OPEN_COOKIE_SETTINGS_EVENT } from './CookieConsent.jsx';
import {
  AndroidAppPage,
  ContactPage,
  DisclaimerPage,
  ExtensionPrivacyPage,
  HomeContent,
  PrivacyPage,
} from './InfoPages.jsx';
import { sitePath } from './site-path.js';
import {
  COOKIE_PREFERENCES_KEY,
  parseCookiePreferences,
  serializeCookiePreferences,
} from './lib/cookie-preferences.js';
import { applyTheme, getInitialTheme, storeTheme } from './lib/theme.js';

function setPageMetadata(title, description) {
  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  document.querySelector('link[rel="canonical"]')?.setAttribute(
    'href',
    `https://sushilpokharel00.com.np${window.location.pathname}`,
  );
}

function getPagePathname() {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');
  if (!basePath || basePath === '/') return pathname;
  if (pathname === basePath) return '/';
  return pathname.startsWith(`${basePath}/`) ? pathname.slice(basePath.length) : pathname;
}

function Brand() {
  return <a className="brand" href={sitePath('/')} aria-label="Sushil Pokharel home">Sushil Pokharel</a>;
}

function Header({ currentPath }) {
  const [theme, setTheme] = useState(() => getInitialTheme({
    storage: window.localStorage,
    mediaQuery: window.matchMedia('(prefers-color-scheme: dark)'),
  }));

  function toggleTheme() {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    applyTheme(nextTheme);
    storeTheme(nextTheme, window.localStorage);
  }

  return (
    <header className="site-header">
      <div className="header-inner">
        <Brand />
        <nav className="header-nav" aria-label="Main navigation">
          <a href={sitePath('/')} aria-current={currentPath === '/' ? 'page' : undefined}>Home</a>
          <a href={sitePath('/#projects')}>Projects</a>
          <a href={sitePath('/contact')} aria-current={currentPath === '/contact' ? 'page' : undefined}>Contact</a>
          <button
            className="theme-toggle"
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            aria-pressed={theme === 'dark'}
          >
            {theme === 'dark' ? (
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
                <circle cx="10" cy="10" r="3.25" />
                <path d="M10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6 16 16M16 4l-1.4 1.4M5.4 14.6 4 16" />
              </svg>
            ) : (
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
                <path d="M16.6 12.2A7 7 0 0 1 7.8 3.4 7 7 0 1 0 16.6 12.2Z" />
              </svg>
            )}
          </button>
        </nav>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-container">
        <div className="footer-grid">
          <div className="footer-about">
            <Brand />
            <p>A personal website by Sushil Pokharel in Bhaktapur, Nepal.</p>
          </div>
          <nav className="footer-column" aria-label="Explore">
            <h2>Explore</h2>
            <a href={sitePath('/#about')}>About</a>
            <a href={sitePath('/#projects')}>Projects</a>
            <a href={sitePath('/contact')}>Contact</a>
          </nav>
          <nav className="footer-column" aria-label="Policies">
            <h2>Information</h2>
            <a href={sitePath('/terms')}>Terms</a>
            <a href={sitePath('/privacy')}>Privacy</a>
            <a href={sitePath('/disclaimer')}>Disclaimer</a>
          </nav>
        </div>
        <div className="footer-bottom">
          <span>Bhaktapur, Nepal · © {new Date().getFullYear()} Sushil Pokharel</span>
          <button
            className="footer-cookie-settings"
            type="button"
            onClick={() => window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS_EVENT))}
          >
            Cookie settings
          </button>
        </div>
      </div>
    </footer>
  );
}

function TermsPage() {
  useEffect(() => {
    setPageMetadata('Terms & Conditions | Sushil Pokharel', 'Terms for using this personal website.');
  }, []);

  return (
    <>
      <Header currentPath="/terms" />
      <main id="main-content" className="info-page" tabIndex="-1">
        <div className="info-shell">
          <header className="info-intro">
            <span className="eyebrow"><span /> WEBSITE INFORMATION</span>
            <h1>Terms &amp; Conditions</h1>
            <p>These terms apply to this personal website and its public information.</p>
          </header>
          <article className="info-content">
            <section className="info-section">
              <h2>Using this website</h2>
              <p>
                You may browse and link to public pages for lawful, personal,
                and informational use. Do not misuse the website, interfere
                with its availability, or infringe another person’s rights.
              </p>
            </section>
            <section className="info-section">
              <h2>Content and external links</h2>
              <p>
                Website content is provided for general information and may
                change. Project names and third-party links belong to their
                respective owners. External sites have their own terms and
                privacy practices.
              </p>
            </section>
            <section className="info-section">
              <h2>Availability and contact</h2>
              <p>
                I work to keep the website available and current, but do not
                guarantee uninterrupted access or that every page is
                error-free. Questions can be sent through the{' '}
                <a href={sitePath('/contact')}>contact page</a>.
              </p>
            </section>
          </article>
        </div>
      </main>
      <Footer />
    </>
  );
}

function NotFoundPage() {
  useEffect(() => {
    setPageMetadata('Page not found | Sushil Pokharel', 'The requested page could not be found.');
  }, []);

  return (
    <>
      <Header />
      <main id="main-content" className="info-page" tabIndex="-1">
        <div className="info-shell">
          <span className="eyebrow"><span /> 404</span>
          <h1>Page not found</h1>
          <p>The page may have moved. Return to the <a href={sitePath('/')}>home page</a>.</p>
        </div>
      </main>
      <Footer />
    </>
  );
}

export default function App() {
  const pathname = getPagePathname();
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [cookieConsent, setCookieConsent] = useState(() => {
    try {
      return {
        preferences: parseCookiePreferences(window.localStorage.getItem(COOKIE_PREFERENCES_KEY)),
        error: '',
      };
    } catch (error) {
      console.error('Could not read the saved cookie preferences.', error);
      return { preferences: null, error: 'Browser storage is unavailable. Optional choices will remain off.' };
    }
  });

  function saveCookiePreferences(preferences) {
    const savedPreferences = { essential: true, advertising: preferences.advertising === true };
    try {
      window.localStorage.setItem(COOKIE_PREFERENCES_KEY, serializeCookiePreferences(savedPreferences));
    } catch (error) {
      console.error('Could not save the cookie preferences.', error);
      setCookieConsent((current) => ({ ...current, error: 'Your choice could not be saved. Enable browser storage and try again.' }));
      return false;
    }
    setCookieConsent({ preferences: savedPreferences, error: '' });
    return true;
  }

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (cookieConsent.preferences?.advertising !== true) return undefined;
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9524843236354830';
    document.head.appendChild(script);
    return () => script.remove();
  }, [cookieConsent.preferences?.advertising]);

  let pageContent;
  if (pathname === '/') {
    pageContent = <><Header currentPath={pathname} /><HomeContent /><Footer /></>;
  } else if (pathname === '/contact') {
    pageContent = <ContactPage Header={Header} Footer={Footer} />;
  } else if (pathname === '/privacy' || pathname === '/privacy-policy') {
    pageContent = <PrivacyPage Header={Header} Footer={Footer} />;
  } else if (pathname === '/extension-privacy-policy') {
    pageContent = <ExtensionPrivacyPage Header={Header} Footer={Footer} />;
  } else if (pathname === '/disclaimer') {
    pageContent = <DisclaimerPage Header={Header} Footer={Footer} />;
  } else if (pathname === '/android' || pathname === '/android-app' || pathname === '/app') {
    pageContent = <AndroidAppPage Header={Header} Footer={Footer} />;
  } else if (pathname === '/terms') {
    pageContent = <TermsPage />;
  } else {
    pageContent = <NotFoundPage />;
  }

  return (
    <>
      {!isOnline && <div className="offline-banner" role="status">Offline mode</div>}
      <a className="skip-link" href="#main-content">Skip to main content</a>
      {pageContent}
      <CookieConsent
        preferences={cookieConsent.preferences}
        onSave={saveCookiePreferences}
        error={cookieConsent.error}
      />
    </>
  );
}
