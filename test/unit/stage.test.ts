import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeEach, expect, test } from 'vitest';
import { stageBuild } from '../../src/build/stage.ts';

let clientDir: string;
let stagedPagesDir: string;

async function put(rel: string, content = rel) {
  const file = join(clientDir, rel);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content);
}

const input = (over = {}) => ({
  clientDir,
  stagedPagesDir,
  pages: [] as { pathname: string }[],
  base: '/',
  trailingSlash: 'ignore' as const,
  buildFormat: 'directory' as const,
  ...over,
});

beforeEach(async () => {
  const dir = await mkdtemp(join(tmpdir(), 'stage-'));
  clientDir = join(dir, 'client');
  stagedPagesDir = join(dir, 'pages');
  await mkdir(clientDir);
});

test('stages 404 from directory format', async () => {
  await put('404/index.html', 'not found');
  await put('500.html', 'boom');
  await stageBuild(input());
  expect(await readFile(join(stagedPagesDir, '404.html'), 'utf8')).toBe('not found');
  expect(await readFile(join(stagedPagesDir, '500.html'), 'utf8')).toBe('boom');
});

test('skips missing error pages', async () => {
  await stageBuild(input());
  expect(await readdir(stagedPagesDir)).toEqual([]);
});

test('file format gets index.html copies', async () => {
  await put('about.html', 'about');
  await put('blog/post.html', 'post');
  await put('index.html');
  await put('404.html');
  await put('from-public.html');
  await stageBuild(
    input({
      buildFormat: 'file',
      pages: [{ pathname: '' }, { pathname: 'about' }, { pathname: 'blog/post' }, { pathname: '404' }],
    })
  );
  expect(await readFile(join(clientDir, 'about/index.html'), 'utf8')).toBe('about');
  expect(await readFile(join(clientDir, 'blog/post/index.html'), 'utf8')).toBe('post');
  expect(existsSync(join(clientDir, '404/index.html'))).toBe(false);
  expect(existsSync(join(clientDir, 'index/index.html'))).toBe(false);
  expect(existsSync(join(clientDir, 'from-public/index.html'))).toBe(false);
});

test('normalizes pages', async () => {
  const data = await stageBuild(
    input({ pages: [{ pathname: '' }, { pathname: 'about/' }, { pathname: '/blog/x' }], base: '/docs/' })
  );
  expect(data).toEqual({
    base: '/docs',
    trailingSlash: 'ignore',
    buildFormat: 'directory',
    pages: ['/', '/about', '/blog/x'],
  });
});
