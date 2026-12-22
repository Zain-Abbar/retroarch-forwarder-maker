export async function* installNsp(blob){ globalThis.NSPS.push(new Uint8Array(await blob.arrayBuffer())); yield {type:'end',name:'stub'}; }
