let t=0; const step=async()=>tick(t+=20);
const wait=async()=>{for(let i=0;i<6;i++) await step();};
const tap=async(x,y)=>{const e={changedTouches:[{clientX:x,clientY:y}]};TOUCH.touchstart(e);TOUCH.touchend(e);await wait();};
const show=l=>console.log('--- '+l+'\n'+SHOT.filter(s=>s.length>1).join(' | '));
await import('../../src/main.js'); await wait();
await tap(100,100); show('tapped row');
const at=(label)=>{ // footer position, same sizing as the app
 let x=30; for(const s of SHOT.filter(s=>/^(A|B|X|Y|ZR|R|L|-|\+) /.test(s))){const w=s.length*9+24; if(s===label) return x+w/2; x+=w+8;} throw new Error('no '+label);};
await tap(at('R review'),690); show('confirm');
await tap(at('X install'),690); for(let i=0;i<100&&!SHOT.some(s=>s.startsWith('Created'));i++) await step(); show('done');
process.exit(0);
