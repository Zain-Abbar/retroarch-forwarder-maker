import test from 'node:test';
import assert from 'node:assert/strict';
import { artFor } from '../src/art.js';

test('a refused filter falls back, and unreadable files are dropped', async () => {
	globalThis.fetch = async (url) => {
		if (url.includes('/icons/') && url.includes('?')) return { ok: false, status: 400, json: async () => ({}) };
		const data = url.includes('/icons/')
			? [{ url: 'a.ico' }, { url: 'b.png', width: 256, height: 256 }]
			: [{ url: 'c.jpg', width: 512, height: 512 }];
		return { ok: true, status: 200, json: async () => ({ data }) };
	};
	assert.deepEqual((await artFor(1, 'k')).map((a) => a.url), ['c.jpg', 'b.png']);
});
