import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT, FOLDER_TYPE, buildTree, ancestors, contents, canMove, pathOf, applyRecent, remember, reachesRoot, isClear } from '../renderer/src/lib/folders.js';
import { mergeKeys, withKeys } from '../renderer/src/lib/draft.js';
import { readTree, move, create } from '../renderer/src/api/folders.js';
import { tracks } from '../renderer/src/api/playlists.js';

const F = (id, parentId = ROOT) => ({ id, type: FOLDER_TYPE, attributes: { name: id.toUpperCase() }, parentId });
const P = (id, parentId = ROOT) => ({ id, type: 'library-playlists', attributes: { name: id }, parentId });
const folders = [F('a'), F('b', 'a'), F('c')];
const playlists = [P('1'), P('2', 'a'), P('3', 'b'), P('4', 'gone'), P('5', null)];

test('folders: nested tree; an unknown folder never hides a playlist', () => {
  const tree = buildTree(folders, playlists);
  assert.deepEqual(tree.folders.map((n) => n.folder.id), ['a', 'c']);
  assert.deepEqual(tree.folders[0].folders.map((n) => n.folder.id), ['b']);
  assert.deepEqual(tree.folders[0].playlists.map((p) => p.id), ['2']);
  assert.deepEqual(tree.playlists.map((p) => p.id), ['1', '4', '5']);
});

test('folders: a loop does not hang and stays visible', () => {
  const loop = [F('x', 'y'), F('y', 'x')];
  assert.equal(ancestors(loop, 'x').length, 2);
  assert.equal(buildTree(loop, []).folders.length, 2);
});

test('folders: contents at any depth, path, allowed moves', () => {
  const inside = contents(folders, playlists, 'a');
  assert.deepEqual([inside.folders.map((f) => f.id), inside.playlists.map((p) => p.id)], [['b'], ['2', '3']]);
  assert.equal(pathOf(folders, 'b'), 'A / B');
  assert.equal(canMove(folders, folders[0], 'b'), false); // into its own child
  assert.equal(canMove(folders, folders[0], 'a'), false);
  assert.equal(canMove(folders, folders[1], ROOT), true);
  assert.equal(canMove(folders, playlists[1], 'a'), false); // already there
  assert.equal(canMove(folders, playlists[4], ROOT), false);
});

test('folders: what this app just did wins over a late answer from Apple, then expires', () => {
  const recent = new Map([
    ['1', { parentId: 'a', until: 100 }], ['2', { deleted: true, until: 100 }], ['n', { added: F('n'), name: 'N2', until: 100 }],
  ]);
  const now = applyRecent(folders, playlists, recent, 50);
  assert.equal(now.playlists.find((p) => p.id === '1').parentId, 'a');
  assert.ok(!now.playlists.some((p) => p.id === '2'));
  assert.equal(now.folders.at(-1).attributes.name, 'N2');
  assert.deepEqual(applyRecent(folders, playlists, recent, 200), { folders, playlists });
});

test('mergeKeys: rows on screen keep their key, a new copy of a song gets its own', () => {
  const shown = withKeys([{ id: 'a' }, { id: 'b' }, { id: 'a' }]);
  const fresh = mergeKeys(shown, [{ id: 'b' }, { id: 'a' }, { id: 'a' }, { id: 'a' }]);
  assert.deepEqual(fresh.slice(0, 3).map((t) => t.key), ['b#1', 'a#0', 'a#2']);
  assert.equal(new Set(fresh.map((t) => t.key)).size, 4);
});

// --- Calls to Apple, with a stand-in for fetch ---
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
function fakeApple(answers) {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    const path = new URL(url).pathname.replace('/v1/me/library/', '');
    calls.push([options.method, path, options.body && JSON.parse(options.body)]);
    const data = answers[path];
    return data ? new Response(JSON.stringify({ data })) : new Response('{}', { status: 404 });
  };
  return calls;
}
const raw = (id, type, parent) => ({ id, type, attributes: { name: id }, ...(parent && { relationships: { parent: { data: [{ id: parent }] } } }) });

test('readTree: finds a folder through its playlists when Apple does not list its parent content', async () => {
  fakeApple({
    [`playlist-folders/${ROOT}/children`]: [raw('a', FOLDER_TYPE), raw('1', 'library-playlists')],
    'playlist-folders/b': [raw('b', FOLDER_TYPE, 'a')],
  });
  const tree = await readTree([P('1'), P('3', 'b')]);
  assert.deepEqual(tree.folders.map((f) => [f.id, f.parentId]), [['a', ROOT], ['b', 'a']]);
  assert.equal(tree.complete, false);
  assert.equal(tree.reliable, true);
  assert.equal((await readTree([P('1', null)])).reliable, false);
});

test('move and create send the parent the way Apple accepts it', async () => {
  const calls = fakeApple({ 'playlists/1/parent': [], 'playlist-folders': [raw('n', FOLDER_TYPE)] });
  await move(P('1'), 'a');
  await create('Nouveau', 'a');
  const parent = { data: [{ id: 'a', type: FOLDER_TYPE }] };
  assert.deepEqual(calls[0], ['PUT', 'playlists/1/parent', parent]);
  assert.deepEqual(calls[1][2].relationships, { parent });
});

