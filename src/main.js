import { AppletType, Button } from '@nx.js/constants';
import { openSession, PcvModuleId } from '@nx.js/clkrst';
import { scan, launchInfo, thumbnailPath, DEFAULT_ROOT } from './library';
import { install, titleId } from './forwarder';
import { searchGames, artFor, download, isImage } from './art';
import { generateDeterministicID } from './title-id';
import { prodKeys } from './prod-keys';
import { isDirectory } from './util';

// Keep using the folder from before the app was renamed, if it is there.
const OLD_DIR = 'sdmc:/switch/shortcut-maker/';
const DIR = Switch.statSync(OLD_DIR) ? OLD_DIR : 'sdmc:/switch/forwarder-maker/';
const RECORD = `${DIR}installed.json`;
const CONFIG = `${DIR}config.json`;
const ART_RECORD = `${DIR}art.json`;
const ART_DIR = `${DIR}art/`;
const KEY_FILE = `${DIR}steamgriddb.txt`;
const ROWS = 14;
const COLS = 5;
const HINTS = {
	list: 'Tap games to tick them, use ZR to change a picture if you like, then R to review and X to install.',
	art: 'Choose where the picture for this game comes from.',
	browse: 'Open the folder that holds your games, then choose Y to use it. Swipe to scroll.',
	files: 'Open folders until you find your picture, then tap it. Swipe to scroll.',
	matches: 'Tap the matching game, or choose Y to search for another name.',
	pictures: 'Tap a picture to use it.',
	confirm: 'Check the list, then tap X install.',
	busy: 'Please wait.',
	keyboard: 'Tap the letters, or use the D-pad and A, then X when finished.',
	done: 'Press + to exit, then look for your games on the home screen.',
};

const io = {
	list: (dir) => Switch.readDirSync(dir),
	isDir: (path) => {
		try {
			return isDirectory(Switch.statSync(path)?.mode ?? 0);
		} catch {
			return false; // files held open by the system can't be read
		}
	},
};

function loadJson(path) {
	try {
		const data = Switch.readFileSync(path);
		return data ? JSON.parse(new TextDecoder().decode(data)) : {};
	} catch {
		return {};
	}
}

const record = loadJson(RECORD);
let root = loadJson(CONFIG).root ?? DEFAULT_ROOT;
let browseDir = 'sdmc:/';
let folders = [];
let folderCursor = 0;
let notice = '';
const art = loadJson(ART_RECORD);
let entries = [];
let pick = 0;
let matches = [];
let pictures = [];
let preview = null; // picture currently on the game
const thumbs = new Map();
const ctx = screen.getContext('2d');
let games = [];
let skipped = [];
let view = 'list'; // list | browse | confirm | busy | done
let cursor = 0;
let message = '';
let results = [];

async function rescan() {
	view = 'busy';
	message = `Scanning ${root} ...`;
	await nextFrame();
	await nextFrame();
	({ games, skipped } = scan(io, root));
	for (const g of games) {
		g.added = Boolean(record[await titleId(g)]);
		g.art = art[g.rom];
	}
	cursor = 0;
	view = 'list';
}

function openFolder(dir) {
	browseDir = dir;
	folders = (io.list(dir) ?? []).filter((e) => !e.startsWith('.') && io.isDir(dir + e)).sort();
	folderCursor = 0;
}

function useFolder() {
	root = browseDir;
	try {
		Switch.mkdirSync(DIR);
		Switch.writeFileSync(CONFIG, JSON.stringify({ root }));
		notice = '';
	} catch (err) {
		notice = `Could not save the folder: ${err}`;
	}
	rescan();
}

function toImage(buffer) {
	return new Promise((resolve) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => resolve(null);
		img.src = URL.createObjectURL(new Blob([buffer]));
	});
}

async function openArt() {
	view = 'art';
	pick = 0;
	notice = '';
	preview = null;
	const g = games[cursor];
	const data = Switch.readFileSync(g.art ?? thumbnailPath(g.db, g.file));
	if (data) preview = await toImage(data);
}

function setArt(path) {
	const g = games[cursor];
	g.art = path;
	if (path) art[g.rom] = path;
	else delete art[g.rom];
	Switch.mkdirSync(DIR);
	Switch.writeFileSync(ART_RECORD, JSON.stringify(art, null, 2));
	g.selected = true;
	view = 'list';
	notice = '';
}

function openFiles(dir) {
	browseDir = dir;
	const all = (io.list(dir) ?? []).filter((e) => !e.startsWith('.'));
	const dirs = all.filter((e) => io.isDir(dir + e)).sort().map((e) => `${e}/`);
	entries = [...dirs, ...all.filter((e) => isImage(e) && !io.isDir(dir + e)).sort()];
	pick = 0;
}

