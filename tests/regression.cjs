'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fresh = require('../src/rina-fresh.cjs')
const context = require('../src/rina-context.cjs')
const allow = {type:'allow'}
const send = {toolName:'send_message'}
function scenario(id, reason='ordinary', image=false) {
  let time = 0
  const scope = {selfId:'bot', channelId:id}
  const guard = fresh.guard(scope, {info(){}}, ()=>time)
  const msg = {platform:'qq',selfId:'bot',channel:{type:0,id},user:{id:'test'},elements:image?[{type:'img'}]:[]}
  fresh.observe(msg,null,true,reason,'演出时间',[0],false,0)
  guard.begin(id)
  return {
    guard,
    add(text, tags=[], shift=false, direct=false){
      fresh.observe(msg,id,direct,direct?'mention':'busy',text,tags,shift,time)
    },
    send(seconds){ time=seconds*1000;return guard.beforeToolCall(allow,send).type }
  }
}
test('同一话题与安静等待允许发言，明确转移则终止',()=>{
  const s=scenario('a')
  assert.equal(s.send(150),'allow')
  s.add('换个话题',[],true);s.add('明天交作业')
  assert.equal(s.send(160),'block')
  assert.deepEqual(s.guard.onStepFinish({turnId:'a'}),{continue:false})
  const b=scenario('b')
  b.add('换个话题',[],true);b.add('几点开票',[0])
  assert.equal(b.send(170),'allow')
})
for (const why of ['mention','quote','name']) test('保护直接回复 '+why,()=>{
  const s=scenario(why,why)
  s.add('换个话题',[],true);s.add('准备出门')
  assert.equal(s.send(180),'allow')
})
test('中途点名重新生成且不影响其他群',()=>{
  const s=scenario('join'),other=scenario('other')
  s.add('帮忙看看',[],false,true)
  assert.equal(s.send(30),'block')
  assert.equal(other.send(30),'allow')
  assert.deepEqual(s.guard.onStepFinish({turnId:'join'}),{continue:true})
  s.guard.begin('join')
  assert.equal(s.send(100),'allow')
})
test('连续无关消息下图片获得更长等待时间',()=>{
  const s=scenario('img','image',true)
  for(const line of ['一起吃饭','往哪边走','到地铁站','马上过来','我也要去','附近有店'])s.add(line)
  assert.equal(s.send(105),'allow')
  assert.equal(s.send(121),'block')
})
test('图像只在本轮作为多模态文件出现，旧工具记录兼容',()=>{
  const b=context.create()
  const data=Buffer.from('test bytes').toString('base64')
  const e={type:'message',turnId:'x',data:{role:'tool',content:['one','two'].map(toolCallId=>({
    toolCallId,toolName:'read',type:'tool-result',output:{type:'content',value:[{type:'image-data',mediaType:'image/jpeg',data}]}
  }))}}
  const call={role:'assistant',content:'read'}
  b.prepare({turnId:'x',messages:[call]})
  const [saved]=b.append([e])
  assert.ok(!JSON.stringify(saved).includes(data))
  const next=b.prepare({turnId:'x',messages:[call,saved.data]})
  assert.equal(next.messages.at(-1).content.filter(x=>x.type==='file').length,2)
  b.clear()
  const later=b.prepare({turnId:'y',messages:[call,e.data]})
  assert.equal(later.messages.length,2)
  assert.ok(!JSON.stringify(later).includes(data))
  assert.ok(JSON.stringify(e).includes(data))
})
test('历史数量和中文文本字节预算',()=>{
  const b=context.create()
  const m=Array.from({length:220},(_,i)=>({role:'user',content:'哈'.repeat(1500)+i}))
  assert.equal(b.history(m).length,100)
  const kept=b.prepare({turnId:'cap',messages:m}).messages
  assert.ok(kept.reduce((n,x)=>n+Buffer.byteLength(JSON.stringify(x)),0)<=96000)
  assert.deepEqual(kept.at(-1),m.at(-1))
})
