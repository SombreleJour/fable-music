import { mount } from 'svelte';
import App from './App.svelte';
import '../theme/default.css';

mount(App, { target: document.getElementById('app') });

// Diagnostics: an interface freeze over 200 ms can starve the audio buffer; each one goes to the log.
new PerformanceObserver((list) => {
  for (const e of list.getEntries()) {
    if (e.duration > 200) console.warn(`[lent] interface bloquée ${Math.round(e.duration)} ms`);
  }
}).observe({ type: 'longtask' });
