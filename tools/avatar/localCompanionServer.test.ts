import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http';
import type { MinimalPluginContextWithoutEnvironment, ViteDevServer } from 'vite';
import { localCompanionPlugin } from './localCompanionServer';

const directories: string[] = [];
afterEach(() => { vi.unstubAllEnvs(); for (const dir of directories.splice(0)) rmSync(dir, {recursive:true,force:true}); });
const folder = () => { const dir=mkdtempSync(path.join(tmpdir(),'local-bear-')); directories.push(dir); return dir; };
function request(root:string) {
  let handler: RequestListener | undefined;
  const plugin=localCompanionPlugin();
  if(typeof plugin.configureServer!=='function') throw new Error('Missing middleware');
  plugin.configureServer.call({} as MinimalPluginContextWithoutEnvironment,{config:{root},middlewares:{use:(value:RequestListener)=>{handler=value;}}} as unknown as ViteDevServer);
  return new Promise<{status:number;body:string}>((resolve)=>{
    const response={statusCode:200,headersSent:false,setHeader(){},end(body?:Buffer|string){resolve({status:this.statusCode,body:body?.toString()??''});}};
    handler!({url:'/__avatar_fixture/bear-v1.glb',method:'GET'} as IncomingMessage,response as unknown as ServerResponse);
  });
}
it('reports a missing required local archive instead of a generic missing model',async()=>{
  const repo=folder(); mkdirSync(path.join(repo,'assets/avatar'),{recursive:true});
  writeFileSync(path.join(repo,'assets/avatar/local-archive.json'),JSON.stringify({schemaVersion:1,archiveId:'fixture',sourceCommit:'a'.repeat(40),roots:['assets/avatar/catalog-a']}));
  vi.stubEnv('MUDROLINO_ARCHIVE_ROOT',path.join(repo,'missing-archive'));
  const result=await request(repo);
  expect(result.status).toBe(503); expect(result.body).toMatch(/archive/i);
});
it('serves the approved linked model and rejects a hash mismatch',async()=>{
  const repo=folder(); const archive=folder(); const relative='assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/web-v1/model.glb'; const bytes=Buffer.from('bear');
  mkdirSync(path.dirname(path.join(archive,'working',relative)),{recursive:true});writeFileSync(path.join(archive,'working',relative),bytes);
  mkdirSync(path.join(repo,'assets/avatar'),{recursive:true});symlinkSync(path.join(archive,'working/assets/avatar/catalog-a'),path.join(repo,'assets/avatar/catalog-a'));
  writeFileSync(path.join(repo,'assets/avatar/local-archive.json'),JSON.stringify({schemaVersion:1,archiveId:'fixture',sourceCommit:'a'.repeat(40),roots:['assets/avatar/catalog-a']}));
  writeFileSync(path.join(archive,'archive-manifest.json'),JSON.stringify({schemaVersion:1,archiveId:'fixture',sourceCommit:'a'.repeat(40),verified:true}));vi.stubEnv('MUDROLINO_ARCHIVE_ROOT',archive);
  writeFileSync(path.join(repo,'assets/avatar/asset-manifest.json'),JSON.stringify({files:{[relative]:{sha256:createHash('sha256').update(bytes).digest('hex')}}}));
  expect(await request(repo)).toEqual({status:200,body:'bear'});
  writeFileSync(path.join(archive,'working',relative),'changed'); expect((await request(repo)).status).toBe(409);
});
it('refuses a nested model symlink outside the approved authoring root',async()=>{
  const repo=folder(); const outside=folder(); const relative='assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/web-v1/model.glb'; const bytes=Buffer.from('bear');
  mkdirSync(path.dirname(path.join(repo,relative)),{recursive:true});writeFileSync(path.join(outside,'model.glb'),bytes);symlinkSync(path.join(outside,'model.glb'),path.join(repo,relative));
  writeFileSync(path.join(repo,'assets/avatar/asset-manifest.json'),JSON.stringify({files:{[relative]:{sha256:createHash('sha256').update(bytes).digest('hex')}}}));
  expect((await request(repo)).status).toBe(404);
});