// Built-in keyboard, so typing never depends on the system pop-up.
const KEYS = ['1234567890', 'qwertyuiop', "asdfghjkl-", "zxcvbnm':&"];
let kb = null;

function keyboard(title, initial, done) {
	kb = { title, value: initial, row: 1, col: 0, done, back: view };
	view = 'keyboard';
}

const apiKey = () => {
	const data = Switch.readFileSync(KEY_FILE);
	return data ? new TextDecoder().decode(data).trim() : '';
};

function enterKey(then) {
	keyboard('Type your SteamGridDB API key', apiKey(), (value) => {
		Switch.mkdirSync(DIR);
		Switch.writeFileSync(KEY_FILE, value.replace(/\s/g, ''));
		view = 'art';
		notice = 'API key saved';
		then?.();
	});
}

// Show a wait screen during a network call and report failures on the art screen.
async function online(label, fn) {
	view = 'busy';
	message = label;
	try {
		await fn();
	} catch (err) {
		console.debug(err);
		notice = String(err?.message ?? err);
		view = 'art';
		pick = 0;
	}
}

function search(term) {
	const key = apiKey();
	if (!key) {
		enterKey(() => search(term));
		return;
	}
	online(`Searching SteamGridDB for ${term} ...`, async () => {
		matches = (await searchGames(term, key)).slice(0, ROWS);
		pick = 0;
		notice = matches.length ? '' : `Nothing found for ${term}`;
		view = 'matches';
	});
}

function showPictures(match) {
	online('Loading pictures ...', async () => {
		pictures = (await artFor(match.id, apiKey())).slice(0, COLS * 2);
		if (!pictures.length) throw new Error(`No square pictures for ${match.name}`);
		thumbs.clear();
		for (const p of pictures) {
			download(p.thumb).then(toImage).then((img) => thumbs.set(p, img)).catch(() => thumbs.set(p, null));
		}
		pick = 0;
		view = 'pictures';
	});
}

function usePicture(picture) {
	online('Downloading picture ...', async () => {
		const data = await download(picture.url);
		Switch.mkdirSync(ART_DIR);
		const path = `${ART_DIR}${await generateDeterministicID(games[cursor].rom, picture.url)}.img`;
		Switch.writeFileSync(path, data);
		setArt(path);
	});
}

function rows(labels, selected, top = 110) {
	const first = Math.floor(selected / ROWS) * ROWS;
	labels.slice(first, first + ROWS).forEach((label, i) => {
		const y = top + i * 34;
		if (first + i === selected) {
			ctx.fillStyle = '#2c3550';
			ctx.fillRect(30, y - 25, 900, 34);
		}
		text(label, 40, y);
		zone(30, y - 25, 900, 34, () => { pick = first + i; press(Button.A); });
	});
}

function text(str, x, y, color = '#eee', size = 22) {
	ctx.fillStyle = color;
	ctx.font = `${size}px system-ui`;
	ctx.fillText(str.length > 110 ? `${str.slice(0, 107)}...` : str, x, y);
}

// Touch targets are rebuilt on every frame, to match what is on screen.
let zones = [];
const zone = (x, y, w, h, tap) => zones.push({ x, y, w, h, tap });

// The bottom bar: every hint is also a button.
function footer(items) {
	let x = 30;
	ctx.font = '18px system-ui';
	for (const [label, button] of items) {
		const w = label.length * 9 + 24;
		ctx.fillStyle = '#2c3550';
		ctx.fillRect(x, 670, w, 42);
		text(label, x + 12, 697, '#cde', 18);
		zone(x, 670, w, 42, () => (button === 'exit' ? Switch.exit() : press(button)));
		x += w + 8;
	}
}

