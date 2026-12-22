import fs from 'node:fs';
const P=process.cwd()+'/';
const files={'sdmc:/switch/prod.keys':Buffer.from('header_key = '+'11'.repeat(32)+'\nkey_area_key_application_00 = '+'22'.repeat(16)+'\n'),
 'sdmc:/roms/gba/Test Game (USA).gba':Buffer.from('x'),'sdmc:/retroarch/cores/mgba_libretro_libnx.nro':Buffer.from('x')};
const dirs={'sdmc:/':['roms'],'sdmc:/roms/':['gba'],'sdmc:/roms/gba/':['Test Game (USA).gba'],'sdmc:/retroarch/cores/':['mgba_libretro_libnx.nro']};
const ab=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
globalThis.NSPS=[]; globalThis.SHOT=[]; globalThis.PAD=new Set();
let q=[];
globalThis.requestAnimationFrame=f=>q.push(f);
globalThis.tick=async t=>{const c=q;q=[];SHOT.length=0;c.forEach(f=>f(t));await new Promise(r=>setTimeout(r,30));};
globalThis.addEventListener=()=>{};
globalThis.TOUCH={}; globalThis.screen={addEventListener:(k,f)=>{TOUCH[k]=f},getContext:()=>({fillRect(){},drawImage(){},fillText:s=>SHOT.push(s)})};
Object.defineProperty(globalThis,'navigator',{value:{getGamepads:()=>[{buttons:Array.from({length:20},(_,i)=>({pressed:PAD.has(i)}))}]}});
const icon=fs.readFileSync(P+'icon.jpg');
globalThis.Switch={appletType:()=>0,
 readDirSync:d=>dirs[d]??null,
 statSync:p=>dirs[p+'/']?{mode:16384}:files[p]?{mode:32768}:null,
 readFileSync:p=>{p=String(p); if(p.startsWith('romfs:/')) return ab(fs.readFileSync(P+'romfs/'+p.slice(7))); return files[p]?ab(files[p]):null;},
 writeFileSync:(p,d)=>{files[String(p)]=Buffer.from(d)}, mkdirSync(){},
 Application:class{constructor(){this.icon=ab(icon)}},
 Service:class{}};
globalThis.window=globalThis;
