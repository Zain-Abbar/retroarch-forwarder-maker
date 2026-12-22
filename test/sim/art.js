import { Button as B } from '@nx.js/constants';
let t=0; const step=async()=>tick(t+=20);
const tap=async b=>{PAD.add(b);await step();PAD.delete(b);await step();};
const wait=async()=>{for(let i=0;i<6;i++) await step();};
const show=l=>console.log('--- '+l+'\n'+SHOT.join('\n'));
const icon=Switch.readFileSync('romfs:/../icon.jpg');
Switch.writeFileSync('sdmc:/switch/shortcut-maker/steamgriddb.txt','dummy');
globalThis.fetch=async url=>({ok:true,status:200,arrayBuffer:async()=>icon,json:async()=>({data:
 url.includes('/search/')?[{id:1,name:'Test Game'}]:url.includes('/grids/')?[{url:'u',thumb:'t'}]:[]})});
globalThis.Image=class{set src(v){setTimeout(()=>this.onload(),1)}};
await import('../../src/main.js'); await wait();
await tap(B.ZR); show('art');
await tap(B.A); await wait(); show('matches');
await tap(B.A); await wait(); show('pictures');
await tap(B.A); await wait(); show('list');
await tap(B.R); show('confirm');
await tap(B.X); for(let i=0;i<100&&!SHOT.some(s=>s.startsWith('Created'));i++) await step(); show('done');
process.exit(0);