function draw() {
	zones = [];
	ctx.fillStyle = '#14161c';
	ctx.fillRect(0, 0, 1280, 720);
	const chosen = games.filter((g) => g.selected);
	text('Forwarder Maker', 40, 40, '#fff', 30);
	text(HINTS[view] ?? '', 40, 72, '#fd8', 19);

	if (view === 'list') {
		text(`${games.length} games, ${chosen.length} selected`, 900, 40, '#9ab');
		const top = Math.floor(cursor / ROWS) * ROWS;
		games.slice(top, top + ROWS).forEach((g, i) => {
			const y = 110 + i * 34;
			if (top + i === cursor) {
				ctx.fillStyle = '#2c3550';
				ctx.fillRect(30, y - 25, 1220, 34);
			}
			text(`${g.selected ? '[x]' : '[ ]'}  ${g.name}`.slice(0, 70), 40, y, g.added ? '#7c9' : '#eee');
			text(`${g.cores[g.coreIndex]}${g.added ? '  (added)' : ''}`, 960, y, '#9ab', 18);
			zone(30, y - 25, 920, 34, () => { cursor = top + i; press(Button.A); });
			zone(950, y - 25, 300, 34, () => { cursor = top + i; press(Button.X); });
		});
		if (!games.length) {
			text(`No games found in ${root}`, 40, 110);
			text('Press L to choose the folder with your games.', 40, 144);
			skipped.slice(0, 12).forEach((line, i) => text(line, 40, 190 + i * 30, '#d96', 18));
		} else {
			skipped.slice(0, 2).forEach((line, i) => text(`Skipped ${line}`, 40, 630 + i * 26, '#d96', 18));
		}
		text(notice || `Folder: ${root}`, 320, 40, '#9ab', 18);
		footer([['A tick', Button.A], ['Y all/none', Button.Y], ['X core', Button.X], ['ZR picture', Button.ZR], ['R review', Button.R], ['L folder', Button.L], ['- rescan', Button.Minus], ['+ exit', 'exit']]);
	} else if (view === 'browse') {
		text(browseDir, 40, 104, '#fff');
		const top = Math.floor(folderCursor / ROWS) * ROWS;
		folders.slice(top, top + ROWS).forEach((f, i) => {
			const y = 142 + i * 34;
			if (top + i === folderCursor) {
				ctx.fillStyle = '#2c3550';
				ctx.fillRect(30, y - 25, 1220, 34);
			}
			text(`${f}/`, 40, y);
			zone(30, y - 25, 1220, 34, () => { folderCursor = top + i; press(Button.A); });
		});
		if (!folders.length) text('(no folders in here)', 40, 140, '#9ab');
		footer([['A open', Button.A], ['B up', Button.B], ['Y use this folder', Button.Y], ['X cancel', Button.X]]);
	} else if (view === 'art') {
		text(games[cursor].name, 40, 120, '#fff', 26);
		rows(['Search SteamGridDB', 'Pick an image from the SD card', 'Use the default picture', `${apiKey() ? 'Change' : 'Add'} SteamGridDB API key`], pick, 180);
		if (preview) ctx.drawImage(preview, 960, 120, 256, 256);
		else text('No picture yet', 960, 140, '#9ab', 18);
		if (notice) text(notice, 40, 360, '#d96', 18);
		footer([['A choose', Button.A], ['B back', Button.B]]);
	} else if (view === 'files') {
		text(browseDir, 40, 104, '#fff');
		rows(entries, pick, 142);
		if (!entries.length) text('(no folders or pictures here)', 40, 142, '#9ab');
		footer([['A open or use', Button.A], ['B up', Button.B], ['X cancel', Button.X]]);
	} else if (view === 'matches') {
		rows(matches.map((g) => g.name), pick);
		if (notice) text(notice, 40, 110, '#d96');
		footer([['A choose', Button.A], ['Y search another name', Button.Y], ['B back', Button.B]]);
	} else if (view === 'pictures') {
		pictures.forEach((p, i) => {
			const x = 40 + (i % COLS) * 244;
			const y = 110 + Math.floor(i / COLS) * 244;
			if (i === pick) {
				ctx.fillStyle = '#fd8';
				ctx.fillRect(x - 6, y - 6, 232, 232);
			}
			zone(x, y, 220, 220, () => { pick = i; press(Button.A); });
			const img = thumbs.get(p);
			if (img) ctx.drawImage(img, x, y, 220, 220);
			else text(thumbs.has(p) ? 'no preview' : 'loading...', x + 50, y + 110, '#9ab', 18);
		});
		footer([['A use this picture', Button.A], ['B back', Button.B]]);
	} else if (view === 'keyboard') {
		text(kb.title, 40, 130, '#fff', 26);
		text(`${kb.value}_`, 40, 190, '#fd8', 26);
		text(`${kb.value.length} characters`, 40, 225, '#9ab', 18);
		KEYS.forEach((line, r) => {
			[...line].forEach((ch, c) => {
				const x = 200 + c * 88;
				const y = 270 + r * 80;
				ctx.fillStyle = r === kb.row && c === kb.col ? '#5566a0' : '#2c3550';
				ctx.fillRect(x, y, 76, 68);
				text(ch, x + 30, y + 44, '#fff', 28);
				zone(x, y, 76, 68, () => { kb.row = r; kb.col = c; press(Button.A); });
			});
		});
		footer([['B delete', Button.B], ['Y space', Button.Y], ['X done', Button.X], ['- cancel', Button.Minus]]);
	} else if (view === 'confirm') {
		text(`Nothing is installed yet. ${chosen.length} shortcut(s) to create:`, 40, 100);
		chosen.slice(0, 6).forEach((g, i) => {
			const y = 145 + i * 80;
			const source = g.art ? 'your picture' : Switch.statSync(thumbnailPath(g.db, g.file)) ? 'box art' : 'core icon';
			text(`${g.name}  (${source})`, 40, y, '#fff');
			text(launchInfo(g).argv, 40, y + 28, '#9ab', 18);
		});
		if (chosen.length > 6) text(`...and ${chosen.length - 6} more`, 40, 630, '#9ab');
		footer([['X install', Button.X], ['B back', Button.B]]);
	} else if (view === 'busy') {
		text(message, 40, 110);
		text('Do not turn off the console.', 40, 150, '#d96');
	} else {
		const failed = results.filter((r) => r.error);
		text(`Created ${results.length - failed.length}, failed ${failed.length}`, 40, 110);
		failed.slice(0, 14).forEach((r, i) => text(`${r.name}: ${r.error}`, 40, 150 + i * 32, '#d96', 18));
		footer([['B back to list', Button.B], ['+ exit', 'exit']]);
	}
}

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

