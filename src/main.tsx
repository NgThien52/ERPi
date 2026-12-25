import React from 'react';
import ReactDOM from 'react-dom/client';
import { ErpiProvider } from './context/ErpiContext';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErpiProvider>
      <App />
    </ErpiProvider>
  </React.StrictMode>
);
