// Whisper fonctionne dans un worker pour ne pas bloquer l'interface.
import {pipeline,env} from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/transformers.min.js';
env.allowLocalModels=false;env.useBrowserCache=true;
let pipe=null;
let queue=Promise.resolve();
self.onmessage=({data:m})=>{queue=queue.then(()=>handle(m))};
async function handle(m){try{if(m.type==='load'){pipe=null;pipe=await pipeline('automatic-speech-recognition',`onnx-community/whisper-${m.model}`,{device:'wasm',dtype:'q8',progress_callback:p=>self.postMessage({type:'progress',progress:p.progress||0,file:p.file||p.status})});self.postMessage({type:'ready'})}else if(m.type==='transcribe'){if(!pipe)throw Error('Modèle non chargé');const result=await pipe(m.samples,{language:'french',task:'transcribe',chunk_length_s:30,stride_length_s:5});self.postMessage({type:'result',text:result.text})}}catch(e){self.postMessage({type:'error',message:String(e.message||e)})}}
