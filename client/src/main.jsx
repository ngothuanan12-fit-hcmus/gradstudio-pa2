import './nonexistent-probe-module.js';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App.jsx';
import { AuthProvider } from './auth/AuthContext.jsx';
import { ClockProvider } from './clock/ClockContext.jsx';
import './styles/tokens.css';
import './styles/base.css';
import './styles/ui.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ClockProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ClockProvider>
    </BrowserRouter>
  </StrictMode>,
);
