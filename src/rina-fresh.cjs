'use strict'
const rooms = new Map()
const room = (self,id) => {
  const key = self+'/'+id
  if(!rooms.has(key)) rooms.set(key,{})
  return rooms.get(key)
}
const pieces = s => new Set(s.toLowerCase().match(/[a-z0-9]{3,}|[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}]{2,}/gu)?.flatMap(x=>/^[a-z0-9]/.test(x)?[x]:Array.from(x.slice(1),(_,i)=>x.slice(i,i+2)))||[])
exports.observe=(m,id,yes,reason,txt,tags,shift,now)=>{
  if(m.platform!=='qq'||m.channel.type===1||m.user?.id===m.selfId) return
  const r=room(m.selfId,m.channel.id)
  const direct=['mention','quote','name'].includes(reason)
  if(!id){
    if(yes) r.pending={at:now,direct,tags,words:pieces(txt),recent:[],images:m.elements.some(e=>['img','image'].includes(e.type))}
    else delete r.pending
    return
  }
  const t=r.active?.id===id?r.active:r.pending
  if(!t) return
  if(direct){t.joined=true;return}
  if(t.direct||!txt||/^(哈哈*|草+|[?!。？！，.]+|嗯+|确实|好|ok|收到|谢谢|笑死)$/i.test(txt))return
  const related=tags.some(x=>t.tags.includes(x))||[...pieces(txt)].some(w=>t.words.has(w))
  t.recent.push({related,shift:!related&&shift,other:!related&&tags.length>0,chars:txt.length})
  if(t.recent.length>8)t.recent.shift()
}
function expired(t,age){
  if(t.direct||age<30000)return false
  const a=t.recent
  const last=a.slice(-3)
  if(!last.length||last.some(x=>x.related))return false
  if(last.some(x=>x.shift)&&last.length>=2)return true
  if(age>=60000&&last.filter(x=>x.other).length>=2&&t.tags.length)return true
  return age>=(t.images?120000:90000)&&a.length>=6&&!a.slice(-5).some(x=>x.related)&&a.slice(-5).filter(x=>x.chars>=4).length>=3
}
exports.guard=(scope,logger,clock=Date.now)=>{
  const r=room(scope.selfId,scope.channelId)
  return {
    begin(id){
      if(r.active?.id!==id){
        r.active=r.pending?{...r.pending,id}:undefined
        delete r.pending
      }else if(r.active.joined){
        r.active.direct=true
        r.active.joined=false
        r.active.blocked=false
      }
    },
    beforeToolCall(decision,call){
      const t=r.active
      if(!t||decision.type==='block'||!(call.toolName==='send_message'||(t.joined&&call.toolName==='finish')))return decision
      const age=clock()-t.at
      if(!t.joined&&!t.blocked&&!expired(t,age))return decision
      if(!t.blocked)logger.info(t.joined?'rina_reply.recheck':'rina_reply.stale',{ageMs:age,recent:t.recent.length})
      t.blocked=true
      return {type:'block',reason:t.joined?'有新的直接提问，请结合最新消息再决定如何回复。':'话题已变化，跳过本次主动发言。'}
    },
    onStepFinish({turnId}){
      const t=r.active
      if(t?.id===turnId&&(t.blocked||t.joined))return {continue:!!t.joined}
    },
    onTurnFinish({turnId}){if(r.active?.id===turnId)delete r.active}
  }
}
