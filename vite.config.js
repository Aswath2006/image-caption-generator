import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      react(),
      {
        name: 'api-server-middleware',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (req.url === '/api/generate' && req.method === 'POST') {
              let body = '';
              req.on('data', chunk => { body += chunk; });
              req.on('end', async () => {
                try {
                  req.body = body ? JSON.parse(body) : {};
                  if (env.GEMINI_API_KEY) {
                    process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
                  }
                  const mod = await server.ssrLoadModule('/api/generate.js');
                  const handler = mod.default;
                  res.status = function(code) {
                    this.statusCode = code;
                    return this;
                  };
                  res.json = function(data) {
                    this.setHeader('Content-Type', 'application/json');
                    this.end(JSON.stringify(data));
                    return this;
                  };
                  await handler(req, res);
                } catch (err) {
                  res.statusCode = 500;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: { message: err.message || 'Server error' } }));
                }
              });
            } else {
              next();
            }
          });
        }
      }
    ],
  }
})
