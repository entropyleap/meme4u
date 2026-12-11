import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { loadFontFaceCss } from './lib/fonts';

// Load only the lightweight Latin display face at startup (~0.5KB CSS); CJK faces load on demand.
void loadFontFaceCss('anton');

const target = document.getElementById('app');
if (!target) throw new Error('Missing #app root');

export default mount(App, { target });
