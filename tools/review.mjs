// Integration points for the pinned v111 release. Both web and mobile use these.
export function applyReview(replace, backup) {
  replace(/r\.jsx\(bae, \{ side: "right", align: "center", hidden: _0x305979 !== "collapsed" \|\| _0x2d7fef,/,
    '_0x305979 === "collapsed" && !_0x2d7fef && r.jsx(bae, { side: "right", align: "center",')

  // Publish the committed import to the provider without a second database write.
  replace(/eN\.get\(\)\.then\(_0x91ed85\);/,
    'eN.get().then(acceptSettings);')
  replace(/  const _0x3e85ed = async \(_0x5f430e\) => \{[\s\S]*?(?=  return r\.jsx\(pH.Provider)/,
    `  const current = v.useRef(Gh)
  function acceptSettings(value) {
    current.current = value
    _0x91ed85(value)
  }
  async function _0x3e85ed(patch) {
    acceptSettings({...current.current,...patch})
    await eN.save(current.current)
  }
`)
  replace(/settings: _0x1a84fd, update: _0x3e85ed/, 'settings: _0x1a84fd, update: _0x3e85ed, acceptSettings')
  replace(/function OAe\(\) \{/, backup + '\nfunction OAe() {')
  replace(/settings: _0x41023f, update: _0x27d1d7/, 'settings: _0x41023f, update: _0x27d1d7, acceptSettings')
  replace(/_0x18d616 = async \(\) => \{[\s\S]*?(?=  return r.jsxs\("div", \{ className: "mx-auto max-w-2xl space-y-9 py-2")/,
    `[keepSettings, setKeepSettings] = v.useState(false), [withKeys,setWithKeys] = v.useState(false)
  v.useEffect(() => {
    const config = _0x41023f.doubao
    _0x214279(config?.apiKey ?? "")
    _0x2c0536(config?.model ?? P6.models[0])
    _0x1349eb(config?.baseUrl ?? P6.baseUrl)
    _0x222629(config?.customModels ?? [])
  }, [_0x41023f.doubao])
  async function _0x18d616() {
    if (withKeys && !window.confirm("备份将包含明文 API 和语音密钥，任何获得文件的人都能使用。确认导出？")) return
    downloadBackup(await snapshot({..._0x41023f,theme:_0x24eae9},withKeys),"backup")
    setWithKeys(false)
    De("备份已导出到下载目录")
  }
  const _0x47d240 = file => importBackup(file,{..._0x41023f,theme:_0x24eae9},acceptSettings,_0x514541,_0x275630)
  const _0x419143 = () => clearLearning(keepSettings,_0x41023f)
`)
  replace(/卡片、复习记录、助记一键打包下载/, '卡片、复习、助记、真题与 AI 试卷、批注、暴力提升、收藏、范文与作答、写作、测评、句标记和设置。默认不含密钥，不含 AI 调用日志。')
  replace(/r\.jsxs\(gn, \{ label: "导入备份"/,
    `r.jsx(gn,{label:"包含明文密钥",desc:"仅用于可信设备迁移，请勿分享文件",children:
      r.jsx("input",{type:"checkbox","aria-label":"包含明文密钥",checked:withKeys,onChange:e=>setWithKeys(e.target.checked)})}),
    r.jsx(gn,{label:"上次导入前的副本",desc:"仅保留最近一份，不含密钥。下载后可通过导入恢复卡片和复习记录。",children:
      r.jsx(de,{variant:"outline",size:"sm",children:"下载副本",onClick:async()=>{
        const copy=await Re.get("meta","beforeImport")
        if (copy) downloadBackup(copy.data,"before-import")
        else De("本机还没有导入前的副本")
      }})}),
    r.jsxs(gn, { label: "导入备份"`)
  replace(/从 JSON 文件恢复（将覆盖当前数据）/,'确认后替换卡片和复习记录，合并其他数据')
  replace(/删除全部卡片、记录与助记，不可恢复/,'清除学习数据、导入前副本及本机缓存，可选择保留设置与密钥')
  replace(/密钥仅保存在本机浏览器 IndexedDB，不会上传到任何服务器/,'密钥保存在本机，调用时发送至所选服务商。导出备份默认排除密钥')
  replace(/onClick: \(\) => _0x14363e\(!0\)/,'onClick: () => {setKeepSettings(false);_0x14363e(true)}')
  replace(/"将删除所有卡片、复习记录和助记等本机数据。此操作不可恢复，建议先导出备份。" \}\)/,
    `"将删除所有学习记录、助记、导入前副本、AI 日志和本机学习缓存。默认同时删除设置和密钥。此操作不可恢复，建议先导出备份。"}),
    r.jsxs("label",{className:"flex items-center gap-2 text-sm",children:[
      r.jsx("input",{type:"checkbox",checked:keepSettings,onChange:e=>setKeepSettings(e.target.checked)}),
      "保留设置、个人档案与密钥"]})`)

  // Both AI modes use QB. Don't replay a response once any visible token arrived.
  replace(/signal: _0x5816f8 \}\);/,`signal: _0x5816f8 }).catch(error => {
      if (error instanceof TypeError && !_0x5816f8.aborted) throw new Zt("网络连接失败，请检查网络后重试","network")
      throw error
    });`)
  replace(/_0x2e6f9 >= _0x58e9c1/, '_0x493d05 || _0x2e6f9 >= _0x58e9c1')
  replace(/点重试可续传/,'请手动重试')
  replace(/if \(_0x1d6b1c\) break;[\s\S]*?decode\(_0x3942dc, \{ stream: !0 \}\);/,
    `if (_0x1d6b1c) _0x1f556f += _0x1fdd69.decode() + "\\n"
        else {
          _0x797785.kick(ti.idleTimeoutMs)
          _0x1f556f += _0x1fdd69.decode(_0x3942dc,{stream:true})
        }`)
  replace(/\n      \}\n      if \(!_0x1c6268\)/,'\n        if (_0x1d6b1c) break\n      }\n      if (!_0x1c6268)')

  replace(/\}\), Jm\);/,'}).catch(error=>{ Jm=null; throw error }), Jm);')
  replace(/  v\.useEffect\(\(\) => \{\n    nre\(\).+?\n  \}, \[\]\);/,
    `  function retryLexicon() {
    _0x400cad(null)
    _0x4ce4dd(true)
    nre().then(_0x1cc22d).catch(error=>_0x400cad(error.message || "词库加载失败")).finally(()=>_0x4ce4dd(false))
  }
  v.useEffect(retryLexicon, [])
  v.useEffect(()=>{
    if (!_0x16cf07) return
    window.addEventListener("hashchange",retryLexicon)
    return ()=>window.removeEventListener("hashchange",retryLexicon)
  },[_0x16cf07])`)
  replace(/error: _0x16cf07, search:/,'error: _0x16cf07, retryLexicon, search:')
  replace(/const S3 = !1, Qse = ".+?";/,'const S3 = !1;')
  replace(/function Qb\(\{ title:[\s\S]*?\n\}/,
    `function Qb({title}) {
    return r.jsx("p",{className:"text-center",children:title})
  }
  function LexiconError() {
    const {error,retryLexicon}=hn()
    if (!error) return null
    return r.jsxs("div",{role:"alert",className:"panel p-4 text-sm",children:[
      "本地词库加载失败（",error,"） ",
      r.jsx(de,{onClick:retryLexicon,size:"sm",children:"重试加载词库"})]})
  }`)
  for (const title of ["词库浏览","词书图鉴","练习中心","词汇量测评"]) {
    replace(new RegExp('r.jsx\\(Qb, \\{ title: "'+title+'", desc: "[^"]+", hint: "[^"]+" \\}\\)'),
      'r.jsx(Qb,{title:"'+title+'"})')
  }
  replace(/children: \[S3, r.jsx\(dre,/, 'children: [r.jsx(LexiconError,{}), r.jsx(dre,')
  replace(/本地词库加载失败，请刷新页面重试。/,'本地词库加载失败，请关闭详情后点击重试加载词库。')
}