async function installSelected() {
	view = 'busy';
	results = [];
	const queue = games.filter((g) => g.selected);
	const cpu = openSession(PcvModuleId.CpuBus);
	const clock = cpu.getClockRate();
	try {
		const { rates } = cpu.getPossibleClockRates();
		cpu.setClockRate(rates[rates.length - 1]);
		Switch.mkdirSync(DIR);
		for (const [i, game] of queue.entries()) {
			message = `${i + 1} of ${queue.length}: ${game.name}`;
			await nextFrame();
			await nextFrame();
			try {
				const id = await install(game);
				record[id] = { name: game.name, rom: game.rom };
				Switch.writeFileSync(RECORD, JSON.stringify(record, null, 2));
				game.added = true;
				game.selected = false;
				results.push({ name: game.name });
			} catch (err) {
				console.debug(err);
				results.push({ name: game.name, error: String(err?.message ?? err) });
			}
		}
	} finally {
		cpu.setClockRate(clock);
		view = 'done';
	}
}

function press(button) {
	const game = games[cursor];
	const n = games.length;
	if (view === 'list') {
		if (button === Button.Minus) rescan();
		if (button === Button.L) {
			openFolder('sdmc:/');
			view = 'browse';
		}
		if (!n) return;
		if (button === Button.Up) cursor = (cursor + n - 1) % n;
		if (button === Button.Down) cursor = (cursor + 1) % n;
		if (button === Button.Left) cursor = Math.max(0, cursor - ROWS);
		if (button === Button.Right) cursor = Math.min(n - 1, cursor + ROWS);
		if (button === Button.A) game.selected = !game.selected;
		if (button === Button.Y) {
			const on = !games.some((g) => g.selected);
			for (const g of games) g.selected = on && !g.added;
		}
		if (button === Button.X) {
			game.coreIndex = (game.coreIndex + 1) % game.cores.length;
			titleId(game).then((id) => { game.added = Boolean(record[id]); });
		}
		if (button === Button.ZR) openArt();
		if (button === Button.R && games.some((g) => g.selected)) view = 'confirm';
	} else if (view === 'browse') {
		const count = folders.length;
		if (count && button === Button.Up) folderCursor = (folderCursor + count - 1) % count;
		if (count && button === Button.Down) folderCursor = (folderCursor + 1) % count;
		if (count && button === Button.A) openFolder(`${browseDir}${folders[folderCursor]}/`);
		if (button === Button.B && browseDir !== 'sdmc:/') openFolder(browseDir.replace(/[^/]+\/$/, ''));
		if (button === Button.Y) useFolder();
		if (button === Button.X) view = 'list';
	} else if (view === 'art') {
		if (button === Button.Up) pick = (pick + 3) % 4;
		if (button === Button.Down) pick = (pick + 1) % 4;
		if (button === Button.B) view = 'list';
		if (button !== Button.A) return;
		if (pick === 0) search(game.name);
		else if (pick === 1) {
			openFiles('sdmc:/');
			view = 'files';
		} else if (pick === 2) setArt(undefined);
		else enterKey();
	} else if (view === 'files') {
		const count = entries.length;
		if (count && button === Button.Up) pick = (pick + count - 1) % count;
		if (count && button === Button.Down) pick = (pick + 1) % count;
		if (count && button === Button.A) {
			const path = browseDir + entries[pick];
			if (path.endsWith('/')) openFiles(path);
			else setArt(path);
		}
		if (button === Button.B && browseDir !== 'sdmc:/') openFiles(browseDir.replace(/[^/]+\/$/, ''));
		if (button === Button.X) view = 'art';
	} else if (view === 'matches') {
		const count = matches.length;
		if (count && button === Button.Up) pick = (pick + count - 1) % count;
		if (count && button === Button.Down) pick = (pick + 1) % count;
		if (count && button === Button.A) showPictures(matches[pick]);
		if (button === Button.Y) keyboard('Search for a game', game.name.toLowerCase(), search);
		if (button === Button.B) openArt();
	} else if (view === 'pictures') {
		const count = pictures.length;
		if (button === Button.Left) pick = (pick + count - 1) % count;
		if (button === Button.Right) pick = (pick + 1) % count;
		if (button === Button.Up && pick >= COLS) pick -= COLS;
		if (button === Button.Down && pick + COLS < count) pick += COLS;
		if (button === Button.A) usePicture(pictures[pick]);
		if (button === Button.B) view = 'matches';
	} else if (view === 'keyboard') {
		if (button === Button.Up) kb.row = (kb.row + KEYS.length - 1) % KEYS.length;
		if (button === Button.Down) kb.row = (kb.row + 1) % KEYS.length;
		if (button === Button.Left) kb.col = (kb.col + 9) % 10;
		if (button === Button.Right) kb.col = (kb.col + 1) % 10;
		if (button === Button.A) kb.value += KEYS[kb.row][kb.col];
		if (button === Button.B) kb.value = kb.value.slice(0, -1);
		if (button === Button.Y) kb.value += ' ';
		if (button === Button.Minus) view = kb.back;
		if (button === Button.X && kb.value.trim()) {
			view = kb.back;
			kb.done(kb.value.trim());
		}
	} else if (view === 'confirm') {
		if (button === Button.B) view = 'list';
		if (button === Button.X) installSelected();
	} else if (view === 'done' && button === Button.B) view = 'list';
}

