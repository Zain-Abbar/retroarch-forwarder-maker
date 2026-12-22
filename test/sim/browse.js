import { Button as B } from '@nx.js/constants';
let t=0; const step=async()=>tick(t+=20);
const tap=async b=>{PAD.add(b);await step();PAD.delete(b);await step();};
const show=l=>console.log('--- '+l+'\n'+SHOT.join('\n'));
await import('../../src/main.js');
for(let i=0;i<5;i++) await step();
await tap(B.L); show('browse root');
await tap(B.A); show('opened'); await tap(B.Y); for(let i=0;i<6;i++) await step(); show('after use');
process.exit(0);
