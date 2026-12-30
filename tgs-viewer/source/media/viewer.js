'use strict'
const api=acquireVsCodeApi(), $=id=>document.getElementById(id)
const state={bg:'dark',color:'#387fc0',speed:'1',zoom:1,...api.getState()}
delete state.loop
let loop=false
const save=()=>api.setState(state)
let anim=null,count=0,w=512,h=512,dx=0,dy=0,drag=null,ended=false
function background(bg){
 state.bg=bg
 $('stage').className=bg; $('sample').className=bg; $('sample').style.background=bg==='custom'?state.color:''
 $('stage').style.background=bg==='custom'?state.color:''
 document.querySelectorAll('.sw').forEach(el=>el.setAttribute('aria-pressed',el.dataset.bg===bg))
 $('custom').classList.toggle('active',bg==='custom')
 save()
}
$('custom').value=state.color
$('custom').oninput=e=>{state.color=e.target.value;background('custom')}
$('custom').onclick=()=>background('custom')
document.querySelectorAll('.sw').forEach(el=>el.onclick=()=>background(el.dataset.bg))
background(state.bg)
function layout(){
 const box=$('stage'),a=box.clientWidth,b=box.clientHeight,s=.94*Math.min(a/w,b/h)*state.zoom
 const limit=(v,m)=>Math.min(Math.max(0,m),Math.max(-Math.max(0,m),v))
 dx=limit(dx,(w*s-a)/2);dy=limit(dy,(h*s-b)/2)
 Object.assign($('art').style,{width:w*s+'px',height:h*s+'px',left:((a-w*s)/2+dx)+'px',top:((b-h*s)/2+dy)+'px'})
 $('fit').textContent=Math.round(state.zoom*100)+'%'
 box.style.cursor=state.zoom>1?'grab':'default'
 $('minus').disabled=state.zoom<=.25;$('plus').disabled=state.zoom>=8
}
function zoom(f){
 state.zoom=f?Math.max(.25,Math.min(8,state.zoom*f)):1
 if(!f)dx=dy=0
 layout();save()
}
new ResizeObserver(layout).observe($('stage'))
$('stage').onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?1.2:1/1.2)}
$('stage').onpointerdown=e=>{drag=[e.clientX-dx,e.clientY-dy];e.currentTarget.setPointerCapture(e.pointerId)}
$('stage').onpointermove=e=>{if(drag){dx=e.clientX-drag[0];dy=e.clientY-drag[1];layout()}}
$('stage').onlostpointercapture=()=>drag=null
$('stage').ondblclick=()=>zoom(0)
$('plus').onclick=()=>zoom(1.25);$('minus').onclick=()=>zoom(.8);$('fit').onclick=()=>zoom(0)
$('refresh').onclick=()=>api.postMessage('reload')
$('speed').value=state.speed
$('speed').onchange=e=>{state.speed=e.target.value;anim?.setSpeed(+state.speed);save()}
function setLoop(value){
 loop=value
 $('loop').setAttribute('aria-pressed',String(loop))
 if(anim)anim.loop=loop
}
$('loop').onclick=()=>{
 setLoop(!loop)
 api.postMessage({type:'loop',value:loop})
}
setLoop(false)
const current=()=>Math.min(count-1,Math.max(0,Math.floor(anim?.currentFrame||0)))
function sync(){
 if(!anim)return
 $('scrub').value=current()
 $('frame').textContent=(current()+1)+' / '+count
 $('play').textContent=anim.isPaused?'▶':'Ⅱ'
}
function seek(n){if(anim&&count>1){ended=false;anim.goToAndStop(Math.max(0,Math.min(count-1,n)),true);sync()}}
function play(restart=false){
 if(!anim||count<2)return
 if(restart||ended){seek(0);anim.play()}else anim.togglePause()
 sync()
}
$('play').onclick=()=>play()
$('restart').onclick=()=>play(true)
$('prev').onclick=()=>seek(current()-1)
$('next').onclick=()=>seek(current()+1)
$('scrub').oninput=e=>seek(+e.target.value)
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||e.target.matches('select,input[type=color],input[type=text]'))return
 let action={' ':()=>play(),ArrowLeft:() =>seek(current()-1),ArrowRight:()=>seek(current()+1),Home:()=>play(true),l:()=>$('loop').click(),r:()=>$('refresh').click(),'0':()=>zoom(0),'+':()=>zoom(1.25),'-':()=>zoom(.8)}[e.key]
 if(action){e.preventDefault();action()}
})
function reset(){cleanMirrors();source=null;showMode()
 if(anim){anim.destroy();anim=null}
 $('art').replaceChildren();$('info').replaceChildren();$('player').hidden=true
}
function fail(msg){reset();$('note').hidden=false;$('note').textContent=msg}
window.addEventListener('message',e=>{
 if(typeof e.data?.loop==='boolean')setLoop(e.data.loop)
 const {error,data,size,type,name}=e.data||{}
 if(typeof e.data?.id==='string')showID(e.data.id)
 if(error){showID('');fail(error);return}
 if(!data)return
 reset();source=structuredClone(e.data);ended=false;dx=dy=0
 $('name').textContent=name;$('name').title=name;$('format').textContent=type
 count=Math.max(1,Math.floor(data.op-data.ip));w=data.w;h=data.h
 $('player').hidden=count===1
 $('scrub').max=count-1
 const metrics=[w+' × '+h,(size/1024).toFixed(1)+' КБ',count===1?'Статичный':'Кадров: '+count,data.fr+' FPS',count===1?'1 кадр':+(count/data.fr).toFixed(3)+' с']
 for(const value of metrics){const span=document.createElement('span');span.textContent=value;$('info').append(span)}
 $('note').hidden=true;layout()
 try{
 anim=lottie.loadAnimation({container:$('art'),renderer:'svg',loop,autoplay:false,animationData:data,rendererSettings:{progressiveLoad:false}})
 anim.setSpeed(+state.speed)
 anim.addEventListener('enterFrame',sync)
 anim.addEventListener('complete',()=>{ended=true;sync()})
 anim.addEventListener('data_failed',()=>fail('Не удалось загрузить анимацию.'))
 anim.addEventListener('error',()=>fail('Не удалось отрисовать анимацию.'))
 anim.goToAndStop(0,true)
 anim.addEventListener('drawnFrame',()=>mirrors.forEach(a=>a.goToAndStop(current(),true)))
 showMode()
 sync()
 }catch{fail('Не удалось отрисовать файл. Проверьте совместимость с Lottie SVG.')}
})