const held = new Map();
function loop(now) {
	const pad = navigator.getGamepads()[0];
	for (const button of Object.values(Button).filter((v) => typeof v === 'number')) {
		if (!pad?.buttons[button]?.pressed) { held.delete(button); continue; }
		const next = held.get(button);
		const repeats = [Button.Up, Button.Down, Button.Left, Button.Right].includes(button);
		if (next === undefined) { held.set(button, now + 400); press(button); }
		else if (repeats && now >= next) { held.set(button, now + 80); press(button); }
	}
	draw();
	requestAnimationFrame(loop);
}

// A short touch is a tap; a vertical drag turns the page in long lists.
let touch = null;
screen.addEventListener('touchstart', (e) => {
	const t = e.changedTouches[0];
	touch = { x: t.clientX, y: t.clientY };
});
screen.addEventListener('touchend', (e) => {
	if (!touch) return;
	const t = e.changedTouches[0];
	const dx = t.clientX - touch.x;
	const dy = t.clientY - touch.y;
	const { x, y } = touch;
	touch = null;
	if (Math.abs(dy) > 60) swipe(dy < 0 ? 1 : -1);
	else if (Math.abs(dx) < 30 && Math.abs(dy) < 30) {
		zones.find((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h)?.tap();
	}
});

function swipe(direction) {
	const page = (at, count) => Math.min(Math.max(at + direction * ROWS, 0), Math.max(count - 1, 0));
	if (view === 'list') cursor = page(cursor, games.length);
	else if (view === 'browse') folderCursor = page(folderCursor, folders.length);
	else if (view === 'files') pick = page(pick, entries.length);
}

// Don't let + quit in the middle of an install.
addEventListener('beforeunload', (e) => { if (view === 'busy') e.preventDefault(); });

if (Switch.appletType() !== AppletType.Application || !prodKeys) {
	view = 'fatal';
	draw = () => {
		ctx.fillStyle = '#14161c';
		ctx.fillRect(0, 0, 1280, 720);
		text('Open the Homebrew Menu by holding R while starting a game,', 40, 100);
		text('not from the Album, then run this again. Press + to exit.', 40, 134);
	};
	requestAnimationFrame(loop);
} else {
	requestAnimationFrame(loop);
	rescan();
}
