import { sentryVitePlugin } from '@sentry/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { pwaHtmlHeadTags, pwaHtmlTitle, pwaPluginOptions } from './src/pwa/pwaConfig';
import { catalogPreviewPlugin } from './tools/avatar/catalogPreviewServer';
import { localCompanionPlugin } from './tools/avatar/localCompanionServer';
import { buildIdentity } from './tools/verification/identity.mjs';

function identityPlugin(mode: string): Plugin {
  return {
    name: 'teo-build-identity',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'build-identity.json', source: JSON.stringify(buildIdentity(mode)) });
    },
  };
}

function scanLocaleAudioManifest(audioRoot: string): Record<string, Array<{ url: string; revision: string }>> {
  const manifest: Record<string, Array<{ url: string; revision: string }>> = {};
  if (!existsSync(audioRoot)) return manifest;

  const walk = (dir: string, out: string[]) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(fullPath, out);
      else if (/\.(mp3|ogg|wav)$/i.test(entry.name)) out.push(fullPath);
    }
  };

  for (const localeEntry of readdirSync(audioRoot, { withFileTypes: true })) {
    if (!localeEntry.isDirectory()) continue;
    const locale = localeEntry.name;
    const files: string[] = [];
    walk(path.join(audioRoot, locale), files);
    files.sort();
    manifest[locale] = files.map((filePath) => {
      const rel = path.relative(path.join(audioRoot, '..'), filePath).split(path.sep).join('/');
      const revision = createHash('sha256').update(readFileSync(filePath)).digest('hex').slice(0, 8);
      return { url: `/${rel}`, revision };
    });
  }
  return manifest;
}

function localeAudioManifestPlugin(): Plugin {
  const virtualId = 'virtual:locale-audio-manifest';
  const resolvedId = `\0${virtualId}`;
  return {
    name: 'teo-locale-audio-manifest',
    resolveId(id) {
      if (id === virtualId) return resolvedId;
      return undefined;
    },
    load(id) {
      if (id !== resolvedId) return undefined;
      const audioRoot = path.resolve(__dirname, 'public', 'audio');
      const manifest = scanLocaleAudioManifest(audioRoot);
      return `export const LOCALE_AUDIO_MANIFEST = ${JSON.stringify(manifest)};`;
    },
  };
}

function pwaHtmlMetadataPlugin(): Plugin {
  return {
    name: 'teo-pwa-html-metadata',
    transformIndexHtml(html) {
      return {
        html: html.replace(/<title>.*<\/title>/, `<title>${pwaHtmlTitle}</title>`),
        tags: pwaHtmlHeadTags,
      };
    },
  };
}

// Short commit shown to parents and attached to feedback and error reports.
// Vercel provides the commit; local builds read it from git.
function appVersion(env: Record<string, string>): string {
  let commit = env.VERCEL_GIT_COMMIT_SHA ?? '';
  if (!commit) {
    try {
      commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    } catch {
      commit = '';
    }
  }
  return commit ? commit.slice(0, 7) : 'dev';
}

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  const version = appVersion(env);
  // Source maps are built and uploaded only when a Sentry token is configured
  // (the Vercel production build), then deleted so they are never served.
  const uploadSourceMaps = mode === 'production' && Boolean(env.SENTRY_AUTH_TOKEN);
  return {
    plugins: [
      catalogPreviewPlugin(),
      localCompanionPlugin(),
      react(),
      tailwindcss(),
      pwaHtmlMetadataPlugin(),
      localeAudioManifestPlugin(),
      VitePWA(pwaPluginOptions),
      identityPlugin(mode),
      ...(uploadSourceMaps
        ? [sentryVitePlugin({
          org: env.SENTRY_ORG,
          project: env.SENTRY_PROJECT,
          authToken: env.SENTRY_AUTH_TOKEN,
          // EU organizations upload to https://de.sentry.io/; unset means the US server.
          url: env.SENTRY_URL || undefined,
          release: { name: version },
          sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
          telemetry: false,
          // A failed upload (say, a mistyped token) must not block a deploy; errors still
          // reach Sentry, only without readable stack traces.
          errorHandler: error => console.warn(`[sentry] Source map upload failed: ${error.message}`),
        })]
        : []),
    ],
    build: { outDir: mode === 'test' ? 'dist-e2e' : 'dist', sourcemap: uploadSourceMaps ? 'hidden' : false },
    define: {
      __APP_VERSION__: JSON.stringify(version),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // Controlled avatar captures disable HMR so edits cannot cancel source/model requests.
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: {
        // Ignore build/test outputs and linked avatar authoring archives, which contain
        // relative staged-catalog symlinks (e.g. B04 -> ..) that otherwise loop Chokidar.
        ignored: [
          '**/dist/**',
          '**/dist-e2e/**',
          '**/artifacts/**',
          '**/test-results/**',
          '**/assets/avatar/**',
        ],
      },
    },
  };
});
