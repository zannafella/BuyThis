import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

export default defineConfig({ base: './', plugins: [preact()], build: { target: 'es2020' }, server: { port: 5178, strictPort: true } });
