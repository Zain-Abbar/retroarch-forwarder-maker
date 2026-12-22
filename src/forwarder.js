// Builds and installs one forwarder. Adapted from TooTallNate/switch-nsp-forwarder (MIT).
import { Jimp } from 'jimp';
import { NACP } from '@tootallnate/nacp';
import { NcmStorageId } from '@nx.js/ncm';
import { installNsp } from '@nx.js/install-title';
import ModuleFactory from './hacbrewpack.cjs';
import { prodKeys } from './prod-keys';
import { generateDeterministicID } from './title-id';
import { launchInfo, thumbnailPath } from './library';

export const titleId = (game) => {
	const { nro, argv } = launchInfo(game);
	return generateDeterministicID(nro, argv);
};

async function makeIcon(game) {
	const art = (game.art && Switch.readFileSync(game.art)) ?? Switch.readFileSync(thumbnailPath(game.db, game.file));
	const source = art ?? new Switch.Application(new URL(launchInfo(game).nro)).icon;
	if (!source) return;
	const image = await Jimp.fromBuffer(source);
	image.scaleToFit({ w: 256, h: 256 });
	const canvas = new Jimp({ width: 256, height: 256, color: 0x000000ff });
	canvas.composite(image, Math.floor((256 - image.width) / 2), Math.floor((256 - image.height) / 2));
	// Icons of 0x20000 bytes or more show as "?" on the home screen.
	for (let quality = 95; quality > 0; quality -= 5) {
		const jpg = await canvas.getBuffer('image/jpeg', { quality });
		if (jpg.byteLength < 0x20000) return new Uint8Array(jpg);
	}
}

function buildNsp(game, id, icon) {
	const { nro, argv } = launchInfo(game);
	const read = (p) => new Uint8Array(Switch.readFileSync(p));
	return new Promise((resolve, reject) => {
		let Module;
		const log = [];
		ModuleFactory({
			noInitialRun: true,
			wasmBinary: Switch.readFileSync('romfs:/hacbrewpack.wasm'),
			print: (t) => log.push(t),
			printErr: (t) => log.push(t),
			preRun(m) {
				Module = m;
				const { FS } = m;
				FS.writeFile('/keys.dat', new Uint8Array(prodKeys));
				FS.mkdir('/exefs');
				FS.writeFile('/exefs/main', read('romfs:/template/exefs/main'));
				FS.writeFile('/exefs/main.npdm', read('romfs:/template/exefs/main.npdm'));
				const nacp = new NACP();
				nacp.id = id;
				nacp.title = game.name;
				nacp.author = 'RetroArch';
				nacp.version = '1.0.0';
				nacp.startupUserAccount = 0;
				FS.mkdir('/control');
				FS.writeFile('/control/control.nacp', new Uint8Array(nacp.buffer));
				if (icon) FS.writeFile('/control/icon_AmericanEnglish.dat', icon);
				FS.mkdir('/romfs');
				FS.writeFile('/romfs/nextArgv', argv);
				FS.writeFile('/romfs/nextNroPath', nro);
			},
			onRuntimeInitialized() {
				try {
					const code = Module.callMain(['--nopatchnacplogo', '--titleid', id, '--nologo', '--plaintext']);
					if (code !== 0) throw new Error(`hacbrewpack exit ${code}: ${log.slice(-2).join(' ')}`);
					const name = Module.FS.readdir('/hacbrewpack_nsp').find((n) => n.endsWith('.nsp'));
					resolve(Module.FS.readFile(`/hacbrewpack_nsp/${name}`));
				} catch (err) {
					reject(err);
				}
			},
		});
	});
}

export async function install(game) {
	const id = await titleId(game);
	const nsp = await buildNsp(game, id, await makeIcon(game));
	for await (const step of installNsp(new Blob([nsp]), NcmStorageId.SdCard)) console.debug(step.type, step.name);
	return id;
}
