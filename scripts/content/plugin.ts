// Turns content/ into hashed /content/*.json files and `virtual:content` (their URLs).
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { packKey, type Manifest } from '../../src/content/types.ts';
import { checkContent, publicPacks } from './check.ts';

const ID = 'virtual:content';
const RESOLVED = `\0${ID}`;

export function contentPlugin(root = 'content'): Plugin {
  const dir = resolve(root);
  let includeUnreviewed = false;

  const prepare = () => {
    const { problems, packs } = checkContent(dir);
    if (problems.length) throw new Error(`Content problems:\n${problems.join('\n')}`);
    const manifest: Manifest = {};
    const files = new Map<string, string>();
    for (const pack of includeUnreviewed ? packs : publicPacks(packs)) {
      const body = JSON.stringify(pack);
      const hash = createHash('sha256').update(body).digest('hex').slice(0, 12);
      const name = `content/${pack.locale}-${pack.band}-${pack.island}-${hash}.json`;
      files.set(name, body);
      manifest[packKey(pack.locale, pack.band, pack.island)] = `/${name}`;
    }
    return { manifest, files };
  };

  return {
    name: 'content',
    configResolved(config) {
      // Public is the default build. Unreviewed content needs `--mode trial`, or the dev server.
      includeUnreviewed = config.command === 'serve' || config.mode === 'trial';
    },
    buildStart() {
      for (const file of prepare().files.keys()) this.info(file);
    },
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load: (id) => (id === RESOLVED ? `export default ${JSON.stringify(prepare().manifest)}` : undefined),
    generateBundle() {
      for (const [fileName, source] of prepare().files) this.emitFile({ type: 'asset', fileName, source });
    },
    configureServer(server) {
      server.watcher.on('all', (_event, file) => {
        if (!resolve(file).startsWith(join(dir, '/'))) return;
        server.moduleGraph.invalidateAll();
        server.ws.send({ type: 'full-reload' });
      });
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0]!.slice(1);
        if (!path.startsWith('content/') || !/-[0-9a-f]{12}\.json$/.test(path)) return next();
        const body = prepare().files.get(path);
        res.statusCode = body === undefined ? 404 : 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(body);
      });
    },
  };
}
