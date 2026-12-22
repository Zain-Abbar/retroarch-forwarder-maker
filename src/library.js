// Pure scanning and naming logic. No Switch APIs, so it can be tested on a PC.
// `io` is { list(dir) -> string[] | null, isDir(path) -> boolean }.

const s = (db, cores, ext) => ({ db, cores: cores.split(' '), ext: ext.split(' ') });

const NES = s('Nintendo - Nintendo Entertainment System', 'nestopia fceumm mesen', 'nes unf unif zip');
const SNES = s('Nintendo - Super Nintendo Entertainment System', 'snes9x snes9x2010 bsnes', 'sfc smc swc fig zip');
const MD = s('Sega - Mega Drive - Genesis', 'genesis_plus_gx picodrive', 'md gen smd bin zip');
const PCE = s('NEC - PC Engine - TurboGrafx 16', 'mednafen_pce_fast mednafen_pce', 'pce cue chd m3u zip');

export const SYSTEMS = {
	nes: NES, famicom: NES,
	snes: SNES, sfc: SNES,
	gb: s('Nintendo - Game Boy', 'gambatte sameboy mgba', 'gb zip'),
	gbc: s('Nintendo - Game Boy Color', 'gambatte sameboy mgba', 'gbc gb zip'),
	gba: s('Nintendo - Game Boy Advance', 'mgba vba_next gpsp', 'gba zip'),
	n64: s('Nintendo - Nintendo 64', 'mupen64plus_next', 'n64 z64 v64 zip'),
	nds: s('Nintendo - Nintendo DS', 'melonds desmume', 'nds zip'),
	megadrive: MD, genesis: MD, md: MD,
	mastersystem: s('Sega - Master System - Mark III', 'genesis_plus_gx smsplus', 'sms zip'),
	gamegear: s('Sega - Game Gear', 'genesis_plus_gx smsplus', 'gg zip'),
	segacd: s('Sega - Mega-CD - Sega CD', 'genesis_plus_gx picodrive', 'cue chd m3u iso'),
	dreamcast: s('Sega - Dreamcast', 'flycast', 'cdi gdi chd cue m3u'),
	psx: s('Sony - PlayStation', 'pcsx_rearmed', 'cue chd pbp m3u'),
	psp: s('Sony - PlayStation Portable', 'ppsspp', 'iso cso pbp chd'),
	pcengine: PCE, tg16: PCE,
	atari2600: s('Atari - 2600', 'stella2014', 'a26 bin zip'),
	arcade: s('FBNeo - Arcade Games', 'fbneo mame2003_plus', 'zip 7z'),
	neogeo: s('SNK - Neo Geo', 'fbneo', 'zip 7z'),
};

export const corePath = (core) => `sdmc:/retroarch/cores/${core}_libretro_libnx.nro`;

export function cleanName(file) {
	const stem = file.replace(/\.[^.]+$/, '');
	let name = stem.replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/_/g, ' ').trim() || stem;
	// "Legend of Zelda, The - Minish Cap" -> "The Legend of Zelda - Minish Cap"
	name = name.replace(/^(.*?), (The|A|An)(?= - |$)/, '$2 $1');
	return name;
}

