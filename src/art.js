// Choosing a custom picture: from the SD card or from SteamGridDB.
const API = 'https://www.steamgriddb.com/api/v2';

async function get(path, key, label) {
	const res = await fetch(API + path, { headers: { Authorization: `Bearer ${key}` } });
	if (res.status === 401) throw new Error('SteamGridDB rejected the API key');
	if (!res.ok) {
		let why = '';
		try {
			why = (await res.json()).errors?.join(', ') ?? '';
		} catch {}
		const error = new Error(`SteamGridDB ${label} error ${res.status} ${why}`.trim());
		error.status = res.status;
		throw error;
	}
	return (await res.json()).data ?? [];
}

// Punctuation in a game name can upset the search, so send plain words.
export const searchGames = (term, key) => {
	const words = term.replace(/[^\p{L}\p{N}']+/gu, ' ').trim();
	return get(`/search/autocomplete/${encodeURIComponent(words)}`, key, 'search');
};

// If the filtered request is refused, ask again without filters.
async function images(kind, gameId, filter, key) {
	try {
		return await get(`/${kind}/game/${gameId}?${filter}`, key, kind);
	} catch (err) {
		if (err.status !== 400) throw err;
		return get(`/${kind}/game/${gameId}`, key, kind);
	}
}

// Square covers first, then icons. Only PNG/JPEG, which the installer can read.
export async function artFor(gameId, key) {
	const results = await Promise.allSettled([
		images('grids', gameId, 'dimensions=512x512,1024x1024&types=static&mimes=image/png,image/jpeg', key),
		images('icons', gameId, 'types=static&mimes=image/png', key),
	]);
	const found = results
		.flatMap((r) => r.value ?? [])
		.filter((a) => isImage(a.url) && (!a.width || a.width === a.height))
		.map((a) => ({ url: a.url, thumb: a.thumb }));
	const failed = results.find((r) => r.status === 'rejected');
	if (!found.length && failed) throw failed.reason;
	return found;
}

export async function download(url) {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`Download failed (${res.status})`);
	return res.arrayBuffer();
}

export const isImage = (name) => /\.(png|jpe?g)$/i.test(name);
