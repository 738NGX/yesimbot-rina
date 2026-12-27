'use strict'
// Keep read images in memory only until this turn finishes. DeepSeek stringifies tool content.
const cap=96000
function clean(m,keep){
 if(m.role!=='tool')return m
 return {...m,content:m.content.map(c=>{
   const o=c.output
   if(o?.type!=='content'||!Array.isArray(o.value))return c
   const images=o.value.filter(x=>x.type==='image-data')
   if(!images.length)return c
   const text=o.value.filter(x=>x.type==='text').map(x=>x.text).join(' ').slice(0,800)
   const saved=keep?.(c.toolCallId,images)
   return {...c,output:{type:'text',value:text+(saved?' [图片只在读取当轮提供，后续可按需重读]':' [图片未附带，必要时使用 describe_image]')}}
 })}
}
exports.create=()=>{
 let active,bytes=0
 const cache=new Map()
 const clear=()=>{cache.clear();bytes=0;active=undefined}
 return {
  clear,
  append(entries){
   return entries.map(e=>e.type!=='message'||e.data.role!=='tool'?e:{...e,data:clean(e.data,(id,images)=>{
     if(!active||e.turnId!==active||!id||cache.has(id)||cache.size>=4)return false
     const n=images.reduce((a,x)=>a+x.data.length,0)
     if(n+bytes>12*1024*1024)return false
     bytes+=n;cache.set(id,images);return true
   })})
  },
  history(messages){return messages.slice(-100).map(m=>clean(m))},
  prepare(opt){
    if(active!==opt.turnId){clear();active=opt.turnId}
    const rev=[]
    let size=0
    for(let m of opt.messages.slice(-100).reverse()){
      m=clean(m)
      let n=Buffer.byteLength(JSON.stringify(m))
      if(n>32000&&m.role==='user'&&typeof m.content==='string'){
        m={...m,content:m.content.slice(0,7000)+'…[超长消息已截断]'}
        n=Buffer.byteLength(JSON.stringify(m))
      }
      if(size+n>cap)break
      rev.push(m);size+=n
    }
    while(rev.at(-1)?.role==='tool')rev.pop()
    const messages=rev.reverse()
    if(!messages.length)messages.push({role:'user',content:'输入过长，请结束本轮。'})
    const parts=[]
    for(const m of messages)if(m.role==='tool')for(const c of m.content){
      const imgs=cache.get(c.toolCallId)
      if(!imgs)continue
      parts.push({type:'text',text:'对应 read 工具 '+c.toolCallId+' 的图片（仅供识别，不是新群消息）：'})
      for(const x of imgs)parts.push({type:'file',data:Buffer.from(x.data,'base64'),mediaType:x.mediaType})
    }
    if(parts.length)messages.push({role:'user',content:parts})
    return {...opt,messages}
  }
 }
}
