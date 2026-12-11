import './app.css';
import '@fontsource/anton/400.css';
import { mount } from 'svelte';
import App from './App.svelte';

const target = document.getElementById('app');
if (!target) throw new Error('Missing #app root');

export default mount(App, { target });
