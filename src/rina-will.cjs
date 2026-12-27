'use strict'
const { Schema, h } = require('koishi')
exports.name = 'rina-will'
exports.inject = ['yesimbot']
exports.Config = Schema.object({
  interest: Schema.number().min(0).max(1).default(0.75).description('兴趣话题'),
  invitation: Schema.number().min(0).max(1).default(0.90).description('兴趣话题向全群征询'),
  ordinary: Schema.number().min(0).max(1).default(0.15).description('其他闲聊'),
  help: Schema.number().min(0).max(1).default(0.35).description('其他话题公开求助'),
  image: Schema.number().min(0).max(1).default(0.10).description('纯图片'),
  gap: Schema.number().min(0).default(40).description('主动接话最短间隔（秒）'),
  ordinaryGap: Schema.number().min(0).default(120).description('普通话题主动接话间隔（秒）'),
})
const music = /虹咲|虹团|水团|星团|莲团|蓮ノ空|莲之空|学园偶像|学园偶像祭|ラブライブ|lovelive|μ['’]s|aqours|liella|声优|声優|日音|日摇|j-?(?:pop|rock)|偶像|邦邦|邦多利|bangdream|バンドリ|mygo|mujica|roselia|ポピパ|少女乐队|刺团|トゲトゲ|结束乐队|結束バンド|孤独摇滚|乐队|应援灯|应援棒|应援色|打call|打歌|应援|看邦|看虹|抽票|票酱|主催者|发车音乐|少女歌剧|少女歌劇|少歌|偶活|偶像大师|乃木坂|櫻坂|欅坂|日向坂|akb48|伊藤美来|京吹|轻音少女|poppin.party|afterglow|蓮團|虹ヶ咲|广播剧|日专|同担|新歌|新专辑|翻唱|编曲|歌单|单曲|巡演|演唱会|对邦|安可曲|听歌|贝斯|吉他|(?:现地|抽选|先行抽|场贩|生放送)|(?:^|[^a-z])live(?:$|[^a-z]|house)/i
const hobby = /单片机|树莓派|arduino|esp32|焊板|焊台|焊锡|电路板|键帽|机械键盘|写代码|编程|写程序|调bug|打游戏|这个游戏|游戏机|开黑|联机|音游|steam|撸猫|小猫|猫猫|猫咪|我家猫|橘猫|布偶猫/i
// One short-lived anchor per channel. Only direct hits renew it.
// Follow-ups can borrow interest, but cannot keep it alive indefinitely.
const topics = [
  [music, /门票|票价|场次|前排|内场|外场|看台|座位|买票|开票|抢票|二开|抽中|这场|那场|演出|场地|舞台|现场|场馆|这首|那首|曲子|唱片|副歌|主唱|和声|编舞|周边|角色|配音|台词|嘉宾|歌手|乐手|限定盘|这个团|那个团|听过|好听/],
  [/打游戏|这个游戏|游戏机|开黑|联机|音游|steam/i, /抽卡|出货|卡池|领奖|国服|国际服|回坑|手柄|开服|入坑|队友|氪金|难度|谱面|掉帧|上分/],
  [/撸猫|小猫|猫猫|猫咪|我家猫|橘猫|布偶猫/, /毛色|罐头|猫砂|掉毛|品种|猫粮|爪子|绝育|尾巴/],
  [hobby, /电源|模块|驱动|芯片|接线|接口|报错|内存|版本|调试|延迟|键盘|电压|编译|显卡|电池/],
]
const changed = /换个话题|说点别的|扯远了|不说这个|话说回来|问个别的|晚饭|午饭|早饭|作业|考试|下班|上班|上课|睡觉|快递|房租|天气/
const continuation = /^(?:这[个场首种次]|那[个场首种次]|这么|那么|好像|感觉|之前|以前|现在|居然|所以|但是|其实|我也|我还|不至于|有没有|能不能|要不要|要是|有点|怎么|哪[个首天]|多少钱|几[点张]|还有|好贵|便宜|不便宜|再来|也太|想去|不去了|真的假的|对比|我以为|原来|比.+(?:强|好|贵|便宜|倍)|这也|那个|这个|要不|听说|至少|还不如|明明|太贵|不用|只能|应该|估计|确实有|直接|主要是)/
function topicWeight(room,txt,time) {
  const prev=room.topic
  const hit=topics.findIndex(([key])=>key.test(txt))
  // Additional clues may seed a topic without forcing a direct interest hit.
  const clue=/音乐会|演出|巡回|舞台剧|配音|二次元|同人展|演唱|打碟|声优活动|角色音|动画音乐|签售|偶像团体|粉丝见面会/.test(txt)?0:
    /手游|二游|电竞|抽卡|掌机|联动池|开服/.test(txt)?1:-1
  if(hit>=0 || clue>=0) {
    room.topic={hit:hit>=0?hit:clue,start:time,seen:time,age:0,misses:0}
    if(hit>=0) return 1
    return prev && prev.hit===clue && time-prev.seen<=45000 && time-prev.start<=120000 ? 0.55 : 0
  }
  if(!prev) return 0
  const clear=()=>{delete room.topic;return 0}
  const dt=time-prev.seen
  if(++prev.age>8 || time-prev.start>120000 || dt>45000 || changed.test(txt)) return clear()
  prev.seen=time
  if(!txt) return 0
  const related=topics[prev.hit][1].test(txt)
  if(related) prev.misses=0
  else if(++prev.misses>=3) return clear()
  const strength=(1-0.06*prev.age)*(1-(time-prev.start)/160000)
  if(related) return 0.72*strength
  if(dt<=25000 && txt.length<=22 && continuation.test(txt)) return 0.34*strength
  return 0
}
const invite = /大家觉得|你们觉得|有没有人|有人(?:想|要|能|去|知道|听过|看过|一起|会)|有无|谁[能会想去有来知道]|求推荐|求助|求个|怎么选|选哪个|有人吗|来不来|去不去|听过吗|一起[去玩看听]|[吗嘛][?？!！]*$/
const norm = t => String(t || '').normalize('NFKC').replace(/\s+/g,'').trim()
const plain = elems => (elems || []).filter(e=>e.type==='text').map(e=>e.attrs?.content || '').join('')
const scope = m => [m.platform, m.selfId, m.channel.id].join('/')
function createPolicy(cfg, now=Date.now, random=Math.random) {
  const rooms = new Map()
  function get(m) {
    const key = scope(m)
    if (!rooms.has(key)) rooms.set(key, {last:-Infinity, sent:[]})
    return rooms.get(key)
  }
  function delivered(m) {
    if (m.platform !== 'qq') return
    const r = get(m)
    // Only confirmed outgoing messages start a cooldown. A silent turn costs nothing.
    r.last = now()
    r.sent.unshift({id:m.messageId,text:norm(m.text).slice(0,300)})
    if (r.sent.length>100) r.sent.pop()
  }
  // Preserve QQ quote context for YesImBot only. Do not modify Koishi sessions.
  async function translate(ctx,s,resources) {
    if (s.type!=='message-created' || !s.messageId || !s.channelId || !Array.isArray(s.elements)) return null
    const m = {
      platform:s.platform, selfId:s.selfId, messageId:s.messageId, timestamp:s.timestamp,
      channel:{id:s.channelId,type:s.event.channel?.type ?? (s.isDirect?1:0),name:s.event.channel?.name},
      user:{id:s.userId || s.event.user?.id || s.author?.id || '',name:s.event.user?.name ?? s.author?.name},
      elements:await resources.persistElements(ctx,s.elements),
    }
    const q=s.quote || s.event.message?.quote
    if (q) {
      const raw=s.qq?.d?.msg_elements?.[0]
      const author=raw?.author
      const nick=q.member?.nick || q.user?.name || author?.username
      const id=q.user?.id || q.member?.user?.id || author?.id
      const txt=plain(q.elements) || raw?.content || q.content || ''
      const sent=get(m).sent
      const sameNick=nick && [s.bot?.user?.name,s.bot?.user?.nick,'璃奈','天王寺璃奈'].includes(nick)
      const mine=id ? String(id)===String(s.selfId) :
        Boolean((q.id && sent.some(x=>x.id===q.id)) || author?.is_you ||
          (author?.bot!==false && (sameNick || (norm(txt) && sent.some(x=>x.text===norm(txt).slice(0,300)) &&
            (author?.bot || (!nick && norm(txt).length>=4))))))
      const ref = h('quote',{author:mine?'璃奈本人':'其他成员',...(mine?{userId:s.selfId}:{})},[h.text(txt.slice(0,400))])
      m.elements=[ref,...m.elements]
    }
    return m
  }

  function setup() {
    let debug
    return {
      debug:()=>debug,
      decide(input,state={}) {
        function result(reason,p=0) {
          debug={engine:'willingness',probability:p,score:Math.round(p*100),config:{policy:'rina',reason}}
          const yes=p===1 || (p>0 && random()<p)
          if(input.type==='yesimbot.message'){
            const text=norm(plain(input.data.elements)).slice(0,400)
            const tags=topics.flatMap(([a,b],i)=>a.test(text)||b.test(text)?[i]:[])
            require('./rina-fresh.cjs').observe(input.data,state.activeTurnId,yes,reason,text,tags,changed.test(text),now())
          }
          return yes?'trigger':'wait'
        }
        if (input.type!=='yesimbot.message') return result('event')
        const m=input.data, r=get(m), e=m.elements
        if (m.user?.id===m.selfId) return result('self')
        if (m.channel.type===1) return result('direct',1)
        const ats=e.filter(x=>x.type==='at')
        const quotes=e.filter(x=>x.type==='quote'||x.type==='reply')
        if (ats.some(x=>String(x.attrs.id)===String(m.selfId))) return result('mention',1)
        if (quotes.some(x=>String(x.attrs.userId)===String(m.selfId) ||
            (x.attrs.id && r.sent.some(y=>y.id===x.attrs.id)))) return result('quote',1)
        if (ats.length || quotes.length) return result('other-recipient')
        const txt=norm(plain(e).replace(/https?:\/\/\S+/gi,''))
        if (/^(?:@?璃奈(?:酱|ちゃん)?|りなりー)(?:$|[，,。.!?？！~～啊呀在你来帮觉得看看能可要])/u.test(txt)) return result('name',1)
        if (/诈骗|假票|被骗|警察|抓了|活该|被拘|报警/.test(txt)) {delete r.topic;return result('hearsay')}
        const weight=topicWeight(r,txt,now())
        if (!txt) {
          if (!e.some(x=>x.type==='img'||x.type==='image')) return result('fragment')
          if (state.activeTurnId) return result('busy')
          if (now()-r.last<cfg.ordinaryGap*1000) return result('cooldown')
          return result('image',cfg.image)
        }
        if (/^(?:哈+|[?!.。~]+|草+|确实|好[的吧]?|行|嗯+|收到|谢谢|ok+|[1+]+|笑死|然后呢)$/i.test(txt)) return result('fragment')
        if (state.activeTurnId) return result('busy')
        const like=weight>0
        const gap=(like?cfg.gap:cfg.ordinaryGap)*1000
        if (now()-r.last<gap) return result('cooldown')
        const open=invite.test(txt)
        if(weight>0 && weight<1) {
          const low=open?cfg.help:cfg.ordinary, high=open?cfg.invitation:cfg.interest
          return result(open?'context-invitation':'context',low+Math.max(0,high-low)*weight)
        }
        if (like) return open?result('invitation',cfg.invitation):result('interest',cfg.interest)
        return open?result('help',cfg.help):result('ordinary',cfg.ordinary)
      }
    }
  }
  return {setup,translate,delivered}
}
exports.createPolicy=createPolicy
exports.apply=function(ctx,cfg) {
  const p=createPolicy(cfg)
  const match=c=>c.platform==='qq'
  let release,unregister
  ctx.on('yesimbot/delivered',p.delivered)
  ctx.on('ready',()=>{
    release=ctx.yesimbot.messenger.use({platform:'qq',translate:(s,r)=>p.translate(ctx,s,r)})
    unregister=ctx.yesimbot.agent.will({priority:100,match,matchContext:match,setup:p.setup})
    ctx.logger('rina-will').success('QQ context v2 delivery cooldown ready')
  })
  ctx.on('dispose',()=>{unregister?.();release?.()})
}
