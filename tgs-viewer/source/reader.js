const {gunzipSync}=require('node:zlib')
exports.decode=(bytes,file)=>{
  const tgs=/\.tgs$/i.test(file)
  let data
  try{
    const raw=tgs?gunzipSync(bytes,{maxOutputLength:16*1024*1024}):Buffer.from(bytes)
    data=JSON.parse(raw.toString('utf8').replace(/^\uFEFF/,''))
  }catch{throw Error(tgs?'Не удалось распаковать TGS. Проверьте формат и размер файла.':'Не удалось прочитать JSON.')}
  if(!data||!Array.isArray(data.layers)||![data.w,data.h,data.fr,data.ip,data.op].every(Number.isFinite)||data.w<=0||data.h<=0||data.fr<=0||data.op<=data.ip)throw Error('Это не анимация Lottie или отсутствуют параметры холста и кадров.')
  if(data.segments?.length||data.assets?.some(a=>a.p)||data.fonts?.list?.some(f=>f.fPath))throw Error('Поддерживается векторная графика без подключаемых изображений, шрифтов и сегментов.')
  return {data,size:bytes.byteLength,type:tgs?'TGS':'Lottie JSON'}
}
