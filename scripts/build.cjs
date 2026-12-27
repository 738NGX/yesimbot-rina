'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { tmpdir } = require('node:os')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const root = path.resolve(__dirname, '..')
const base = process.argv[2]
if (!base) throw Error('请指定原版 chat-learning/lib/index.cjs 的路径')
function verify(file, expected) {
  const hash = createHash('sha256').update(fs.readFileSync(file)).digest('hex')
  if (hash !== expected) throw Error('文件与已验证版本不匹配，停止构建 ' + file + ' ' + hash)
}
verify(base, '3c1a954b24081a3efa44d0625f7523f16c59989b6cdab4bc2ab6fa6a81987198')
const tmp = fs.mkdtempSync(path.join(tmpdir(), 'rina-build-'))
try {
  const target = path.join(tmp, 'rina-learning.cjs')
  fs.copyFileSync(base, target)
  execFileSync('git', ['-c','core.autocrlf=false','apply', '--no-index', '--whitespace=nowarn', path.join(root,'patches/learning.patch')], {cwd:tmp})
  verify(target,'ec73ece22c2e82107332345cf1aa15dd84254372f6a1289072a2c7eec8954c17')
  const dist = path.join(root, 'dist')
  const files = [target,...['will','context','fresh'].map(x=>path.join(root,'src','rina-'+x+'.cjs'))]
  for(const f of files) execFileSync(process.execPath,['--check',f])
  fs.mkdirSync(dist,{recursive:true})
  for(const f of files) fs.copyFileSync(f,path.join(dist,path.basename(f)))
  console.log('dist 已生成 4 个模块，原版与补丁产物校验通过')
} finally {
  fs.rmSync(tmp,{recursive:true,force:true})
}