const revisionDir = 'assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/web-v1';

interface RequestResult {
  status: number;
  headers: Record<string, string>;
  body: string;
  endedWithUndefined: boolean;
  nextCalled: boolean;
}

type Middleware = (req: IncomingMessage, res: ServerResponse, next: () => void) => void;

function requestFixture(root: string, url: string, method = 'GET'): Promise<RequestResult> {
  let handler: Middleware | undefined;
  const plugin = localCompanionPlugin();
  if (typeof plugin.configureServer !== 'function') throw new Error('Missing middleware');
  plugin.configureServer.call(
    {} as MinimalPluginContextWithoutEnvironment,
    { config: { root }, middlewares: { use: (value: Middleware) => { handler = value; } } } as unknown as ViteDevServer,
  );
  return new Promise<RequestResult>(resolve => {
    const headers: Record<string, string> = {};
    const response = {
      statusCode: 200,
      headersSent: false,
      setHeader(name: string, value: number | string | readonly string[]) {
        headers[name.toLowerCase()] = Array.isArray(value) ? value.join(', ') : String(value);
      },
      end(body?: Buffer | string) {
        resolve({
          status: this.statusCode,
          headers,
          body: body?.toString() ?? '',
          endedWithUndefined: body === undefined,
          nextCalled: false,
        });
      },
    };
    handler!(
      { url, method } as IncomingMessage,
      response as unknown as ServerResponse,
      () => resolve({ status: 0, headers, body: '', endedWithUndefined: false, nextCalled: true }),
    );
  });
}

function setupLinkedArchive(files: Record<string, Buffer>, manifestOverrides?: Record<string, { sha256?: string }>) {
  const repo = folder();
  const archive = folder();
  const manifestFiles: Record<string, { sha256?: string }> = {};
  mkdirSync(path.join(archive, 'working/assets/avatar/catalog-a'), { recursive: true });
  for (const [relative, bytes] of Object.entries(files)) {
    const target = path.join(archive, 'working', relative);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, bytes);
    manifestFiles[relative] = { sha256: createHash('sha256').update(bytes).digest('hex') };
  }
  if (manifestOverrides) {
    Object.assign(manifestFiles, manifestOverrides);
  }
  mkdirSync(path.join(repo, 'assets/avatar'), { recursive: true });
  symlinkSync(path.join(archive, 'working/assets/avatar/catalog-a'), path.join(repo, 'assets/avatar/catalog-a'));
  writeFileSync(
    path.join(repo, 'assets/avatar/local-archive.json'),
    JSON.stringify({ schemaVersion: 1, archiveId: 'fixture', sourceCommit: 'a'.repeat(40), roots: ['assets/avatar/catalog-a'] }),
  );
  writeFileSync(
    path.join(archive, 'archive-manifest.json'),
    JSON.stringify({ schemaVersion: 1, archiveId: 'fixture', sourceCommit: 'a'.repeat(40), verified: true }),
  );
  vi.stubEnv('MUDROLINO_ARCHIVE_ROOT', archive);
  writeFileSync(path.join(repo, 'assets/avatar/asset-manifest.json'), JSON.stringify({ files: manifestFiles }));
  return { repo, archive };
}

