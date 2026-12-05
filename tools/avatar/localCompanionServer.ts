import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import type { Plugin } from 'vite';
import { COMPANION_ANIMATION_PACK_IDS } from '../../src/avatar/companionAnimationPacks';
import { LOCAL_COMPANION_MODEL_URL, localCompanionAnimationPackUrl } from '../../src/avatar/companionConfig';
import { resolveAuthoringRoot } from './localArchive.mjs';

const revisionDir = 'assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/web-v1';

const fixtureAssets = new Map<string, string>([
  [LOCAL_COMPANION_MODEL_URL, `${revisionDir}/model.glb`],
  ...COMPANION_ANIMATION_PACK_IDS.map((packId): [string, string] => [
    localCompanionAnimationPackUrl(packId),
    `${revisionDir}/anim-${packId}.glb`,
  ]),
]);

/**
 * Development only: serves the approved bear and lazy animation packs from this checkout, so
 * VITE_AVATAR_LOCAL_COMPANION can show the companion before it is published. Only revisions
 * recorded in the asset manifest are served; stale or half-restored assets are refused.
 */
export function localCompanionPlugin(): Plugin {
  return {
    name: 'avatar-local-companion',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
        const assetRelativePath = fixtureAssets.get(pathname);
        if (!assetRelativePath) return next();
        if (!['GET', 'HEAD'].includes(req.method ?? '')) {
          res.statusCode = 405;
          res.setHeader('Allow', 'GET, HEAD');
          res.end();
          return;
        }
        res.setHeader('Cache-Control', 'no-store');
        void (async () => {
          const root = server.config.root;
          let approved: string;
          try {
            approved = resolveAuthoringRoot(root, 'assets/avatar/catalog-a', { required: true })!;
          } catch (error) {
            res.statusCode = 503;
            res.end(error instanceof Error ? error.message : 'Local avatar archive unavailable');
            return;
          }
          const manifest = JSON.parse(
            await readFile(path.join(root, 'assets/avatar/asset-manifest.json'), 'utf8'),
          ) as { files?: Record<string, { sha256?: string }> };
          const assetFile = await realpath(path.join(root, assetRelativePath));
          if (!assetFile.startsWith(approved + path.sep)) {
            res.statusCode = 404;
            res.end('Local bear asset is outside the approved avatar root');
            return;
          }
          const expectedSha256 = manifest.files?.[assetRelativePath]?.sha256;
          if (!expectedSha256) {
            res.statusCode = 404;
            res.end(`Local bear asset unavailable in asset-manifest.json: ${assetRelativePath}`);
            return;
          }
          const bytes = await readFile(assetFile);
          if (createHash('sha256').update(bytes).digest('hex') !== expectedSha256) {
            res.statusCode = 409;
            res.end(`Local bear asset differs from the revision in asset-manifest.json: ${assetRelativePath}`);
            return;
          }
          res.setHeader('Content-Type', 'model/gltf-binary');
          res.setHeader('Content-Length', bytes.length);
          res.end(req.method === 'HEAD' ? undefined : bytes);
        })().catch(() => {
          if (res.headersSent) {
            res.destroy();
            return;
          }
          res.statusCode = 404;
          res.end(`Local bear asset unavailable: ${assetRelativePath}`);
        });
      });
    },
  };
}