let source,mode='art',mirrors=[]
function showID(id){
 const button=$('editID')
 button.textContent=id?'ID '+id:'Задать ID'
 button.title=id?'Нажмите, чтобы скопировать. Правой кнопкой — изменить ID':'Задать ID'
 button.onclick=()=>api.postMessage({type:'id',copy:!!id})
 button.oncontextmenu=e=>{e.preventDefault();api.postMessage({type:'id'})}
}
$('compare').onclick=()=>api.postMessage({type:'compare'})
function checks(box){
 const d=source.data,node=document.createElement('div')
 node.id='checks'
 function row(ok,title){
  const line=document.createElement('div')
  line.className=ok?'ok':'warn';line.textContent=(ok?'✓ ':'⚠ ')+title;node.append(line)
 }
 row(source.type==='TGS','Формат TGS')
 row(d.w===512&&d.h===512,'Холст 512 × 512')
 row(source.size<=65536,'Размер до 64 КБ')
 row((d.op-d.ip)/d.fr<=3,'Длительность до 3 секунд')
 row(d.fr===60,'Частота 60 FPS')
 const layers=[...d.layers,...(d.assets||[]).flatMap(a=>a.layers||[])]
 const unsupported=layers.some(l=>l.ddd||l.hasMask||l.masksProperties?.length||l.ef?.length||[1,2,5].includes(l.ty)||l.sr&&l.sr!==1)
 row(!unsupported,'Без масок, эффектов, текста, 3D и растровых слоёв')
 box.append(node)
}
function cleanMirrors(){for(const a of mirrors)a.destroy();mirrors=[]}
function showMode(){
 cleanMirrors()
 const box=$('examples');box.replaceChildren()
 const preview=mode!=='art'&&!!source
 $('stage').hidden=!preview?false:true;$('sample').hidden=!preview
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',mode===b.dataset.mode))
 if(!preview){layout();return}
 if(mode==='checks')return checks(box)
 for(const n of [16,20,32,64,128]){
  const el=document.createElement('figure'),icon=document.createElement('div'),label=document.createElement('figcaption')
  icon.style.cssText='width:'+n+'px;height:'+n+'px;margin:auto;flex:none'
  label.textContent=n+' px'
  el.append(icon,label);box.append(el)
  const a=canvasPlayer.loadAnimation({container:icon,renderer:'canvas',animationData:structuredClone(source.data),autoplay:false,loop:false})
  a.goToAndStop(current(),true);mirrors.push(a)
 }
}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;showMode()})
async function encode(ext){
 if(ext==='svg'){
  const svg=$('art').querySelector('svg').cloneNode(true)
  svg.removeAttribute('style');svg.setAttribute('width',w);svg.setAttribute('height',h)
  return new Blob([new XMLSerializer().serializeToString(svg)])
 }
 if(w*h>4194304||Math.max(w,h)>4096)throw Error('Слишком большой холст')
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 const player=canvasPlayer.loadAnimation({renderer:'canvas',animationData:structuredClone(source.data),autoplay:false,loop:false,rendererSettings:{context:ctx,clearCanvas:true,dpr:1}})
 try{
  if(ext!=='gif'){
   player.goToAndStop(current(),true)
   return await new Promise(resolve=>canvas.toBlob(resolve,'image/'+ext,.97))
  }
  const gif=gifenc.GIFEncoder(),fps=source.data.fr,frames=count
  if(frames>360||w*h*frames>100000000)throw Error('Слишком много кадров для GIF')
  for(let i=0;i<frames;i++){
   player.goToAndStop(i,true)
   const pixels=ctx.getImageData(0,0,w,h).data
   const palette=gifenc.quantize(pixels,256,{format:'rgba4444',oneBitAlpha:true})
   const index=gifenc.applyPalette(pixels,palette,'rgba4444')
   const transparentIndex=palette.findIndex(c=>c[3]===0)
   gif.writeFrame(index,w,h,{palette,transparent:transparentIndex>=0,transparentIndex:Math.max(0,transparentIndex),dispose:2,delay:10*(Math.round((i+1)*100/fps)-Math.round(i*100/fps))})
   if(i%4===0){$('status').textContent=(i+1)+' / '+frames;await new Promise(r=>setTimeout(r,0))}
  }
  gif.finish();return new Blob([gif.bytes()])
 }finally{player.destroy()}
}
$('save').onclick=async()=>{
 if(!anim)return
 $('save').disabled=true
 const ext=$('ext').value.toLowerCase(),before=source
 try{
  const blob=await encode(ext)
  if(before!==source)throw Error('Файл изменился')
  const bytes=new Uint8Array(await blob.arrayBuffer())
  let raw=''
  for(let j=0;j<bytes.length;j+=32768)raw+=String.fromCharCode(...bytes.subarray(j,j+32768))
  api.postMessage({type:'export',ext,bytes:btoa(raw)})
  $('status').textContent=''
 }catch(e){$('status').textContent=e.message}
 finally{$('save').disabled=false}
}
api.postMessage('ready')
