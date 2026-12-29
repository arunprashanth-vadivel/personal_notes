import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

// `npm run dev`      → http://localhost:5173 (laptop browser)
// `npm run dev:lan`  → https://<laptop-ip>:5173 with a self-signed certificate, so the
//                      phone's browser can open it (WebCrypto needs HTTPS off localhost).
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === 'lan' ? [basicSsl()] : [])],
  server: { port: 5173, strictPort: true },
  clearScreen: false,
  // Tauri expects a fixed port and reads env vars prefixed with TAURI_ too.
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: { target: 'es2022', sourcemap: true },
}));