export function thumbnailPath(db, file) {
	const stem = file.replace(/\.[^.]+$/, '').replace(/[&*/:`<>?\\|"]/g, '_');
	return `sdmc:/retroarch/thumbnails/${db}/Named_Boxarts/${stem}.png`;
}

const extOf = (f) => f.slice(f.lastIndexOf('.') + 1).toLowerCase();
const stemOf = (f) => f.slice(0, f.lastIndexOf('.'));
const discless = (stem) => stem.replace(/\s*\((Disc|Disk|Track)[^)]*\)/gi, '').toLowerCase();

// Hide the parts of a multi-file game so each game shows up once.
function dropDiscParts(files) {
	const playlists = new Set(files.filter((f) => extOf(f) === 'm3u').map((f) => discless(stemOf(f))));
	const hasSheet = files.some((f) => ['cue', 'gdi'].includes(extOf(f)));
	return files.filter((f) => {
		if (extOf(f) !== 'm3u' && playlists.has(discless(stemOf(f)))) return false;
		if (hasSheet && ['bin', 'raw'].includes(extOf(f))) return false;
		return true;
	});
}

const norm = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

// Folder names accepted for a system: short names, full RetroArch names and a few common ones.
const ALIASES = new Map(Object.entries(SYSTEMS));
for (const system of Object.values(SYSTEMS)) {
	ALIASES.set(norm(system.db), system);
	ALIASES.set(norm(system.db.slice(system.db.indexOf(' - ') + 3)), system);
}
for (const [alias, key] of Object.entries({
	ps1: 'psx', ps: 'psx', playstation1: 'psx', gameboycolour: 'gbc', supernintendo: 'snes',
	superfamicom: 'snes', nintendoentertainmentsystem: 'nes', segagenesis: 'genesis',
	segamegadrive: 'megadrive', ds: 'nds', turbografx16: 'tg16', atari: 'atari2600',
})) ALIASES.set(alias, SYSTEMS[key]);

export const systemForFolder = (name) => ALIASES.get(norm(name));

// Used when no folder name says which system it is.
const BY_EXT = Object.fromEntries(Object.entries({
	nes: 'nes', unf: 'nes', sfc: 'snes', smc: 'snes', gb: 'gb', gbc: 'gbc', gba: 'gba', n64: 'n64',
	z64: 'n64', v64: 'n64', nds: 'nds', md: 'megadrive', gen: 'megadrive', sms: 'mastersystem',
	gg: 'gamegear', pce: 'pcengine', a26: 'atari2600', gdi: 'dreamcast', cdi: 'dreamcast', pbp: 'psx',
}).map(([ext, key]) => [ext, SYSTEMS[key]]));

// Never worth searching when the whole SD card is chosen.
const IGNORE = ['atmosphere', 'nintendo', 'retroarch', 'switch', 'bootloader', 'emummc'];

export const DEFAULT_ROOT = 'sdmc:/roms/';

export function scan(io, root = DEFAULT_ROOT) {
	const installed = new Set(io.list('sdmc:/retroarch/cores/') ?? []);
	const games = [];
	const notes = new Map();
	const note = (key, text) => notes.set(key, text);

	const walk = (dir, inherited, depth) => {
		const files = [];
		for (const entry of io.list(dir) ?? []) {
			if (entry.startsWith('.')) continue;
			if (io.isDir(dir + entry)) {
				if (dir === 'sdmc:/' && IGNORE.includes(entry.toLowerCase())) continue;
				if (depth < 4) walk(`${dir}${entry}/`, systemForFolder(entry) ?? inherited, depth + 1);
			} else files.push(entry);
		}
		for (const file of dropDiscParts(files)) {
			const ext = extOf(file);
			const system = inherited ?? BY_EXT[ext];
			if (!system) {
				if (['zip', '7z', 'bin', 'iso', 'cue', 'chd'].includes(ext))
					note(dir, `${dir}: can't tell the system for .${ext} files; name the folder e.g. psx or snes`);
				continue;
			}
			if (!system.ext.includes(ext)) continue;
			const cores = system.cores.filter((c) => installed.has(`${c}_libretro_libnx.nro`));
			if (!cores.length) {
				note(system.db, `${system.db}: no core installed (${system.cores.join(', ')})`);
				continue;
			}
			games.push({
				file, rom: dir + file, name: cleanName(file), db: system.db,
				cores, coreIndex: 0, selected: false,
			});
		}
	};

	if (io.list(root) === null) note(root, `${root} does not exist`);
	const folder = root.replace(/\/$/, '').split('/').pop();
	walk(root, systemForFolder(folder), 0);
	games.sort((a, b) => a.db.localeCompare(b.db) || a.name.localeCompare(b.name));
	return { games, skipped: [...notes.values()] };
}

// The two strings stored inside a forwarder.
export function launchInfo(game) {
	const nro = corePath(game.cores[game.coreIndex]);
	return { nro, argv: `${nro} "${game.rom}"` };
}
