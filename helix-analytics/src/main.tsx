import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { installHelixMocks, seedDemoSession } from './mocks';

// Helix demo mode: intercept all API calls with the in-memory mock store and
// open the app already signed in. No backend required.
installHelixMocks();
seedDemoSession();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
