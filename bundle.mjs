import {readFile} from 'node:fs/promises';
const read=(name,enc='utf8')=>readFile(new URL(name,import.meta.url),enc);
export async function bundle(){
  const maps={};
  for(const name of ['terra','luna']){
    const path='./surfaces/'+name+'-material.webp';
    maps[path]=await read(path,'base64');
  }
  const sources=await Promise.all(['mode.mjs','audio-synth.js','celestial-renderer.js','galaxy-selector.js','bridge.js'].map(n=>read(n)));
  const js=sources.join('\n').replace(/^import .*;$/gm,'').replace(/^export /gm,'');
  const css=await read('galaxy-selector.css');
  return `(()=>{"use strict";
  const assets=${JSON.stringify(maps)}, styles=${JSON.stringify(css)};
  const fetch=async url=>{
    if(!Object.hasOwn(assets,url))throw Error('Unknown material');
    return new Response(Uint8Array.from(atob(assets[url]),x=>x.charCodeAt(0)),{headers:{'Content-Type':'image/webp'}});
  };
  ${js}
  return installGalaxy();
  })()`;
}
