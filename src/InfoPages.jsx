import React, { useEffect, useState } from 'react';
import { openExternalUrl } from './native-app.js';
import { sitePath } from './site-path.js';

const contactEmail = 'pokharelsushil242@googlemail.com';
const siteOrigin = 'https://sushilpokharel00.com.np';

function setPageMetadata(title, description, path) {
  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', `${siteOrigin}${path}`);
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
            <a href={sitePath('/')}>Home</a><span aria-hidden="true">/</span><span>{title}</span>
          </nav>
          <PageIntro eyebrow={eyebrow} title={title} description={description} updated={updated} />
          <article className="info-content">{children}</article>
        </div>
      </main>
      <Footer />
    </>
  );
}

export function HomeContent() {
  useEffect(() => {
    setPageMetadata(
      'Sushil Pokharel | Personal website',
      'The personal website of Sushil Pokharel, based in Bhaktapur, Nepal.',
      '/',
    );
  }, []);

  return (
    <main id="main-content" className="portfolio-main" tabIndex="-1">
      <section className="portfolio-hero" aria-labelledby="portfolio-title">
        <div className="portfolio-hero-copy">
          <span className="eyebrow"><span /> PERSONAL WEBSITE · BHAKTAPUR, NEPAL</span>
          <h1 id="portfolio-title">Hello, I’m <span>Sushil Pokharel.</span></h1>
          <p>
            This is my corner of the web: a place to share the projects I’m
            building and make it easy to get in touch.
          </p>
          <div className="portfolio-actions">
            <a className="portfolio-primary-link" href={sitePath('/#projects')}>Explore my projects <span aria-hidden="true">↘</span></a>
            <a className="portfolio-text-link" href={sitePath('/contact')}>Say hello</a>
          </div>
        </div>
        <div className="portfolio-orbit" aria-hidden="true">
          <div className="portfolio-orbit-ring" />
          <div className="portfolio-orbit-core">SP</div>
          <span className="portfolio-orbit-dot" />
        </div>
      </section>

      <section className="portfolio-about" id="about" aria-labelledby="about-title">
        <div>
          <span className="eyebrow"><span /> A LITTLE ABOUT ME</span>
          <h2 id="about-title">Curious by nature.<br />Building one idea at a time.</h2>
        </div>
        <p>
          I’m based in Bhaktapur, Nepal. I enjoy turning ideas into practical
          digital projects, learning as I go, and sharing the results here.
        </p>
      </section>

      <section className="portfolio-projects" id="projects" aria-labelledby="projects-title">
        <div className="portfolio-section-heading">
          <div>
            <span className="eyebrow"><span /> SELECTED WORK</span>
            <h2 id="projects-title">Things I’ve made</h2>
          </div>
          <span className="portfolio-project-count">01 — 03</span>
        </div>
        <div className="portfolio-project-grid">
          <a className="portfolio-project-card" href={sitePath('/contact')}>
            <span className="portfolio-project-number">01</span>
            <span className="portfolio-project-type">WEB · PERSONAL</span>
            <h3>This website</h3>
            <p>A simple home for my work, useful links, and ways to get in touch.</p>
            <span className="portfolio-project-action">Get in touch <span aria-hidden="true">↗</span></span>
          </a>
          <a className="portfolio-project-card" href={sitePath('/app')}>
            <span className="portfolio-project-number">02</span>
            <span className="portfolio-project-type">ANDROID · APP</span>
            <h3>Website companion</h3>
            <p>A lightweight Android app for opening this website on the go.</p>
            <span className="portfolio-project-action">About the app <span aria-hidden="true">↗</span></span>
          </a>
          <a className="portfolio-project-card" href={sitePath('/extension-privacy-policy')}>
            <span className="portfolio-project-number">03</span>
            <span className="portfolio-project-type">BROWSER · PROJECT</span>
            <h3>PokharelSuite Pro</h3>
            <p>A browser-extension project with its own published privacy information.</p>
            <span className="portfolio-project-action">Project information <span aria-hidden="true">↗</span></span>
          </a>
        </div>
      </section>

      <section className="portfolio-contact" aria-labelledby="portfolio-contact-title">
        <span className="eyebrow"><span /> HAVE A QUESTION OR IDEA?</span>
        <h2 id="portfolio-contact-title">Let’s make a connection.</h2>
        <a className="portfolio-primary-link" href={sitePath('/contact')}>Contact me <span aria-hidden="true">↗</span></a>
      </section>
    </main>
  );
}

