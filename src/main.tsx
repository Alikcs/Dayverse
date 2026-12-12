import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { bootstrapTheme } from './app/theme';
import './shared/styles/global.css';
import './shared/styles/day-context.css';
import './shared/styles/calendar-habits.css';
import './shared/styles/daily.css';
import './shared/styles/news.css';

bootstrapTheme();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