test('an empty playlist or folder is an empty list, not an error; any other 404 still is one', async () => {
  const refuse = (detail) => { globalThis.fetch = async () => new Response(JSON.stringify({ errors: [{ detail }] }), { status: 404 }); };
  refuse('No related resources found for tracks');
  assert.deepEqual(await tracks('p.new'), []);
  assert.deepEqual(await readTree([]), { folders: [], playlists: [], complete: true, reliable: true });
  refuse('Resource with requested id was not found');
  await assert.rejects(tracks('p.gone'), /404/);
  assert.equal((await readTree([P('1', null)])).reliable, false);
});

test('a new playlist waits at its alphabetical place, symbols and digits staying last', () => {
  const list = ['Sunshine', 'Sentimental', 'Tech', 'TikTok', '{x}', '$eptum', '6l1tch'].map((n) => P(n));
  const recent = new Map([['Test', { added: P('Test'), until: 100 }]]);
  const names = applyRecent([], list, recent, 0).playlists.map((p) => p.id);
  assert.deepEqual(names, ['Sunshine', 'Sentimental', 'Tech', 'Test', 'TikTok', '{x}', '$eptum', '6l1tch']);
});

test('reachesRoot: a missing link or a loop is not a known place', () => {
  assert.equal(reachesRoot(folders, ROOT), true);
  assert.equal(reachesRoot(folders, 'b'), true);
  assert.equal(reachesRoot(folders, 'gone'), false);
  assert.equal(reachesRoot([F('x', 'gone')], 'x'), false);
  assert.equal(reachesRoot([F('x', null)], 'x'), false);
  assert.equal(reachesRoot([F('x', 'y'), F('y', 'x')], 'x'), false);
});

test('readTree: not reliable while a playlist sits in a folder that leads nowhere known', async () => {
  fakeApple({ [`playlist-folders/${ROOT}/children`]: [raw('a', FOLDER_TYPE)], 'playlist-folders/b': [raw('b', FOLDER_TYPE, 'gone')] });
  assert.equal((await readTree([P('1', 'a')])).reliable, true);
  assert.equal((await readTree([P('1', 'a'), P('2', 'gone')])).reliable, false);
  assert.equal((await readTree([P('1', 'a'), P('3', 'b')])).reliable, false);
});

test('readTree: an unreadable folder is asked for once, however many playlists it holds', async () => {
  const calls = fakeApple({ [`playlist-folders/${ROOT}/children`]: [raw('a', FOLDER_TYPE)] });
  await readTree([P('1', 'gone'), P('2', 'gone'), P('3', 'gone')]);
  assert.equal(calls.filter(([, path]) => path === 'playlist-folders/gone').length, 1);
});

test('isClear: a folder is deleted only once Apple places everything where it was sent', () => {
  const placed = [P('2', ROOT), F('b', ROOT)];
  const ok = [P('1'), P('2')];
  assert.equal(isClear('a', { placed }, ok, [F('b')]), true);
  assert.equal(isClear('a', { placed }, [P('1'), P('2', 'c')], [F('b')]), false); // elsewhere is not "there"
  assert.equal(isClear('a', { placed }, [P('1'), P('2', null)], [F('b')]), false); // place unknown
  assert.equal(isClear('a', { placed }, [P('1')], [F('b')]), false); // missing from the list
  assert.equal(isClear('a', { placed }, ok, []), false); // subfolder unreadable
  assert.equal(isClear('a', { placed }, [...ok, P('9', 'a')], [F('b')]), false); // someone else is still inside
  assert.equal(isClear('a', { placed, doomed: ['9'] }, [...ok, P('9', 'a')], [F('b')]), true); // to be deleted with it
});

test('remember: changes add up while fresh, an expired one is never brought back', () => {
  const recent = new Map();
  remember(recent, '1', { parentId: 'a' }, 0, 100);
  remember(recent, '1', { name: 'N' }, 50, 100);
  assert.deepEqual(recent.get('1'), { parentId: 'a', name: 'N', until: 150 });
  remember(recent, '2', { name: 'M' }, 150, 100);
  assert.deepEqual([...recent.keys()], ['2']); // expired: purged
  remember(recent, '1', { name: 'O' }, 160, 100);
  assert.deepEqual(recent.get('1'), { name: 'O', until: 260 });
});

test('allOrEmpty: "no related resources" after a first page is an error, not a shorter list', async () => {
  globalThis.fetch = async (url) => (new URL(url).searchParams.get('offset')
    ? new Response(JSON.stringify({ errors: [{ detail: 'No related resources found for tracks' }] }), { status: 404 })
    : new Response(JSON.stringify({ data: [{ id: '1' }], next: '/v1/me/library/playlists/p/tracks?offset=100' })));
  await assert.rejects(tracks('p'), /404/);
});

test('mergeKeys: a track that came back under another library id keeps its row', () => {
  const t = (id, catalogId) => ({ id, attributes: { playParams: { catalogId } } });
  const fresh = mergeKeys([{ ...t('i.old', '7'), key: 'k7' }, { ...t('i.b', '8'), key: 'k8' }], [t('i.new', '7'), t('i.b', '8')]);
  assert.deepEqual(fresh.map((x) => x.key), ['k7', 'k8']);
});
