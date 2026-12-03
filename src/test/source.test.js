import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../config.js';
import { pickSource } from '../net/source.js';

/** pickSource() as a page at this address would see it (there is no document here: no server's meta tag). */
function sourceAt(href) {
  const { protocol, hostname, origin } = new URL(href);
  globalThis.location = { protocol, hostname, origin };
  try {
    return pickSource();
  } finally {
    delete globalThis.location;
  }
}

test('the dist file from the disk is offline', () => {
  assert.deepEqual(sourceAt('file:///Users/me/voxel-polo.html'), { kind: 'offline', origin: null });
});

test('a development page talks to the local server', () => {
  for (const host of CONFIG.server.devHosts) {
    assert.deepEqual(sourceAt(`http://${host}:5173/`), { kind: 'dev', origin: CONFIG.server.devOrigin });
  }
});

test('a page on the web (GitHub Pages) plays SOLO only until there is a public server', () => {
  const kept = CONFIG.server.publicOrigin;
  try {
    CONFIG.server.publicOrigin = null;
    assert.deepEqual(sourceAt('https://example.github.io/Voxel-Polo/'), { kind: 'web', origin: null });
    CONFIG.server.publicOrigin = 'https://play.example.com';
    assert.deepEqual(sourceAt('https://example.github.io/Voxel-Polo/'), { kind: 'web', origin: 'https://play.example.com' });
  } finally {
    CONFIG.server.publicOrigin = kept;
  }
});
