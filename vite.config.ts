import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function scanGlbModels(modelsDir: string): string[] {
  if (!fs.existsSync(modelsDir)) return [];
  return fs
    .readdirSync(modelsDir)
    .filter((file) => file.toLowerCase().endsWith('.glb'))
    .sort((a, b) => a.localeCompare(b));
}

/**
 * Quét tự động thư mục public/models/*.glb và phục vụ /models/manifest.json
 * để GLBModelCache biết chính xác loài nào đã có file .glb mà không gây 404 console.
 */
function arkModelsManifestPlugin(): Plugin {
  const modelsDir = path.resolve(__dirname, 'public/models');
  let outDir = 'dist';

  return {
    name: 'ark-models-manifest',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const cleanUrl = (req.url ?? '').split('?')[0];
        if (cleanUrl === '/models/manifest.json' || cleanUrl.endsWith('/models/manifest.json')) {
          const payload = JSON.stringify({ models: scanGlbModels(modelsDir) });
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(payload);
          return;
        }
        next();
      });
    },
    closeBundle() {
      const distModelsDir = path.resolve(__dirname, outDir, 'models');
      fs.mkdirSync(distModelsDir, { recursive: true });
      const manifestPath = path.join(distModelsDir, 'manifest.json');
      fs.writeFileSync(
        manifestPath,
        JSON.stringify({ models: scanGlbModels(modelsDir) }, null, 2),
        'utf-8'
      );
    },
  };
}

export default defineConfig({
  base: '/ark/',
  plugins: [react(), arkModelsManifestPlugin()],
  server: {
    host: true,
    port: 5173,
  },
});
