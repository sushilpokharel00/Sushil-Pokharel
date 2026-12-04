# Sushil Pokharel — Personal Website

A static, responsive portfolio for Sushil Pokharel, based in Bhaktapur, Nepal.
It includes project information, contact details, privacy and terms pages, and
an optional Android companion app. The website has no account, sign-in,
administrator, or database-backed features.

## Technology

- React 18 and Vite 6
- GitHub Pages for static hosting
- Capacitor 8 for the Android companion app

## Local development

Install dependencies and start the development server:

```powershell
npm ci
npm run dev
```

Create a production build with:

```powershell
npm run build
```

Run the project tests with:

```powershell
npm test
```

## Deployment

The GitHub Pages workflow builds the website when changes are pushed to `main`.
It also builds and publishes the Android APK when the Android toolchain is
available. GitHub Pages serves the static site; no API server or database is
required.
