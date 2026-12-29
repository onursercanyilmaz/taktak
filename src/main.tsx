import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { SparksOverlay } from './components/SparksOverlay';

const params = new URLSearchParams(window.location.search);
const isSparksOverlay = params.get('mode') === 'sparks';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isSparksOverlay ? <SparksOverlay /> : <App />}
  </StrictMode>
);
