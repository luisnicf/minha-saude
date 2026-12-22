import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/alata/400.css';
import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/instrument-sans/600.css';
import '@fontsource/instrument-sans/700.css';
import '@fontsource/red-hat-mono/400.css';
import '@fontsource/red-hat-mono/500.css';
import '@fontsource/red-hat-mono/600.css';
import App from './App';
import { registerOfflineServiceWorker } from './core/pwa/registerServiceWorker';
import { ErrorBoundary } from './shared/components/ErrorBoundary';
import './index.css';

registerOfflineServiceWorker();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary
      title="Não foi possível iniciar o aplicativo."
      message="Seus dados permanecem protegidos. Tente novamente ou recarregue o aplicativo."
    >
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
