import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';

// Font faces load as a separate stylesheet so ~100 unicode-range rules don't block first paint.
void import('./lib/font-faces');

const target = document.getElementById('app');
if (!target) throw new Error('Missing #app root');

export default mount(App, { target });
