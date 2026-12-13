import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import './pages/landing.css';
import { LanguageProvider } from './context/LanguageContext';

const markAppReady = () => {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.documentElement.classList.add('app-ready');
    });
  });
};

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <LanguageProvider>
      <App />
    </LanguageProvider>
  </React.StrictMode>
);

markAppReady();