describe('animation pack fixture routes', () => {
  it('serves manifest-verified anim pack GLBs with Cache-Control: no-store and model/gltf-binary', async () => {
    const promptsBytes = Buffer.from('glTF-prompts-pack');
    const gamesBytes = Buffer.from('glTF-games-pack');
    const rewardsBytes = Buffer.from('glTF-rewards-pack');
    const { repo } = setupLinkedArchive({
      [`${revisionDir}/model.glb`]: Buffer.from('glTF-core-bear'),
      [`${revisionDir}/anim-prompts.glb`]: promptsBytes,
      [`${revisionDir}/anim-games.glb`]: gamesBytes,
      [`${revisionDir}/anim-rewards.glb`]: rewardsBytes,
    });

    const promptsRes = await requestFixture(repo, '/__avatar_fixture/anim-prompts.glb');
    expect(promptsRes).toMatchObject({
      status: 200,
      body: 'glTF-prompts-pack',
      nextCalled: false,
      headers: {
        'cache-control': 'no-store',
        'content-type': 'model/gltf-binary',
        'content-length': String(promptsBytes.length),
      },
    });

    const gamesRes = await requestFixture(repo, '/__avatar_fixture/anim-games.glb');
    expect(gamesRes.status).toBe(200);
    expect(gamesRes.body).toBe('glTF-games-pack');

    const rewardsRes = await requestFixture(repo, '/__avatar_fixture/anim-rewards.glb');
    expect(rewardsRes.status).toBe(200);
    expect(rewardsRes.body).toBe('glTF-rewards-pack');

    const headRes = await requestFixture(repo, '/__avatar_fixture/anim-prompts.glb', 'HEAD');
    expect(headRes).toMatchObject({
      status: 200,
      body: '',
      endedWithUndefined: true,
      headers: {
        'cache-control': 'no-store',
        'content-type': 'model/gltf-binary',
        'content-length': String(promptsBytes.length),
      },
    });
  });

  it('refuses hash mismatch with 409 and rejects unsupported methods with 405', async () => {
    const promptsRelative = `${revisionDir}/anim-prompts.glb`;
    const { repo, archive } = setupLinkedArchive({
      [promptsRelative]: Buffer.from('valid-prompts'),
    });

    const postRes = await requestFixture(repo, '/__avatar_fixture/anim-prompts.glb', 'POST');
    expect(postRes.status).toBe(405);
    expect(postRes.headers.allow).toBe('GET, HEAD');

    writeFileSync(path.join(archive, 'working', promptsRelative), 'tampered-prompts');
    const mismatchRes = await requestFixture(repo, '/__avatar_fixture/anim-prompts.glb');
    expect(mismatchRes.status).toBe(409);
  });

  it('returns 404 cleanly when a pack file or manifest entry is absent in a monolithic revision', async () => {
    const gamesRelative = `${revisionDir}/anim-games.glb`;
    const { repo } = setupLinkedArchive({
      [`${revisionDir}/model.glb`]: Buffer.from('glTF-core-bear'),
      [gamesRelative]: Buffer.from('unmanifested-games-pack'),
    });
    // Rewrite asset-manifest without anim-games.glb entry so file exists without manifest entry.
    const modelHash = createHash('sha256').update(Buffer.from('glTF-core-bear')).digest('hex');
    writeFileSync(
      path.join(repo, 'assets/avatar/asset-manifest.json'),
      JSON.stringify({ files: { [`${revisionDir}/model.glb`]: { sha256: modelHash } } }),
    );

    const missingFileRes = await requestFixture(repo, '/__avatar_fixture/anim-prompts.glb');
    expect(missingFileRes.status).toBe(404);

    const missingManifestRes = await requestFixture(repo, '/__avatar_fixture/anim-games.glb');
    expect(missingManifestRes.status).toBe(404);
  });

  it('reports 503 when local archive is unavailable and delegates unknown routes to next()', async () => {
    const repo = folder();
    mkdirSync(path.join(repo, 'assets/avatar'), { recursive: true });
    writeFileSync(
      path.join(repo, 'assets/avatar/local-archive.json'),
      JSON.stringify({ schemaVersion: 1, archiveId: 'fixture', sourceCommit: 'a'.repeat(40), roots: ['assets/avatar/catalog-a'] }),
    );
    vi.stubEnv('MUDROLINO_ARCHIVE_ROOT', path.join(repo, 'missing-archive'));

    const missingArchiveRes = await requestFixture(repo, '/__avatar_fixture/anim-prompts.glb');
    expect(missingArchiveRes.status).toBe(503);

    const unknownRes = await requestFixture(repo, '/__avatar_fixture/anim-unknown.glb');
    expect(unknownRes.nextCalled).toBe(true);
  });
});
