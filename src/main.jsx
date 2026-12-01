import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { configureNativeApp } from './native-app.js';
import { applyTheme, getInitialTheme } from './lib/theme.js';
import './styles.css';
import './dashboard.css';

configureNativeApp();

applyTheme(getInitialTheme({
  storage: window.localStorage,
  mediaQuery: window.matchMedia('(prefers-color-scheme: dark)'),
}));

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
