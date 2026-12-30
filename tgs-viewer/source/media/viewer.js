'use strict'
const api=acquireVsCodeApi(), $=id=>document.getElementById(id)
const state={bg:'dark',color:'#387fc0',speed:'1',zoom:1,...api.getState()}
delete state.loop
let loop=false
const save=()=>api.setState(state)
let anim=null,count=0,w=512,h=512,dx=0,dy=0,drag=null,ended=false
function background(bg){
 state.bg=bg
 $('stage').className=bg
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
 if(e.ctrlKey||e.altKey||e.metaKey||e.target.matches('select,input[type=color]'))return
 let action={' ':()=>play(),ArrowLeft:() =>seek(current()-1),ArrowRight:()=>seek(current()+1),Home:()=>play(true),l:()=>$('loop').click(),r:()=>$('refresh').click(),'0':()=>zoom(0),'+':()=>zoom(1.25),'-':()=>zoom(.8)}[e.key]
 if(action){e.preventDefault();action()}
})
function reset(){
 if(anim){anim.destroy();anim=null}
 $('art').replaceChildren();$('info').replaceChildren();$('player').hidden=true
}
function fail(msg){reset();$('note').hidden=false;$('note').textContent=msg}
window.addEventListener('message',e=>{
 if(typeof e.data?.loop==='boolean')setLoop(e.data.loop)
 const {error,data,size,type,name}=e.data||{}
 if(error){fail(error);return}
 if(!data)return
 reset();ended=false;dx=dy=0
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
 sync()
 }catch{fail('Не удалось отрисовать файл. Проверьте совместимость с Lottie SVG.')}
})
api.postMessage('ready')
