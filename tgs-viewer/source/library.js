const vscode=require('vscode'),fs=require('fs'),path=require('path')
const {decode}=require('./reader')
const {window:win,workspace:ws,commands:cmd,Uri}=vscode
const valid=id=>typeof id==='string'&&/^[1-9]\d{0,19}$/.test(id)
function library(context,root){
 const file=Uri.joinPath(context.globalStorageUri,'telegram-ids.json')
 let ids={}
 try{ids=JSON.parse(fs.readFileSync(file.fsPath,'utf8'))}catch{}
 const events=new vscode.EventEmitter()
 const lookup=h=>context.globalState.get('id:'+h,ids[h]||'')
 const digest=data=>require('crypto').createHash('sha256').update(data).digest('hex')
 async function actions(m,uri,h){
   if(m?.type==='id'&&h){
     const old=lookup(h)
     if(m.copy&&valid(old)){
       await vscode.env.clipboard.writeText(old)
       win.setStatusBarMessage('Telegram ID скопирован',1800)
       return
     }
     const id=await win.showInputBox({title:'Telegram ID эмодзи',value:old,prompt:'Оставьте пустым, чтобы убрать привязку',validateInput:s=>!s||valid(s.trim())?null:'Введите числовой ID'})
     if(id!==undefined){await context.globalState.update('id:'+h,id.trim());events.fire(h)}
   }
   if(m?.type==='export'&&['png','webp','gif','svg'].includes(m.ext)&&typeof m.bytes==='string'){
     const ext=m.ext,base=path.posix.basename(uri.path).replace(/\.[^.]+$/,'')
     const target=await win.showSaveDialog({defaultUri:Uri.joinPath(uri,'..',base+'.'+ext),filters:{[ext.toUpperCase()]:[ext]}})
     if(!target)return
     if(!target.path.toLowerCase().endsWith('.'+ext))return win.showErrorMessage('Нужно расширение .'+ext)
     await ws.fs.writeFile(target,Buffer.from(m.bytes,'base64'))
     win.showInformationMessage('Сохранено — '+path.posix.basename(target.path))
   }
 }
 const join=Uri.joinPath.bind(Uri)
 const html=fs.readFileSync(path.join(__dirname,'media','gallery.html'),'utf8')
 let folder=ws.workspaceFolders?.[0]?.uri,sidebar
 function attach(panel,dir,files,side=false){
   const w=panel.webview
   w.options={enableScripts:true,localResourceRoots:[root]}
   let list=[],watch,timer,rev=0,dead=false
   const post=m=>!dead&&w.postMessage(m)
   async function load(next=dir){
    dir=next
    const n=++rev
    watch?.dispose()
    try{
     let entries=files
     if(!files){
       if(!dir)return post({items:[],side})
       const all=await ws.fs.readDirectory(dir)
       if(n!==rev||dead)return
       entries=all.filter(([name,t])=>t===1&&/\.tgs$/i.test(name)).map(([name])=>join(dir,name))
       watch=ws.createFileSystemWatcher(new vscode.RelativePattern(dir,'*'))
       function update(){clearTimeout(timer);timer=setTimeout(()=>load(),300)}
       watch.onDidChange(update);watch.onDidCreate(update);watch.onDidDelete(update)
     }
     list=entries
     post({items:list.map(u=>path.posix.basename(u.path)),side,compare:!!files,rev:n,title:dir&&path.posix.basename(dir.path)})
    }catch{post({items:[],side,title:'Папка недоступна'})}
   }
   if(side)sidebar=load
   w.onDidReceiveMessage(async m=>{
    if(m==='ready')return load()
    if(m==='folder'){
     const picked=await choose()
     if(picked){folder=picked;load(folder)}
     return
    }
    if(m.rev!==rev)return
    const u=list[m.i]
    if(m.compare)return compare(m.compare.map(i=>list[i]).filter(Boolean))
    if(!u)return
    if(m.open)return cmd.executeCommand('tgsViewer.open',u)
    try{
     if((await ws.fs.stat(u)).size>8388608)throw Error('Файл больше 8 МБ')
     const a=decode(await ws.fs.readFile(u),u.path)
     if(m.rev===rev)post({...a,i:m.i,rev})
    }catch(e){post({error:e.message,i:m.i,rev:m.rev})}
   })
   panel.onDidDispose(()=>{dead=true;watch?.dispose();clearTimeout(timer);if(side)sidebar=null})
   w.html=html.replaceAll('@CSP@',w.cspSource).replace(/@file:([\w.-]+)@/g,(_,n)=>w.asWebviewUri(join(root,n)).toString())
 }
 const choose=async()=> (await win.showOpenDialog({canSelectFiles:false,canSelectFolders:true,defaultUri:folder}))?.[0]
 const panel=name=>win.createWebviewPanel('tgsViewer.collection',name,vscode.ViewColumn.Active,{enableScripts:true,retainContextWhenHidden:true})
 async function compare(files){
  if(files?.length!==2)files=await win.showOpenDialog({title:'Выберите два файла',canSelectMany:true,filters:{Lottie:['tgs','json']}})
  if(!files)return
  if(files.length!==2)return win.showWarningMessage('Выберите два файла для сравнения.')
  attach(panel('Сравнение'),null,files)
 }
 context.subscriptions.push(events,cmd.registerCommand('tgsViewer.gallery',async u=>{
   const dir=u||await choose()
   if(dir){folder=dir;sidebar?.(dir);attach(panel('Галерея'),dir)}
 }),cmd.registerCommand('tgsViewer.compare',(u,files)=>compare(files)),
 win.registerWebviewViewProvider('tgsViewer.thumbs',{resolveWebviewView:v=>attach(v,folder,null,true)}))
 return {actions,lookup,digest,events}
}
module.exports=library