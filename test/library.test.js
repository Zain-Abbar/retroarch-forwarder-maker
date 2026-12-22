import test from 'node:test';
import assert from 'node:assert/strict';
import { scan, cleanName, thumbnailPath, launchInfo } from '../src/library.js';

const tree = {
	'sdmc:/retroarch/cores/': ['mgba_libretro_libnx.nro', 'pcsx_rearmed_libretro_libnx.nro'],
	'sdmc:/roms/': ['gba', 'psx', 'snes', 'misc'],
	'sdmc:/roms/gba/': ['Legend of Zelda, The - The Minish Cap (USA).gba', 'save.sav', '._junk.gba'],
	'sdmc:/roms/psx/': ['FF7.m3u', 'FF7 (Disc 1).cue', 'FF7 (Disc 1).bin', 'FF7 (Disc 2).cue', 'Crash.cue', 'Crash.bin'],
	'sdmc:/roms/snes/': ['x.sfc'],
	'sdmc:/roms/misc/': [],
};
const io = { list: (d) => tree[d] ?? null, isDir: (p) => `${p}/` in tree };

test('scan finds one entry per game and reports skips', () => {
	const { games, skipped } = scan(io);
	assert.deepEqual(games.map((g) => g.file).sort(), [
		'Crash.cue', 'FF7.m3u', 'Legend of Zelda, The - The Minish Cap (USA).gba',
	]);
	assert.equal(skipped.length, 1); // snes has no core
});

test('names, art path and launch strings', () => {
	const file = 'Legend of Zelda, The - The Minish Cap (USA).gba';
	assert.equal(cleanName(file), 'The Legend of Zelda - The Minish Cap');
	assert.match(thumbnailPath('X', 'A & B (USA).gba'), /A _ B \(USA\)\.png$/);
	const game = scan(io).games.find((g) => g.file === file);
	assert.equal(launchInfo(game).argv,
		`sdmc:/retroarch/cores/mgba_libretro_libnx.nro "sdmc:/roms/gba/${file}"`);
});

test('a custom folder with any layout', () => {
	const custom = {
		'sdmc:/retroarch/cores/': ['mgba_libretro_libnx.nro'],
		'sdmc:/My Games/': ['loose.gba', 'what.zip', 'Game Boy Advance'],
		'sdmc:/My Games/Game Boy Advance/': ['packed.zip'],
	};
	const cio = { list: (d) => custom[d] ?? null, isDir: (p) => `${p}/` in custom };
	const { games, skipped } = scan(cio, 'sdmc:/My Games/');
	assert.deepEqual(games.map((g) => g.file).sort(), ['loose.gba', 'packed.zip']);
	assert.match(skipped[0], /can't tell the system/);
});
