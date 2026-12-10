import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';


export default defineConfig({
    plugins: [react()],   // jsx support + fast refresh (page updates on save without losing state)
    server: {
        port: 5173,   // same port as CLIENT_URL in backend .env, otherwise CORS blocks the calls
        strictPort: true,   // fail instead of silently moving to 5174 when 5173 is busy
    },
});