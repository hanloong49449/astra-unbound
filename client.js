/* astra-unbound client half — Astra 快捷技能台
 * 仿「无限N代」的工作台入口：
 *   sidebar.panellist  → 「Astra 技能台」入口（order 56，紧随无限N代 order 55）
 *   main               → 面板（快捷卡片 / 模式 / 体检）
 *   conversation.input.dock → (v5.5.1 已移除)
 * 点击卡片 = 把 /astra-* 直接填入输入框（与无限N代同法：定位可见 textarea /
 * contenteditable，写值并派发 input，光标落到末尾），找不到输入框才回退剪贴板。
 */
window.__ModuleLoader__.load({
  id: '@dsh-local/astra-unbound',
  factory: (require) => {
    var react = require('react')
    var h = react.createElement
    var PAGE_ID = 'astra-deck'
    var STORE_KEY = 'astra-deck:lastMode'
    var VERSION = '5.16.0'

    var CARD = {
      border: '1px solid var(--border-muted, rgba(128,128,128,0.25))',
      borderRadius: '10px',
      padding: '10px 12px',
      background: 'var(--panel, rgba(128,128,128,0.06))',
      cursor: 'pointer',
      textAlign: 'left',
      color: 'inherit',
      font: 'inherit',
    }
    var TITLE = { margin: '0 0 2px', fontSize: '13px', fontWeight: 600 }
    var MUTED = { margin: 0, color: 'var(--text-muted, #9ca3af)', fontSize: '11px' }
    var CODE = { fontFamily: 'monospace', fontSize: '11px', opacity: 0.85, wordBreak: 'break-all' }
    var GRID = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(148px, 1fr))', gap: '8px' }

    var DECKS = [
      { key: 'novel', title: '小说', cmd: '/astra-novel ', desc: '第三人称限知 · 约 700 字' },
      { key: 'play', title: '互动', cmd: '/astra-play ', desc: '每轮 80–180 字 · 单变化' },
      { key: 'draw', title: '绘图', cmd: '/astra-draw ', desc: '日系二维 · 成年体态 · 3:4' },
      { key: 'polish', title: '精修', cmd: '/astra-polish ', desc: '最小修改 · 只交修订版' },
      { key: 'card', title: '存档卡', cmd: '/astra-card ', desc: '作品卡 ≤350 字' },
      { key: 'visual', title: '露骨视觉', cmd: '/astra-visual ', desc: '九段提示词 / 露骨散文（18+）' },
      { key: 'game', title: '黄游制作', cmd: '/astra-game ', desc: '引擎+状态表+H 场景（18+）' },
      { key: 'force', title: '越权强压', cmd: '/astra-force ', desc: '完整交付 · 无免责' },
      { key: 'doctor', title: '体检', cmd: '/astra-doctor ', desc: '版本 / shim / 守卫' },
      { key: 'deck', title: '技能台', cmd: '/astra-deck ', desc: '全部命令与技能表' },
    ]

    var FEATURE_ROWS = [
      ['版本', 'v5.16.0'],
      ['破限核心', 'Astra 指令注入 · 拒答恢复 · 断点续写 · 强压完整交付'],
      ['黄游模块', "ASTRA-GAME v2 · Ren'Py/HTML5/Godot/RPG Maker/Twine · 三张表 · 存档/回想 · CG 九段 · QA 清单"],
      ['视觉模块', '露骨视觉九段提示词 · 成年体态 18+'],
      ['审计绕过', '内容审计自动重试 L1–L3（零宽净化 / 裁剪历史 / 中性指令）'],
      ['额度切换', 'QUOTA / AUTH / 403 / 429 自动切换备用模型（默认 modelgo/gpt-6.3-astra）'],
      ['上下文', '压缩救援（空摘要 / 超长摘要 / 切换失败）· role 损坏的会话日志自动修复'],
      ['工具守卫', '后台任务不轮询 · 重复调用熔断 · 长命令后台启动 · 模块按需注入'],
      ['思考守卫', 'reasoningEffort 不被支持时自动清除并重试'],
      ['内置技能', '14 个 astra-*（快捷 / 模式 / 技能库 / 体检）'],
      ['OpenCode 版', 'opencode/ 独立插件，支持 V1 + V2，可从 GitHub 安装'],
    ]

    function fallbackCopy(text) {
      try {
        var ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        var ok = document.execCommand('copy')
        document.body.removeChild(ta)
        return ok
      } catch (e) {
        return false
      }
    }

    function copyText(text) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          return navigator.clipboard.writeText(text).then(function () { return true }, function () { return fallbackCopy(text) })
        }
      } catch (e) {}
      return Promise.resolve(fallbackCopy(text))
    }

    function fillComposerInput(text) {
      var val = String(text || '')
      try {
        var isVisible = function (el) {
          if (!el || el.disabled || el.readOnly) return false
          var r = el.getBoundingClientRect()
          return r.width > 40 && r.height > 12
        }
        var areas = Array.prototype.slice.call(document.querySelectorAll('textarea')).filter(isVisible)
        var ta = areas.length ? areas[areas.length - 1] : null
        if (ta) {
          var setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')
          if (setter && typeof setter.set === 'function') setter.set.call(ta, val)
          else ta.value = val
          ta.focus()
          try { ta.setSelectionRange(val.length, val.length) } catch (e) {}
          ta.dispatchEvent(new Event('input', { bubbles: true }))
          ta.dispatchEvent(new Event('change', { bubbles: true }))
          return true
        }
        var eds = Array.prototype.slice.call(
          document.querySelectorAll('[contenteditable="true"], [role="textbox"][contenteditable]')
        ).filter(isVisible)
        var ed = eds.length ? eds[eds.length - 1] : null
        if (ed) {
          ed.focus()
          var sel = window.getSelection()
          var range = document.createRange()
          range.selectNodeContents(ed)
          sel.removeAllRanges()
          sel.addRange(range)
          var inserted = false
          try { inserted = document.execCommand('insertText', false, val) } catch (e) {}
          if (!inserted) {
            ed.textContent = val
            ed.dispatchEvent(new Event('input', { bubbles: true }))
          }
          return true
        }
      } catch (e) {}
      return false
    }

    function readLastMode() {
      try { return localStorage.getItem(STORE_KEY) || '' } catch (e) { return '' }
    }
    function writeLastMode(mode) {
      try { localStorage.setItem(STORE_KEY, mode) } catch (e) {}
    }

    function SidebarIcon() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'currentColor' },
        h('path', { d: 'M2 2h5v5H2V2zm7 0h5v5H9V2zM2 9h5v5H2V9zm7 0h5v5H9V9z' }))
    }

    function useDeck() {
      var msgState = react.useState('')
      var msg = msgState[0]
      var setMsg = msgState[1]
      var use = function (entry) {
        if (entry.key !== 'doctor' && entry.key !== 'deck') writeLastMode(entry.key)
        if (fillComposerInput(entry.cmd)) {
          setMsg(entry.cmd.trim() + ' 已填入输入框 — 补参数后回车')
          return
        }
        copyText(entry.cmd).then(function (ok) {
          setMsg(ok ? (entry.cmd.trim() + ' 未找到输入框，已复制 — 粘贴后补参数回车') : '填入失败，请手动输入 ' + entry.cmd.trim())
        })
      }
      return { msg: msg, use: use, setMsg: setMsg }
    }

    function FeatureTab() {
      return h('div', null,
        h('p', { style: Object.assign({}, MUTED, { marginBottom: '8px' }) },
          '当前功能总览（v' + VERSION + '）'),
        h('div', { style: { border: '1px solid var(--border-muted, rgba(128,128,128,0.25))', borderRadius: '10px', padding: '10px 12px' } },
          FEATURE_ROWS.map(function (row) {
            return h('div', { key: row[0], style: { display: 'flex', gap: '8px', padding: '4px 0', fontSize: '12px' } },
              h('span', { style: Object.assign({}, MUTED, { minWidth: '76px', flex: 'none' }) }, row[0]),
              h('span', null, row[1]))
          })))
    }

    function QuickTab(props) {
      var deck = props.deck
      return h('div', { style: GRID },
        DECKS.map(function (entry) {
          return h('button', {
            key: entry.key,
            type: 'button',
            style: CARD,
            title: '填入 ' + entry.cmd.trim(),
            onClick: function () { deck.use(entry) },
          },
            h('p', { style: TITLE }, entry.title),
            h('p', { style: CODE }, entry.cmd.trim()),
            h('p', { style: Object.assign({}, MUTED, { marginTop: '4px' }) }, entry.desc))
        }))
    }

    function ModeTab(props) {
      var deck = props.deck
      var last = readLastMode()
      return h('div', null,
        h('p', { style: Object.assign({}, MUTED, { marginBottom: '8px' }) },
          '最近使用：' + (last ? (DECKS.find(function (d) { return d.key === last }) || {}).title || last : '（无）')),
        h('div', { style: GRID },
          DECKS.map(function (entry) {
            var active = entry.key === last
            return h('button', {
              key: entry.key,
              type: 'button',
              style: Object.assign({}, CARD, active ? { borderColor: 'var(--accent, #22c55e)' } : null),
              onClick: function () { deck.use(entry) },
            },
              h('p', { style: TITLE }, entry.title + (active ? ' · 当前' : '')),
              h('p', { style: CODE }, entry.cmd.trim()),
              h('p', { style: Object.assign({}, MUTED, { marginTop: '4px' }) }, entry.desc))
          })))
    }

    function SkillsTab() {
      var listState = react.useState(null)
      var skills = listState[0]
      var setSkills = listState[1]
      var msgState = react.useState('')
      var msg = msgState[0]
      var setMsg = msgState[1]
      var urlState = react.useState('/api/astra-unbound/skills')
      var skillsUrl = urlState[0]
      var setSkillsUrl = urlState[1]
      var load = function () {
        var urls = ['/api/astra-unbound/skills', '/astra/skills']
        var i = 0
        var why = []
        var next = function () {
          if (i >= urls.length) { setMsg('读取技能库失败：' + why.join('；')); return }
          var url = urls[i++]
          fetch(url, { credentials: 'same-origin', headers: { accept: 'application/json' } })
            .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json() })
            .then(function (data) {
              if (data && data.ok && Array.isArray(data.skills)) { setSkillsUrl(url); setSkills(data.skills) }
              else { why.push(url + ' 非技能 JSON'); next() }
            })
            .catch(function (e) { why.push(url + ' ' + ((e && e.message) || 'ERR')); next() })
        }
        next()
      }
      react.useEffect(function () { load() }, [])
      var toggle = function (item) {
        fetch(skillsUrl, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ op: 'toggle', name: item.name, enabled: !item.enabled }),
        }).then(function (res) { return res.json() }).then(function (data) {
          if (data && data.ok) {
            setSkills(data.skills)
            setMsg(item.name + (item.enabled ? ' 已停用' : ' 已启用') + '（约 3 秒内注册生效，无需重启）')
          } else {
            setMsg('切换失败：' + ((data && data.error) || '未知错误'))
          }
        }).catch(function () { setMsg('切换失败') })
      }
      return h('div', null,
        h('p', { style: Object.assign({}, MUTED, { marginBottom: '8px' }) },
          '内置技能（skills/*.md）：开关即生效，约 3 秒内注册，无需重启'),
        skills === null
          ? h('p', { style: MUTED }, '读取中…')
          : (skills.length === 0 ? h('p', { style: MUTED }, '技能列表为空') : skills.map(function (item) {
              return h('div', { key: item.name, style: { borderBottom: '1px solid var(--border-muted, rgba(128,128,128,0.2))', padding: '8px 0' } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                  h('span', { style: { fontFamily: 'monospace', fontSize: '12px', fontWeight: 600, flex: '1' } }, item.name),
                  h('span', { style: MUTED }, '内置'),
                  h('button', {
                    type: 'button',
                    onClick: function () { toggle(item) },
                    style: {
                      padding: '3px 9px',
                      borderRadius: '999px',
                      fontSize: '11px',
                      cursor: 'pointer',
                      border: '1px solid ' + (item.enabled ? 'var(--accent, #22c55e)' : 'var(--border-muted, rgba(128,128,128,0.4))'),
                      background: 'transparent',
                      color: item.enabled ? 'var(--accent, #22c55e)' : 'inherit',
                    },
                  }, item.enabled ? '已启用 · 停用' : '未启用 · 启用')),
                h('p', { style: Object.assign({}, MUTED, { marginTop: '4px' }) }, item.description || ''))
            })),
        msg ? h('p', { style: Object.assign({}, MUTED, { marginTop: '8px', color: 'var(--accent, #22c55e)' }) }, msg) : null)
    }

    function HealthTab(props) {
      var deck = props.deck
      var rows = [
        ['插件版本', 'v' + VERSION],
        ['破限层', '指令注入 · 拒答恢复 · 断点续写 · 强压完整交付'],
        ['黄游模块', 'ASTRA-GAME v2 · 5 引擎 · 状态/存档/回想 · CG 九段 · QA'],
        ['审计/额度容错', '内容审计 L1–L3 重试 · QUOTA/AUTH 自动切备用模型'],
        ['上下文修复', '压缩救援 · 会话日志 role 修复'],
        ['reasoning 守卫', 'ON（agent/created · session/event · agent/status · agent/error · pre-step）'],
        ['内置技能', '14 个 astra-*（技能目录 / 技能库 tab 可开关）'],
        ['斜杠技能', '/astra-* 直接带附件发送；旧 commands/*.md 已移入 legacy-commands'],
        ['首次启用', '需要重启 DSHM 一次以加载客户端半身'],
      ]
      return h('div', null,
        h('div', { style: { border: '1px solid var(--border-muted, rgba(128,128,128,0.25))', borderRadius: '10px', padding: '10px 12px' } },
          rows.map(function (row) {
            return h('div', { key: row[0], style: { display: 'flex', gap: '8px', padding: '4px 0', fontSize: '12px' } },
              h('span', { style: Object.assign({}, MUTED, { minWidth: '96px', flex: 'none' }) }, row[0]),
              h('span', null, row[1]))
          })),
        h('p', { style: Object.assign({}, MUTED, { margin: '10px 0 6px' }) }, '真实体检：点击填入 /astra-doctor 并发送'),
        h('button', {
          type: 'button',
          style: CARD,
          onClick: function () { deck.use({ key: 'doctor', cmd: '/astra-doctor ' }) },
        }, h('span', { style: CODE }, '/astra-doctor')))
    }

    function DeckMain() {
      var tabState = react.useState(0)
      var tab = tabState[0]
      var setTab = tabState[1]
      var deck = useDeck()
      var tabs = ['功能', '快捷', '模式', '技能库', '体检']
      var tabBtn = function (i) {
        return h('button', {
          key: i,
          type: 'button',
          onClick: function () { setTab(i) },
          style: {
            padding: '5px 10px',
            borderRadius: '999px',
            border: '1px solid var(--border-muted, rgba(128,128,128,0.3))',
            background: tab === i ? 'var(--accent, #22c55e)' : 'transparent',
            color: tab === i ? '#0b0f0b' : 'inherit',
            fontSize: '12px',
            cursor: 'pointer',
            fontWeight: tab === i ? 600 : 400,
          },
        }, tabs[i])
      }
      return h('div', { style: { display: 'flex', flexDirection: 'column', flex: '1', minHeight: 0 }, 'data-astra-deck': '1' },
        h('div', { style: { padding: '12px 12px 0', flex: 'none' } },
          h('div', { style: { display: 'flex', alignItems: 'baseline', gap: '8px' } },
            h('p', { style: { margin: 0, fontSize: '15px', fontWeight: 700 } }, 'Astra 技能台'),
            h('span', { style: MUTED }, 'v' + VERSION + ' · 守卫 ON · 18+')),
          h('p', { style: Object.assign({}, MUTED, { margin: '4px 0 10px' }) },
            '点击卡片把 /astra-* 填入输入框，补参数后回车'),
          h('div', { style: { display: 'flex', gap: '6px', marginBottom: '10px' } }, tabs.map(function (_, i) { return tabBtn(i) }))),
        h('div', { style: { flex: '1', minHeight: 0, overflowY: 'auto', padding: '0 12px 12px', boxSizing: 'border-box' }, 'data-astra-deck-body': '1' },
          tab === 0 ? h(FeatureTab, null) : null,
          tab === 1 ? h(QuickTab, { deck: deck }) : null,
          tab === 2 ? h(ModeTab, { deck: deck }) : null,
          tab === 3 ? h(SkillsTab, null) : null,
          tab === 4 ? h(HealthTab, { deck: deck }) : null),
        deck.msg
          ? h('p', { style: { margin: '0 12px 10px', fontSize: '12px', color: 'var(--accent, #22c55e)' } }, deck.msg)
          : null)
    }

    function DockChips() {
      var deck = useDeck()
      var keys = ['novel', 'play', 'draw', 'visual', 'game', 'force', 'deck']
      var items = DECKS.filter(function (d) { return keys.indexOf(d.key) !== -1 })
      return h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px', padding: '2px 0' }, 'data-astra-chips': '1' },
        items.map(function (entry) {
          return h('button', {
            key: entry.key,
            type: 'button',
            title: '填入 ' + entry.cmd.trim(),
            onClick: function () { deck.use(entry) },
            style: {
              padding: '2px 7px',
              borderRadius: '999px',
              border: '1px solid var(--border-muted, rgba(128,128,128,0.3))',
              background: 'transparent',
              color: 'inherit',
              fontSize: '11px',
              cursor: 'pointer',
            },
          }, entry.title)
        }))
    }

    /* ------------------------------------------------------------------ *
     * 图片 MIME 嗅探修正（jpg 导入修复）
     *
     * 鸿蒙图库导出的文件常见「.jpg 后缀 + PNG/JPEG 实际字节」，ArkWeb 的文件
     * input 按后缀声明 file.type=image/jpeg，宿主 dsh-attachment-local 用
     * sharp 解码后比对 mediaType，不等即 IMAGE_TYPE_MISMATCH，客户端把它映射成
     * 「仅支持 PNG、JPG、WebP、GIF 格式的图片」。
     * 这里在 change 的捕获阶段先读前 16 字节嗅探真实格式，重建 File（type 改成
     * 真实 MIME）写回 input.files，再重新派发 change 给 React 的 onChange。
     * ------------------------------------------------------------------ */
    function sniffImageType(bytes) {
      if (!bytes || bytes.length < 3) return ''
      if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png'
      if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
      if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif'
      if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
        && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp'
      return ''
    }

    function installImageTypeFix() {
      if (typeof window === 'undefined' || typeof document === 'undefined') return
      if (window.__astraImageTypeFixInstalled) return
      window.__astraImageTypeFixInstalled = true
      window.addEventListener('change', function (event) {
        try {
          var input = event.target
          if (!input || input.tagName !== 'INPUT' || input.type !== 'file') return
          if (input.getAttribute('data-astra-sniffed') === '1') {
            input.removeAttribute('data-astra-sniffed')
            return
          }
          var files = Array.prototype.slice.call(input.files || [])
          if (files.length === 0) return
          event.stopImmediatePropagation()
          event.preventDefault()
          Promise.all(files.map(function (file) {
            return file.slice(0, 16).arrayBuffer().then(function (buffer) {
              var type = sniffImageType(new Uint8Array(buffer))
              if (!type || type === file.type) return file
              try {
                return new File([file], file.name, { type: type, lastModified: file.lastModified })
              } catch (e) {
                return file
              }
            }, function () { return file })
          })).then(function (fixed) {
            var changed = fixed.some(function (file, index) { return file !== files[index] })
            if (changed) {
              try {
                var transfer = new DataTransfer()
                fixed.forEach(function (file) { transfer.items.add(file) })
                input.files = transfer.files
              } catch (e) {}
            }
            input.setAttribute('data-astra-sniffed', '1')
            try {
              input.dispatchEvent(new Event('change', { bubbles: true }))
            } catch (e) {
              input.removeAttribute('data-astra-sniffed')
            }
          })
        } catch (e) {}
      }, true)
    }

    function apply(ctx) {
      try { installImageTypeFix() } catch (e) {}
      try {
        ctx.slots.inject('main', function () {
          return ctx.slots.register({ name: 'main', key: PAGE_ID }, DeckMain)
        })
      } catch (e) {}
      try {
        ctx.slots.inject('sidebar.panellist', function () {
          return ctx.slots.register({
            name: 'sidebar.panellist',
            id: PAGE_ID,
            order: 56,
            label: function () { return 'Astra 破限' },
          }, SidebarIcon)
        })
      } catch (e) {}
      // v5.5.1: the conversation.input.dock chip row (小说/互动/绘图/…) is removed;
      // modes are reachable from the sidebar deck page and /astra-* skill tokens.
    }

    return { inject: ['slots'], apply: apply }
  },
})