export function PrivacyPage({ Header, Footer }) {
  return (
    <InfoLayout
      Header={Header}
      Footer={Footer}
      eyebrow="YOUR PRIVACY"
      title="Privacy Policy"
      description="What information this personal website handles and the choices available to you."
      updated="December 4, 2026"
      path="/privacy"
    >
      <p>
        This website is a public portfolio. It does not provide user accounts,
        sign-in, private messaging, or an account dashboard.
      </p>
      <PolicySection title="Information you choose to share">
        <p>
          The contact form prepares a message in your email app. This website
          does not submit or store that draft; your email provider receives it
          only if you choose to send it.
        </p>
      </PolicySection>
      <PolicySection title="Browser storage">
        <p>
          The site stores your display-theme and cookie choices in your
          browser’s local storage. Essential storage is used only to remember
          those choices.
        </p>
      </PolicySection>
      <PolicySection title="Advertising and hosting">
        <p>
          Google AdSense is loaded only if you allow advertising technologies
          in Cookie settings. If enabled, Google and its partners may use
          cookies or similar technologies under their own privacy practices.
          The website host may process technical request information to
          deliver and secure the site.
        </p>
      </PolicySection>
      <PolicySection title="Your choices and contact">
        <p>
          You can change advertising consent in Cookie settings or clear local
          storage through your browser. For privacy questions, email{' '}
          <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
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
      description="Privacy information for the PokharelSuite Pro browser extension and its related website."
      updated="December 4, 2026"
      path="/extension-privacy-policy"
    >
      <p>
        This policy is for PokharelSuite Pro, a browser-extension project by
        Sushil Pokharel. The extension package, source code, and manifest are
        not included in this repository. As a result, its actual features,
        requested permissions, data collection, storage, and network
        connections cannot be verified here. This policy distinguishes
        verified behavior of this website from extension behavior that still
        requires confirmation; it does not claim that unverified extension
        features are private or operate locally.
      </p>
      <nav className="policy-toc" aria-label="Privacy policy sections">
        <h2>On this page</h2>
        <ol>
          {[
            ['scope', 'Scope'],
            ['extension-data', 'Extension data and features'],
            ['permissions', 'Permissions and browsing data'],
            ['website-data', 'Related website'],
            ['providers', 'Third-party services'],
            ['storage', 'Storage and retention'],
            ['choices', 'Your choices and rights'],
            ['children', 'Children’s privacy'],
            ['changes', 'Policy changes'],
            ['contact', 'Contact'],
          ].map(([id, title]) => <li key={id}><a href={`#${id}`}>{title}</a></li>)}
        </ol>
      </nav>
      <PolicySection id="scope" title="1. Scope">
        <p>
          This policy explains what can currently be confirmed about this
          website and what remains to be verified for the extension. It does
          not cover independent websites opened in your browser or third-party
          products, which have their own privacy policies. The policy URL is{' '}
          <a href={`${siteOrigin}/extension-privacy-policy`}>
            {siteOrigin}/extension-privacy-policy
          </a>.
        </p>
      </PolicySection>
      <PolicySection id="extension-data" title="2. Extension data and features">
        <p>
          The extension implementation is not available for inspection in this
          repository. I therefore cannot accurately identify which information
          its features read, create, transmit, or store, or whether any
          processing is performed by the browser, a server, or another
          provider. No specific claim is made here about media downloads, file
          conversion, ad filtering, QR-code generation, or other possible
          utilities until the extension package has been reviewed.
        </p>
        <p>
          Before using or publishing the extension, review its current store
          listing and permission prompts. If a feature asks you to provide
          text, a URL, a file, or other information, consider that information
          potentially accessible to the extension and the service providers it
          contacts until its implementation and disclosures confirm otherwise.
        </p>
      </PolicySection>
      <PolicySection id="permissions" title="3. Permissions and browsing data">
        <p>
          The extension manifest is not included here, so its permissions and
          host access cannot be listed or explained reliably. The final
          extension disclosure should name each permission, explain the
          feature that needs it, and identify any browsing or page data the
          extension reads or sends. Do not infer that the extension monitors,
          blocks, or records browsing activity from its name alone.
        </p>
      </PolicySection>
      <PolicySection id="website-data" title="4. Related website">
        <p>
          This website is a public portfolio and does not provide website
          registration, sign-in, user profiles, or account-linked support.
          Its contact form prepares a message in your email application; the
          website does not send or store that draft.
        </p>
        <p>
          The website stores your selected theme and cookie choices in your
          browser’s local storage. Google AdSense is loaded only when you
          allow advertising in Cookie settings. The website host and enabled
          third-party services may process technical request information
          needed to deliver their services.
        </p>
      </PolicySection>
      <PolicySection id="providers" title="5. Third-party services">
        <p>
          The website is hosted through GitHub Pages and may load Google
          AdSense if you opt in to advertising. These providers have their own
          privacy policies. Extension-specific APIs, analytics, crash
          reporting, update services, and other providers have not been
          verified because the extension package is unavailable in this
          repository.
        </p>
      </PolicySection>
      <PolicySection id="storage" title="6. Storage and retention">
        <p>
          Website theme and advertising choices remain in your browser until
          you change or clear them. The extension’s storage locations,
          retention periods, synchronization, backups, and deletion behavior
          cannot be confirmed without inspecting its implementation and the
          services it uses.
        </p>
      </PolicySection>
      <PolicySection id="choices" title="7. Your choices and rights">
        <p>
          You can change advertising consent in Cookie settings, clear website
          local storage through your browser, and choose whether to use or
          uninstall the extension. Depending on where you live, you may have
          rights to request access to, correction of, or deletion of personal
          information. Send privacy requests to{' '}
          <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
        </p>
      </PolicySection>
      <PolicySection id="children" title="8. Children’s privacy">
        <p>
          The extension and website are not intended to knowingly collect
          personal information from children under 13, or the applicable
          minimum age where they live. A parent or guardian who has a privacy
          concern may contact me using the details below.
        </p>
      </PolicySection>
      <PolicySection id="changes" title="9. Policy changes">
        <p>
          This policy may be updated when the website or extension changes.
          The updated date at the top identifies the latest revision. Review
          the policy and the extension’s current store disclosures for
          material changes.
        </p>
      </PolicySection>
      <PolicySection id="contact" title="10. Contact">
        <p>
          <strong>Developer:</strong> Sushil Pokharel<br />
          <strong>Website:</strong>{' '}
          <a href={siteOrigin}>{siteOrigin}</a><br />
          <strong>Privacy questions:</strong>{' '}
          <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
        </p>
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
      description="Important information about this personal website and its projects."
      updated="December 4, 2026"
      path="/disclaimer"
    >
      <PolicySection title="General information">
        <p>
          Content is provided for general information about Sushil Pokharel
          and personal projects. It is not professional advice. Verify
          information independently before relying on it.
        </p>
      </PolicySection>
      <PolicySection title="Third-party services and links">
        <p>
          External websites and services are operated by others and have their
          own content, terms, privacy practices, and availability. A link does
          not imply endorsement.
        </p>
      </PolicySection>
      <PolicySection title="Availability">
        <p>
          I work to keep this website useful and current, but do not guarantee
          uninterrupted access or that every page is error-free. Contact me
          through the <a href={sitePath('/contact')}>contact page</a> with
          questions.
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
      'Contact Sushil Pokharel in Bhaktapur, Nepal.',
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

    const emailUrl = new URL(`mailto:${contactEmail}`);
    emailUrl.searchParams.set('subject', subject);
    emailUrl.searchParams.set('body', `Name: ${name}\nEmail: ${email}\n\n${message}`);
    setFallbackUrl(emailUrl.toString());
    setNotice('Your email app should open with this draft. Review and send it there; the website does not send or save it.');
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
            description="Have a question or want to talk about a project? Send me a message."
          />
          <div className="contact-page-layout">
            <section className="contact-card" aria-labelledby="contact-details-title">
              <span className="contact-label">CONTACT DETAILS</span>
              <h2 id="contact-details-title">Sushil Pokharel</h2>
              <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
              <p>Bhaktapur, Nepal</p>
            </section>
            <form className="contact-form info-contact-form" onSubmit={handleSubmit}>
              <h2>Send a message</h2>
              <p className="form-intro">Submitting prepares a draft in your email app; nothing is sent until you review and send it.</p>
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
                {notice}{fallbackUrl && <> <a href={fallbackUrl}>Open the email draft</a>.</>}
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
      'Information about the Sushil Pokharel Android website companion.',
      '/app',
    );
  }, []);

  return (
    <InfoLayout
      Header={Header}
      Footer={Footer}
      eyebrow="ANDROID APP"
      title="Website companion"
      description="A lightweight Android app for accessing this personal website."
      path="/app"
    >
      <PolicySection title="What the app includes">
        <ul>
          <li>Access to the public website and its information pages.</li>
          <li>Offline access to bundled website pages after installation.</li>
          <li>External links and email drafts open through compatible apps.</li>
        </ul>
      </PolicySection>
      <PolicySection title="Download">
        <p>The latest APK is published with the website release when available.</p>
        <a
          className="app-download-link android-download-button"
          href={sitePath('/downloads/Sushil-Pokharel.apk')}
          download="Sushil-Pokharel.apk"
        >
          Download APK
        </a>
        <p>This APK is distributed directly from this website, not an app store.</p>
      </PolicySection>
    </InfoLayout>
  );
}
