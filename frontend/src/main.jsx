/**
 * main.jsx — React Application Entry Point
 * Mounts the App component to the DOM root and imports global styles.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './App.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
