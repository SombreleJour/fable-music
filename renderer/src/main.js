import { mount } from 'svelte';
import App from './App.svelte';
import '../theme/default.css';

mount(App, { target: document.getElementById('app') });
