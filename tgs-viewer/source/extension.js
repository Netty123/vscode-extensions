const vscode=require('vscode'), fs=require('node:fs'), path=require('node:path')
const {decode}=require('./reader')
exports.activate=context=>{
  const root=vscode.Uri.joinPath(context.extensionUri,'media')
  const lib=require('./library')(context,root)
  const template=fs.readFileSync(path.join(__dirname,'media','view.html'),'utf8')
  const loopEnabled=()=>vscode.workspace.getConfiguration('tgsViewer').get('loop',false)
  const provider={
    openCustomDocument(uri){return {uri,dispose(){}}},
    resolveCustomEditor(doc,panel){
      const w=panel.webview,uri=doc.uri
      w.options={enableScripts:true,localResourceRoots:[root]}
      let hash
      const updates=lib.events.event(h=>{if(h===hash)w.postMessage({id:lib.lookup(h)})})
      let timer,disposed=false,revision=0
      async function refresh(){
        const current=++revision
        let msg
        try{
          const info=await vscode.workspace.fs.stat(uri)
          if(info.size>8388608)throw Error('Размер файла превышает 8 МБ.')
          const bytes=await vscode.workspace.fs.readFile(uri)
          msg={...decode(bytes,uri.path),name:path.posix.basename(uri.path)}
          if(current!==revision)return
          hash=lib.digest(msg.type==='TGS'?require('node:zlib').gunzipSync(bytes):bytes)
          msg.id=lib.lookup(hash)
        }catch(e){msg={error:e.code?'Не удалось прочитать файл. Проверьте путь и права доступа.':e.message}}
        if(!disposed && current===revision)await w.postMessage({...msg,loop:loopEnabled()})
      }
      const sendLoop=()=>w.postMessage({loop:loopEnabled()})
      const settings=vscode.workspace.onDidChangeConfiguration(e=>{
        if(e.affectsConfiguration('tgsViewer.loop'))sendLoop()
      })
      const sub=w.onDidReceiveMessage(async m=>{
        if(m==='ready'||m==='reload')return refresh()
        if(m?.type==='compare'){
          const picked=await vscode.window.showOpenDialog({canSelectMany:false,filters:{Lottie:['tgs','json']}})
          if(picked?.length)await vscode.commands.executeCommand('tgsViewer.compare',uri,[uri,picked[0]])
          return
        }
        try{await lib.actions(m,uri,hash)}catch(e){vscode.window.showErrorMessage(e.message)}
        if(m?.type==='loop' && typeof m.value==='boolean'){
          try{
            await vscode.workspace.getConfiguration('tgsViewer').update('loop',m.value,vscode.ConfigurationTarget.Global)
          }catch{
            vscode.window.showErrorMessage('Не удалось сохранить настройку повтора TGS Viewer.')
          }
          if(!disposed)sendLoop()
        }
      })
      const schedule=()=>{clearTimeout(timer);timer=setTimeout(refresh,200)}
      const watcher=vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.joinPath(uri,'..'),'*'))
      const changed=u=>{if(u.toString()===uri.toString())schedule()}
      watcher.onDidChange(changed);watcher.onDidCreate(changed);watcher.onDidDelete(changed)
      panel.onDidDispose(()=>{disposed=true;clearTimeout(timer);watcher.dispose();updates.dispose();settings.dispose();sub.dispose()})
      w.html=template.replaceAll('@CSP@',w.cspSource).replace(/@file:([\w.-]+)@/g,(_,n)=>w.asWebviewUri(vscode.Uri.joinPath(root,n)).toString())
    }
  }
  for(const type of ['tgsViewer.telegram','tgsViewer.json'])context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(type,provider,{supportsMultipleEditorsPerDocument:true}))
  context.subscriptions.push(vscode.commands.registerCommand('tgsViewer.open',async u=>{
    let uri=u instanceof vscode.Uri?u:vscode.window.activeTextEditor?.document.uri
    if(!uri||!/\.(json|tgs)$/i.test(uri.path))uri=(await vscode.window.showOpenDialog({canSelectMany:false,filters:{'TGS / Lottie':['tgs','json']}}))?.[0]
    if(uri)return vscode.commands.executeCommand('vscode.openWith',uri,/\.json$/i.test(uri.path)?'tgsViewer.json':'tgsViewer.telegram')
  }))
}
