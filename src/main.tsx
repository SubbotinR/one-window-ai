import { createRoot } from 'react-dom/client';
import { AiConnect } from '@tensorpass/aiconnect';
import { finishSignIn } from '@tensorpass/aiconnect/callback';
import { AiConnectProvider } from '@tensorpass/aiconnect-react';
import '@tensorpass/aiconnect-react/styles.css';
import './styles.css';
import { App } from './App.tsx';

// The sign-in popup (OpenRouter / TensorPass plan) returns to /callback; that route only finishes the sign-in.
if (location.pathname === '/callback') {
  void finishSignIn();
} else {
  // Created once, at module level, so the provider always receives a real client.
  const client = new AiConnect({
    siteKey: import.meta.env.VITE_TENSORPASS_SITE_KEY || undefined,
    signInCallback: '/callback',
  });
  createRoot(document.getElementById('root')!).render(
    <AiConnectProvider client={client} locale="en">
      <App />
    </AiConnectProvider>,
  );
}
