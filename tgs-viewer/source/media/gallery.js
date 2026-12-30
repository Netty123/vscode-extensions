const api=acquireVsCodeApi(),$=x=>document.getElementById(x)
let rev,items=[],selected=new Set(),playing=false,compare=false
function clear(){for(const t of items)t.anim?.destroy();items=[];$('cards').replaceChildren();selected.clear();playing=false}
const send=m=>api.postMessage({...m,rev})
function filter(){
 const q=$('query').value.toLowerCase(),sort=$('sort').value
 const list=items.filter(t=>t.name.toLowerCase().includes(q)&&(!$('kind').value||t.kind===$('kind').value))
 list.sort((a,b)=>sort==='size'?b.size-a.size:a.name.localeCompare(b.name,'ru',{numeric:true}))
 items.forEach(t=>t.card.hidden=!list.includes(t))
 list.forEach((t,i)=>t.card.style.order=compare?t.i:i)
 $('total').textContent=list.length+' / '+items.length
 $('pair').disabled=selected.size!==2
}
function run(t,on){if(t.anim&&t.kind==='motion'){if(on)t.anim.play();else t.anim.goToAndStop(0,true)}}
function request(i){if(i<items.length)send({i})}
window.onmessage=({data:m})=>{
 if(m.items){
 clear();rev=m.rev;compare=m.compare; $('run').textContent=compare?'▶ Старт':'▶ Все'
 $('title').textContent=compare?'Сравнение':m.title||'Миниатюры'
 $('tools').hidden=!!compare;$('folder').hidden=!!compare
 document.body.classList.toggle('pair',!!compare)
 $('scale').value=compare?260:m.side?76:134;$('scale').oninput()
 items=m.items.map((name,i)=>{
  const card=document.createElement('article')
  card.innerHTML='<input type="checkbox" aria-label="Выбрать для сравнения"><div></div><b></b><small>…</small>'
  const [box,art,label,meta]=card.children,t={card,art,meta,name,i,size:0}
  box.hidden=!!compare;label.textContent=name;card.title=name
  box.onchange=()=>{if(box.checked&&selected.size>=2){box.checked=false;return}box.checked?selected.add(i):selected.delete(i);filter()}
  art.onclick=()=>send({i,open:true});label.onclick=art.onclick
  card.onmouseenter=()=>{if(!compare&&!playing)run(t,true)}
  card.onmouseleave=()=>{if(!compare&&!playing)run(t,false)}
  $('cards').append(card);return t
 })
 $('empty').hidden=!!items.length;filter();request(0);return
 }
 if(m.rev!==rev)return
 const t=items[m.i]
 if(!t)return
 try{
  if(m.error)throw Error(m.error)
  const d=m.data,n=d.op-d.ip
  t.size=m.size;t.kind=n>1?'motion':'still'
  t.meta.textContent=(n>1?'▶ '+ +(n/d.fr).toFixed(2)+' с':'Статичный')+' · '+(m.size/1024).toFixed(1)+' КБ'
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=compare?512:192
  t.art.append(canvas)
  t.anim=canvasPlayer.loadAnimation({renderer:'canvas',rendererSettings:{context:canvas.getContext('2d'),clearCanvas:true,dpr:1},animationData:d,autoplay:false,loop:true})
  if(playing)run(t,true)
 }catch(e){t.meta.textContent=e.message}
 request(m.i+1);if(m.i===items.length-1)filter()
}
$('folder').onclick=()=>api.postMessage('folder')
$('pair').onclick=()=>send({compare:[...selected]})
$('query').oninput=$('sort').onchange=$('kind').onchange=filter
$('bg').onchange=e=>{$('cards').classList.remove('dark','light','grid');$('cards').classList.add(e.target.value)}
$('scale').oninput=()=>document.body.style.setProperty('--tile',$('scale').value+'px')
$('compact').onclick=()=>$('cards').classList.toggle('compact')
$('run').onclick=()=>{playing=!playing;items.forEach(t=>run(t,playing));$('run').textContent=playing?'■ Стоп':compare?'▶ Старт':'▶ Все'}
api.postMessage('ready')