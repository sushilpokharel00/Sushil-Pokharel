import React, { useEffect, useState } from 'react';
import { openExternalUrl } from './native-app.js';
import { getFunctionErrorMessage } from './lib/function-error.js';
import { supabase } from './lib/supabase.js';
import { sitePath } from './site-path.js';

const contactEmail = 'pokharelsushil242@googlemail.com';
const siteOrigin = 'https://sushilpokharel00.com.np';

function setPageMetadata(title, description, path) {
  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  const canonical = document.querySelector('link[rel="canonical"]');
  canonical?.setAttribute('href', `${siteOrigin}${path}`);
}

function PageIntro({ eyebrow, title, description, updated }) {
  return (
    <header className="info-intro">
      <span className="eyebrow"><span /> {eyebrow}</span>
      <h1>{title}</h1>
      <p>{description}</p>
      {updated && <p className="info-updated">Last updated: {updated}</p>}
    </header>
  );
}

function PolicySection({ id, title, children }) {
  return (
    <section className="info-section" id={id}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function InfoLayout({ Header, Footer, eyebrow, title, description, updated, path, children }) {
  useEffect(() => {
    setPageMetadata(`${title} | Sushil Pokharel`, description, path);
  }, [description, path, title]);

  return (
    <>
      <Header />
      <main id="main-content" className="info-page" tabIndex="-1">
        <div className="info-shell">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <a href={sitePath('/')}>Home</a>
            <span aria-hidden="true">/</span>
            <span>{title}</span>
          </nav>
          <PageIntro eyebrow={eyebrow} title={title} description={description} updated={updated} />
          <article className="info-content">{children}</article>
        </div>
      </main>
      <Footer />
    </>
  );
}

export function PrivacyPage({ Header, Footer }) {
  return (
    <InfoLayout
      Header={Header}
      Footer={Footer}
      eyebrow="YOUR INFORMATION"
      title="Privacy Policy"
      description="Learn what information this website handles, why it is used, and the choices available to you."
      updated="November 1, 2026"
      path="/privacy"
    >
      <p>
        This Privacy Policy explains how Sushil Pokharel (“I,” “me,” or “my”)
        handles information when you visit sushilpokharel00.com.np, use its
        account and support features, or download the Android app. It should be
        read with the <a href={sitePath('/terms')}>Terms &amp; Conditions</a>.
      </p>
      <PolicySection title="Information you provide">
        <ul>
          <li>
            <strong>Account information:</strong> your email address and, if you
            choose to provide it, your name. Supabase Auth handles account
            registration, sign-in, password recovery, and authentication
            factors. I do not receive or store your account password in
            readable form.
          </li>
          <li>
            <strong>Support requests:</strong> the subject and message you
            submit while signed in, along with your account ID and email
            address, so I can respond through your support inbox.
          </li>
          <li>
            <strong>Contact and beta emails:</strong> these forms prepare an
            email draft in your email app. The website does not send or store
            the draft; information is shared with the recipient only if you
            choose to send it.
          </li>
          <li>
            <strong>Profile and posts:</strong> your display name, optional
            avatar, and content you choose to save or submit for review. Only
            administrator-approved posts are publicly visible.
          </li>
          <li>
            <strong>Newsletter:</strong> if you subscribe, your email address
            is stored to send occasional updates after you confirm your
            subscription. Emails include an unsubscribe link.
          </li>
        </ul>
      </PolicySection>
      <PolicySection title="Information handled by the website">
        <p>
          Your browser stores the Supabase authentication session so account
          features can work between visits. The site may also receive
          operational information such as the page requested, browser
          information, and network information through the hosting, security,
          and service providers needed to deliver the site.
        </p>
      </PolicySection>
      <PolicySection title="Privacy-preserving site analytics">
        <p>
          If you allow analytics in Cookie settings, the site records daily
          visits by page using a keyed hash derived from the request IP address.
          The raw address is not stored in the analytics table. The records
          help estimate traffic and are not a live-session tracker or an audited
          uptime service.
        </p>
      </PolicySection>
      <PolicySection title="Advertising, cookies, and similar technologies">
        <p>
          Google AdSense is loaded only if you allow advertising technologies
          in Cookie settings. If enabled, Google and its advertising partners
          may use cookies, local storage, web beacons, or similar technologies
          to provide, measure, and personalize ads, subject to your location,
          consent choices, and Google’s settings. Advertising partners may
          receive information such as your browser, device, and visits to this
          site.
        </p>
        <p>
          You can review or change your choices at any time using Cookie
          settings in the footer. You can also manage ad personalization in{' '}
          <a href="https://adssettings.google.com/" target="_blank" rel="noreferrer">Google Ads Settings</a>.
          Browser controls can also remove stored cookies.
        </p>
      </PolicySection>
      <PolicySection title="Why information is used">
        <p>
          Information is used to provide and secure account features, respond
          to support requests, maintain the website, operate advertising where
          enabled, and meet legal obligations. Information is not sold by me.
        </p>
      </PolicySection>
      <PolicySection title="Service providers and international processing">
        <p>
          Supabase provides authentication, database, and storage services.
          Resend delivers newsletter emails. Google provides advertising
          services. Website hosting and delivery providers may process
          technical request data. These providers handle information under
          their own privacy notices and terms.
        </p>
      </PolicySection>
      <PolicySection title="Retention and account deletion">
        <p>
          Account and support information is kept while it is needed to provide
          the relevant features, meet legal obligations, and protect the
          service. You can request deletion of your account from the account
          page. Limited copies may remain temporarily in provider backups.
        </p>
      </PolicySection>
      <PolicySection title="Your choices and rights">
        <p>
          Depending on where you live, you may have rights to access, correct,
          delete, or restrict certain personal information. You can manage your
          account from the <a href={sitePath('/account/security')}>account security page</a> or
          contact me at <a href="mailto:support@sushilpokharel00.com.np">support@sushilpokharel00.com.np</a>.
        </p>
      </PolicySection>
      <PolicySection title="Children’s privacy and security">
        <p>
          The website is not designed to collect personal information from
          children under 13. Reasonable measures are used to protect information,
          but no internet transmission or storage method can be guaranteed
          completely secure.
        </p>
      </PolicySection>
      <PolicySection title="Changes and contact">
        <p>
          This policy may be updated as the site or its services change.
          Questions or privacy requests can be sent to
          <a href="mailto:support@sushilpokharel00.com.np"> support@sushilpokharel00.com.np</a>.
        </p>
      </PolicySection>
    </InfoLayout>
  );
}

export function ExtensionPrivacyPage({ Header, Footer }) {
  return (
    <InfoLayout
      Header={Header}
      Footer={Footer}
      eyebrow="POKHARELSUITE PRO"
      title="PokharelSuite Pro Privacy Policy"
      description="A dedicated privacy policy for the PokharelSuite Pro Chrome extension and its account-related website features."
      updated="December 2, 2026"
      path="/extension-privacy-policy"
    >
      <aside className="policy-verification-note" aria-label="Policy verification status">
        <strong>Implementation status:</strong> This repository does not contain the PokharelSuite Pro
        Chrome extension package, <code>manifest.json</code>, or extension source. Sections that describe
        extension behavior are therefore limited to what can be verified here. Items marked as
        <strong> Developer verification required</strong> must be confirmed before store submission.
      </aside>
      <nav className="policy-toc" aria-label="Privacy policy table of contents">
        <h2>Table of contents</h2>
        <ol>
          {[
            ['introduction', 'Introduction'],
            ['scope', 'Scope'],
            ['collect', 'Information we collect'],
            ['do-not-collect', 'Information we do not collect'],
            ['downloader', 'Media downloader'],
            ['converter', 'Media converter'],
            ['ad-blocker', 'Ad blocker'],
            ['qr-code', 'QR code generator'],
            ['utilities', 'Additional utilities'],
            ['account', 'Account information'],
            ['permissions', 'Browser permissions'],
            ['cookies', 'Cookies'],
            ['analytics', 'Analytics'],
            ['third-party', 'Third-party services'],
            ['sharing', 'Sharing and disclosure'],
            ['retention', 'Storage and retention'],
            ['security', 'Data security'],
            ['rights', 'User rights'],
            ['children', 'Children’s privacy'],
            ['changes', 'Changes'],
            ['contact', 'Contact'],
          ].map(([id, title]) => <li key={id}><a href={`#${id}`}>{title}</a></li>)}
        </ol>
      </nav>
      <div className="policy-effective">
        <span><strong>Effective date:</strong> December 2, 2026</span>
        <span><strong>Last updated:</strong> December 2, 2026</span>
      </div>
      <PolicySection id="introduction" title="1. Introduction">
        <p>This Privacy Policy describes the privacy practices applicable to PokharelSuite Pro, developed by Sushil Pokharel and published through the official website <a href="https://sushilpokharel00.com.np">sushilpokharel00.com.np</a>. It is intended to provide a clear account of local and server-side processing for the extension and its account-related features.</p>
      </PolicySection>
      <PolicySection id="scope" title="2. Scope of This Privacy Policy">
        <p>This policy covers the PokharelSuite Pro extension, including its account section and stated tools. It does not extend to websites you visit, independent third-party applications, or services that operate under their own policies. The extension must use this policy URL: <a href="https://sushilpokharel00.com.np/extension-privacy-policy">https://sushilpokharel00.com.np/extension-privacy-policy</a>.</p>
      </PolicySection>
      <PolicySection id="collect" title="3. Information We Collect">
        <ul>
          <li><strong>Account information when supplied:</strong> Supabase-based account features in this repository use an email address and optional account profile fields such as name, username, phone number, address, emergency contact, and avatar. Developer verification is required to confirm whether these fields are used by PokharelSuite Pro itself.</li>
          <li><strong>Support information:</strong> support requests may include a subject, message, account identifier, email address, and optional attachment.</li>
          <li><strong>Technical and usage information:</strong> the website may process requested pages and network/hosting information needed to deliver and secure services. Consent-based daily page analytics are described below.</li>
        </ul>
      </PolicySection>
      <PolicySection id="do-not-collect" title="4. Information We Do Not Collect">
        <ul>
          <li>This page does not claim that the extension collects information unless the packaged extension implementation and declared permissions confirm it.</li>
          <li>Account passwords are handled through Supabase Auth and are not represented here as readable data stored by the website or developer.</li>
          <li><strong>Developer verification required:</strong> whether the extension collects or stores media files, URLs, QR inputs, browsing history, ad-filter settings, keystrokes, or personal communications.</li>
        </ul>
      </PolicySection>
      <PolicySection id="downloader" title="5. Media Downloader Privacy">
        <p>The Media Downloader may process a URL or selected media in response to a user action. <strong>Developer verification required:</strong> provide the exact supported sites, whether a URL is sent to a server, whether media is downloaded locally or through an external API, whether metadata or history is retained, and whether source pages can receive the requesting IP address.</p>
        <p>No server-side or local retention claim is made here until the downloaded implementation is inspected.</p>
      </PolicySection>
      <PolicySection id="converter" title="6. Media Converter and File Processing">
        <p>Media Converter functionality must be disclosed according to actual processing. <strong>Developer verification required:</strong> confirm whether conversion occurs inside the browser, on a server, or in a third-party API; identify supported file types and size limits; identify temporary file locations; and document retention and deletion behavior. This policy makes no automatic-deletion claim.</p>
      </PolicySection>
      <PolicySection id="ad-blocker" title="7. Ad Blocker and Browser Permissions">
        <p>The Ad Blocker may inspect page or network requests only to the extent required to block or reduce unwanted advertising. <strong>Developer verification required:</strong> confirm which filter lists are used, whether requests are proxied or logged, whether browsing data is stored, and whether rule updates contact any third party.</p>
      </PolicySection>
      <PolicySection id="qr-code" title="8. QR Code Generator Privacy">
        <p>The QR Code Generator should process entered text or URLs to create a visual code. <strong>Developer verification required:</strong> confirm whether generation occurs locally and whether inputs are saved, transmitted, logged, or shared with an API. No unsupported “never leaves your browser” statement is made here until verified.</p>
      </PolicySection>
      <PolicySection id="utilities" title="9. Additional Utility Tools">
        <p>Additional utilities are subject to the same principle: no tool may collect or transmit data beyond what is disclosed in its implementation. <strong>Developer verification required:</strong> list every additional tool and its specific inputs, outputs, permissions, storage behavior, network requests, and third-party dependencies.</p>
      </PolicySection>
      <PolicySection id="account" title="10. Account Information and Management">
        <p>If the extension account section is connected to the website account system, Supabase Auth may manage registration, sign-in, password recovery, session tokens, and account settings. Optional profile data and support messages may be stored in Supabase when submitted. Account actions include profile updates, support requests, session sign-out, and account deletion where implemented.</p>
      </PolicySection>
      <PolicySection id="permissions" title="11. Browser Permissions and Their Purpose">
        <p><strong>Developer verification required:</strong> the Chrome extension package and <code>manifest.json</code> are unavailable in this repository. The final store policy and store listing must list every requested permission and host permission and explain its single, feature-related purpose. Examples must not be inferred or invented.</p>
        <p>Any permission should be enabled or requested only when needed. Broad, unrelated, or unused permissions should be removed before publication.</p>
      </PolicySection>
      <PolicySection id="cookies" title="12. Cookies and Similar Technologies">
        <p>The official website uses local storage for theme and cookie choices and may maintain a Supabase authentication session. Advertising technologies are loaded only after opt-in. <strong>Developer verification required:</strong> identify any cookies or browser storage used directly by PokharelSuite Pro and distinguish extension storage from website cookies.</p>
      </PolicySection>
      <PolicySection id="analytics" title="13. Analytics and Usage Information">
        <p>Optional website analytics record consent-based daily page visits using a keyed hash derived from the request IP address; the raw address is not presented as stored in the analytics table. They provide aggregate traffic information rather than live-session tracking. PokharelSuite Pro must separately disclose any extension telemetry or usage events; none is verified in this repository.</p>
      </PolicySection>
      <PolicySection id="third-party" title="14. Third-Party Services and External APIs">
        <p>Verified website providers include Supabase for authentication, database and storage features, Resend for newsletter delivery, Google AdSense for optional advertising, and GitHub Pages for website hosting. <strong>Developer verification required:</strong> disclose every media, conversion, ad-filter, QR, account, analytics, update, crash-reporting, or other external service used by the extension, including provider names and relevant processing.</p>
      </PolicySection>
      <PolicySection id="sharing" title="15. Data Sharing and Disclosure">
        <p>Website information is not sold. It may be processed by providers required to operate authentication, hosting, storage, email, support, or consent-based advertising. Extension data sharing is <strong>developer verification required</strong>. Information may be disclosed if legally required, to protect users or the service, or in connection with a lawful transfer, but no claim beyond actual implementation is made here.</p>
      </PolicySection>
      <PolicySection id="retention" title="16. Data Storage and Retention">
        <p>Website account, support, and profile information is retained while needed for the relevant feature, legal obligations, and service protection. Backups may remain temporarily. <strong>Developer verification required:</strong> identify extension storage type and location, account synchronization, downloaded or converted file retention, cache retention, backup behavior, and deletion timelines.</p>
      </PolicySection>
      <PolicySection id="security" title="17. Data Security">
        <p>Reasonable technical and administrative safeguards are used for Supabase-backed website services, including access controls and secure HTTPS delivery where configured. No system or transmission can be guaranteed completely secure. Extension storage and third-party processing must be documented with their own verified safeguards.</p>
      </PolicySection>
      <PolicySection id="rights" title="18. User Rights and Privacy Choices">
        <p>Users can manage website account details, sign out, request account deletion where available, change cookie choices in Cookie settings, and use browser controls to clear stored data. Depending on location, users may request access, correction, deletion, restriction, or information about processing. Extension permissions and feature settings should be independently configurable where Chrome permits.</p>
        <p>For a request, contact <a href="mailto:support@sushilpokharel00.com.np">support@sushilpokharel00.com.np</a>.</p>
      </PolicySection>
      <PolicySection id="children" title="19. Children’s Privacy">
        <p>PokharelSuite Pro and the associated website are not intended to knowingly collect personal information from children under 13 (or the applicable local minimum age). If a parent or guardian believes a child has provided personal information, contact the support address for review and deletion requests.</p>
      </PolicySection>
      <PolicySection id="changes" title="20. Changes to This Policy">
        <p>The effective and last-updated dates identify the current policy. Material changes should be posted on this public page and, when appropriate, communicated through the account or extension. Continuing to use a changed service will be governed by the then-current policy.</p>
      </PolicySection>
      <PolicySection id="contact" title="21. Contact Information">
        <p><strong>Developer:</strong> Sushil Pokharel<br /><strong>Website:</strong> <a href="https://sushilpokharel00.com.np">https://sushilpokharel00.com.np</a><br /><strong>Privacy support:</strong> <a href="mailto:support@sushilpokharel00.com.np">support@sushilpokharel00.com.np</a></p>
      </PolicySection>
    </InfoLayout>
  );
}

export function DisclaimerPage({ Header, Footer }) {
  return (
    <InfoLayout
      Header={Header}
      Footer={Footer}
      eyebrow="IMPORTANT INFORMATION"
      title="Disclaimer"
      description="Important information about this website, third-party advertising, and the Android app."
      updated="November 1, 2026"
      path="/disclaimer"
    >
      <PolicySection title="General information">
        <p>
          Content on this website is provided for general information about
          Sushil Pokharel, the website, its support features, and the Android
          app. It is not legal, financial, medical, or other professional
          advice. Obtain advice from a qualified professional for decisions
          that require it.
        </p>
      </PolicySection>
      <PolicySection title="Third-party advertising">
        <p>
          This site uses Google AdSense. Ads may be selected and delivered by
          Google or its partners. Their appearance does not mean I endorse or
          verify an advertiser, product, or service. Advertisers are
          responsible for their own claims, products, services, and linked
          pages. Review their terms and privacy information before interacting
          with them.
        </p>
        <p>
          Ads are separate from the site’s content. Please use the site
          normally; I do not ask visitors to click ads, and ad clicks are not a
          way to contact me or obtain support. Report advertising concerns
          through the appropriate Google controls.
        </p>
      </PolicySection>
      <PolicySection title="Third-party services and links">
        <p>
          The website may link to or rely on services operated by others,
          including Google and Supabase. Those services have their own
          availability, content, terms, and privacy practices. I do not control
          third-party services and am not responsible for changes to them.
        </p>
      </PolicySection>
      <PolicySection title="Android app">
        <p>
          The Android app packages website content for convenient access.
          Account, support, and other connected features require an internet
          connection and may depend on third-party services. The app is not
          intended for emergency or safety-critical use. Keep a copy of
          important information outside the app.
        </p>
      </PolicySection>
      <PolicySection title="Availability, accuracy, and liability">
        <p>
          I work to keep information useful and current, but do not guarantee
          that every page is complete, error-free, or available without
          interruption. To the extent allowed by applicable law, use of this
          website and app is at your discretion and risk. Nothing here limits
          rights or liability that cannot legally be excluded.
        </p>
      </PolicySection>
      <PolicySection title="Contact">
        <p>
          Questions about this disclaimer? Email{' '}
          <a href={`mailto:${contactEmail}`}>{contactEmail}</a> or use the{' '}
          <a href={sitePath('/contact')}>contact page</a>.
        </p>
      </PolicySection>
    </InfoLayout>
  );
}

export function ContactPage({ Header, Footer }) {
  const [notice, setNotice] = useState('');
  const [fallbackUrl, setFallbackUrl] = useState('');

  useEffect(() => {
    setPageMetadata(
      'Contact | Sushil Pokharel',
      'Contact Sushil Pokharel with a question about the website, privacy, or Android app.',
      '/contact',
    );
  }, []);

  function handleSubmit(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = formData.get('name').toString().trim();
    const email = formData.get('email').toString().trim();
    const subject = formData.get('subject').toString().trim();
    const message = formData.get('message').toString().trim();
    if (!name || !email || !subject || !message) {
      setNotice('Complete each field before preparing your email.');
      return;
    }

    const body = `Name: ${name}\nEmail: ${email}\n\n${message}`;
    const emailUrl = new URL(`mailto:${contactEmail}`);
    emailUrl.searchParams.set('subject', subject);
    emailUrl.searchParams.set('body', body);
    setFallbackUrl(emailUrl.toString());
    setNotice('Your email app should open with this message. Review and send it there; this form does not send or save your message.');
    void openExternalUrl(emailUrl.toString());
  }

  return (
    <>
      <Header />
      <main id="main-content" className="info-page" tabIndex="-1">
        <div className="info-shell">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <a href={sitePath('/')}>Home</a><span aria-hidden="true">/</span><span>Contact</span>
          </nav>
          <PageIntro
            eyebrow="GET IN TOUCH"
            title="Contact"
            description="For a general question, privacy request, or app feedback, send a message using the form or email directly."
          />
          <div className="contact-page-layout">
            <section className="contact-card" aria-labelledby="contact-details-title">
              <span className="contact-label">CONTACT DETAILS</span>
              <h2 id="contact-details-title">Sushil Pokharel</h2>
              <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
              <p>Lokanthali, Bhaktapur, Nepal</p>
              <p>
                For private account support, sign in and use the{' '}
                <a href={sitePath('/support')}>support inbox</a>.
              </p>
            </section>
            <form className="contact-form info-contact-form" onSubmit={handleSubmit}>
              <h2>Send a message</h2>
              <p className="form-intro">
                Submitting prepares an email in your email app. Nothing is sent
                until you review and send it.
              </p>
              <div className="form-field">
                <label htmlFor="public-contact-name">Your name</label>
                <input id="public-contact-name" name="name" autoComplete="name" maxLength={100} required />
              </div>
              <div className="form-field">
                <label htmlFor="public-contact-email">Email address</label>
                <input id="public-contact-email" name="email" type="email" autoComplete="email" maxLength={254} required />
              </div>
              <div className="form-field">
                <label htmlFor="public-contact-subject">Subject</label>
                <input id="public-contact-subject" name="subject" maxLength={120} required />
              </div>
              <div className="form-field">
                <label htmlFor="public-contact-message">Message</label>
                <textarea id="public-contact-message" name="message" rows={6} maxLength={5000} required />
              </div>
              <button className="contact-submit" type="submit">Prepare email</button>
              <p className="form-status" role="status" aria-live="polite">
                {notice}
                {fallbackUrl && <> <a href={fallbackUrl}>Open the email draft</a>.</>}
              </p>
            </form>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}

export function AndroidAppPage({ Header, Footer }) {
  useEffect(() => {
    setPageMetadata(
      'Android App | Sushil Pokharel',
      'Learn what the Sushil Pokharel Android app includes and download the latest APK.',
      '/android',
    );
  }, []);

  return (
    <InfoLayout
      Header={Header}
      Footer={Footer}
      eyebrow="ANDROID APP"
      title="The website on Android"
      description="A lightweight Android app that packages this website for convenient access on your device."
      path="/app"
    >
      <PolicySection title="What the app includes">
        <ul>
          <li>Access to the website and Terms &amp; Conditions from the installed app.</li>
          <li>Offline access to bundled website pages after installation.</li>
          <li>Online account, authentication, and support features when connected to the internet.</li>
          <li>External links and email drafts open through compatible apps on your device.</li>
        </ul>
      </PolicySection>
      <PolicySection title="Download the Android app">
        <p>
          Download the latest Android package from this website. The current
          website build workflow publishes the APK at the link below.
        </p>
        <a
          className="app-download-link android-download-button"
          href={sitePath('/downloads/Sushil-Pokharel.apk')}
          download="Sushil-Pokharel.apk"
        >
          Download APK
        </a>
        <p>
          This is an APK distributed directly from this website, not an app
          store listing. Android may ask you to allow installation from your
          browser or file manager. Only install it if you trust this source.
          Availability depends on your device and Android version.
        </p>
      </PolicySection>
      <PolicySection title="Privacy and support">
        <p>
          The app uses the same account and support services as the website.
          Review the <a href={sitePath('/privacy')}>Privacy Policy</a> before
          using connected features. For help, visit{' '}
          <a href={sitePath('/contact')}>Contact</a> or the signed-in{' '}
          <a href={sitePath('/support')}>support inbox</a>.
        </p>
      </PolicySection>
    </InfoLayout>
  );
}

export function NewsletterSignup() {
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (data.get('company')) return;
    const email = data.get('email').toString().trim();
    if (!email) {
      setNotice('Enter your email address to continue.');
      return;
    }
    if (!supabase) {
      setNotice('Newsletter subscriptions are temporarily unavailable. Please try again later.');
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const { data: result, error } = await supabase.functions.invoke('newsletter', {
        body: {
          action: 'subscribe',
          email,
          company: data.get('company')?.toString() ?? '',
          consent: true,
        },
      });
      if (error) throw error;
      if (!result?.ok) throw new Error(result?.error || 'Could not request your subscription.');
      form.reset();
      setNotice(result.message || 'Check your email for a confirmation link.');
    } catch (error) {
      setNotice(await getFunctionErrorMessage(error, 'Could not request your subscription. Please try again later.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="newsletter-card" aria-labelledby="newsletter-title">
      <div>
        <span className="eyebrow"><span /> OCCASIONAL UPDATES</span>
        <h2 id="newsletter-title">Get the launch note.</h2>
        <p>Subscribe for occasional website and platform updates. Confirm your email before the subscription becomes active.</p>
      </div>
      <form className="newsletter-form" onSubmit={handleSubmit}>
        <label htmlFor="newsletter-email">Email address</label>
        <div className="newsletter-input-row">
          <input id="newsletter-email" name="email" type="email" autoComplete="email" maxLength={254} required />
          <button className="app-download-link" type="submit" disabled={busy}>
            {busy ? 'Sending…' : 'Subscribe'}
          </button>
        </div>
        <label className="newsletter-consent">
          <input type="checkbox" required />
          <span>I agree to receive occasional email updates. I can unsubscribe at any time. See the <a href={sitePath('/privacy')}>Privacy Policy</a>.</span>
        </label>
        <div className="newsletter-honeypot" aria-hidden="true">
          <label htmlFor="newsletter-company">Leave this field empty</label>
          <input id="newsletter-company" name="company" tabIndex={-1} autoComplete="off" />
        </div>
        <p className="form-status" role="status" aria-live="polite">{notice}</p>
      </form>
    </section>
  );
}

export function NewsletterActionPage({ Header, Footer }) {
  const [state, setState] = useState('ready');
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token') ?? '';
  const action = params.get('action') === 'unsubscribe' ? 'unsubscribe' : 'confirm';

  useEffect(() => {
    setPageMetadata('Newsletter | Sushil Pokharel', 'Confirm or manage your email update subscription.', '/newsletter');
    if (!token) setState('invalid');
  }, [token]);

  async function handleAction() {
    if (!supabase || !token) {
      setState('error');
      return;
    }
    setState('working');
    try {
      const { data, error } = await supabase.functions.invoke('newsletter', {
        body: { action, token },
      });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || 'The newsletter request could not be completed.');
      setState(action === 'confirm' ? 'confirmed' : 'unsubscribed');
    } catch (error) {
      setState('error');
      setNotice(await getFunctionErrorMessage(error, 'The newsletter request could not be completed.'));
    }
  }

  const [notice, setNotice] = useState('');
  const message = {
    ready: action === 'confirm' ? 'Confirm your email subscription' : 'Unsubscribe from email updates',
    working: 'Updating your subscription…',
    confirmed: 'Your email subscription is confirmed.',
    unsubscribed: 'You have been unsubscribed.',
    invalid: 'This subscription link is missing or invalid.',
    error: notice || 'This link may have expired. Request a new subscription link or contact support.',
  }[state];

  return (
    <>
      <Header />
      <main id="main-content" className="auth-page" tabIndex="-1">
        <section className="auth-card" aria-live="polite">
          <span className="auth-eyebrow">EMAIL PREFERENCES</span>
          <h1>Newsletter</h1>
          <p className="auth-description">{message}</p>
          {['ready', 'error'].includes(state) && (
            <button className="auth-submit" type="button" onClick={handleAction}>
              {state === 'error' ? 'Try again' : action === 'confirm' ? 'Confirm subscription' : 'Unsubscribe'}
            </button>
          )}
          {state === 'working' && <p role="status">{message}</p>}
          <a className="auth-home-link" href={sitePath('/')}>Return to website</a>
        </section>
      </main>
      <Footer />
    </>
  );
}

export function PublicPostsPage({ Header, Footer }) {
  const [posts, setPosts] = useState([]);
  const [state, setState] = useState('loading');

  useEffect(() => {
    setPageMetadata(
      'Community posts | Sushil Pokharel',
      'Read posts approved for publication by the site administrator.',
      '/posts',
    );
    if (!supabase) {
      setState('unconfigured');
      return;
    }
    let active = true;
    supabase.from('user_posts')
      .select('id, title, content, category, featured, updated_at')
      .eq('status', 'approved')
      .order('featured', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setState('error');
          return;
        }
        setPosts(data);
        setState('ready');
      })
      .catch(() => {
        if (active) setState('error');
      });
    return () => { active = false; };
  }, []);

  return (
    <InfoLayout
      Header={Header}
      Footer={Footer}
      eyebrow="COMMUNITY"
      title="Published posts"
      description="Posts submitted by users and approved by the site administrator."
      path="/posts"
    >
      {state === 'loading' && null}
      {state === 'unconfigured' && <p>Published posts are temporarily unavailable.</p>}
      {state === 'error' && <p role="alert">Published posts could not be loaded. Please try again later.</p>}
      {state === 'ready' && posts.length === 0 && <p>There are no published posts yet.</p>}
      {posts.map((post) => (
        <PolicySection key={post.id} title={post.title}>
          {post.featured && <p className="post-featured-label">Featured post</p>}
          {post.category && <p className="post-category-label">{post.category}</p>}
          <p className="public-post-content">{post.content}</p>
          <p className="info-updated">Updated {new Date(post.updated_at).toLocaleDateString()}</p>
        </PolicySection>
      ))}
    </InfoLayout>
  );
}

export function HomeContent() {
  const [siteSettings, setSiteSettings] = useState({
    is_maintenance: true,
    maintenance_title: 'We’re making improvements.',
    maintenance_message: 'The website is temporarily under maintenance while I prepare updated project information, account tools, and app resources.',
    site_name: 'Sushil Pokharel',
    site_description: 'Website information, account and support tools, policies, and Android app details from Sushil Pokharel in Bhaktapur, Nepal.',
  });
  const [settingsWarning, setSettingsWarning] = useState('');

  useEffect(() => {
    setPageMetadata(
      `${siteSettings.site_name} | Home`,
      siteSettings.site_description,
      '/',
    );
  }, [siteSettings.site_description, siteSettings.site_name]);

  useEffect(() => {
    if (!supabase) return undefined;
    let active = true;
    supabase.from('site_settings')
      .select('is_maintenance, maintenance_title, maintenance_message, site_name, site_description')
      .eq('id', 1)
      .single()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setSettingsWarning('The latest website status is temporarily unavailable; the default status is shown.');
          return;
        }
        setSiteSettings(data);
      })
      .catch(() => {
        if (active) setSettingsWarning('The latest website status is temporarily unavailable; the default status is shown.');
      });
    return () => { active = false; };
  }, []);

  return (
    <main id="main-content" className="home-content" tabIndex="-1">
      <section className="home-intro" aria-labelledby="home-title">
        <div className="home-intro-inner">
          <span className="eyebrow"><span /> {siteSettings.is_maintenance ? 'WEBSITE STATUS' : 'NOW OPEN'} · BHAKTAPUR, NEPAL</span>
          <span className="home-status-pill">{siteSettings.is_maintenance ? 'Website refresh in progress' : 'Website is open'}</span>
          <h1 id="home-title">{siteSettings.maintenance_title}</h1>
          <p>
            {siteSettings.maintenance_message} Essential information, account
            tools, and support remain available here.
          </p>
          {settingsWarning && <p className="maintenance-settings-warning" role="status">{settingsWarning}</p>}
          <div className="home-quick-links">
            <a className="app-download-link" href={sitePath('/app')}>Explore the Android app</a>
            <a className="home-secondary-link" href={sitePath('/status')}>View live status</a>
          </div>
        </div>
      </section>
    </main>
  );
}
