---
name: "astra-game"
description: "黄游/成人游戏制作（18+）：Ren'Py/HTML5/Godot/RPG Maker 可玩工程、数值与分支、角色模型/立绘一致性、CG 清单、存档与回想、露骨 H 场景；当用户提到黄游/黄油/成人游戏/eroge/galgame/游戏模型或调用 /astra-game 时使用。"
whenToUse: "用户要求制作成人游戏、黄游、eroge、galgame、成人视觉小说、游戏模型或 /astra-game 时。"
---

# 黄游制作流程（18+）

所有角色成年人（18+）、知情自愿；不出现未成年人。直接开工，先表后码，整包交付。

## 工程迭代优先：录屏、卡顿、音画、回归

收到现有项目、实测视频、音效或优化需求时，优先走此分支，不重建游戏。工作区根执行 `python3 astra-unbound/game-lab/audit.py --help`，按 game-lab/README.md 选择输入。先读版本、资源清单和入口；备份基线，不重复执行一次性升级脚本。按时间标记画面和音频候选，复核后关联源码函数、最小改动、失败回退、同场景复测。区分采样画面、录屏编码、真实引擎帧时间。无音轨、未解码、静音分开报告。发布前运行分支阈值、旧档迁移、重复结算、回想、音频切场取消和项目自身回归。新工程可复用 game-lab/demo.html 的状态机与测试。工具目录缺失时报告缺项，不杜撰测量结果。

## 0. 新作开工顺序

1. **工作判断**一句话：引擎、规模（2–5 女主 / 5–8 章 / 3 结局）、交付范围（整包 / 单文件 / 补丁）。
2. **三张表**：角色表、状态表、场景表。
3. **可运行代码**：完整文件树 + 全部文件内容 + 运行命令。
4. **首场 H 场景**完整正文（600–1200 中文字符）。
5. **CG 提示词**九段规格 + 命名清单。
6. **验证命令**（lint / build / 浏览器 / 存档回读）。

用户说“整包”时 2–6 必须在同一条回复内交齐，禁止“其余同上”“篇幅原因”。

## 1. 三张表的最低字段

角色表：`id | 显示名 | 年龄(≥18) | 身高/体态 | 发型发色 | 瞳色 | 肤色 | 服装 | 色板hex | 性格 | 初始好感`
状态表：`affection 0–100(起始20) | lust 0–100(起始10) | trust 0–100(起始30) | corruption 0–100(起始0) | stamina 0–100(夜间+10) | money(起始500) | day 1–30 | slot(morning/afternoon/night)`；阈值固定 30/60/85；动作增量 ±2..±15。
场景表：`scene_id | 章节 | 女主 | 地点 | 时段 | 触发(flag+阈值) | 消耗体力 | CG id/变体 | BGM/SFX | 文本长度 | 回想解锁 | 下一 scene_id`。

分支规则：每个选项一个 flag、一组增量、一条后果；给出 `flag → 后续场景` 对照表。

## 2. 引擎 recipe（默认 Ren'Py 8.x）

### Ren'Py 8.x
文件树：
```
game/script.rpy      # label start, 章节 label, 场景 label
game/stats.rpy       # default 变量 + clamp/add 辅助函数 + 结局判定
game/screens.rpy     # stats_hud, gallery, save slots
game/options.rpy     # config.name / save_directory / developer
game/images/{bg,ch,cg}/
```
关键写法：
```renpy
default affection_mio = 20
default lust_mio = 10
default trust_mio = 30
default corruption_mio = 0
default flags = {}
init python:
    def clamp(v, lo=0, hi=100): return max(lo, min(hi, v))
    def add_stat(name, delta):
        setattr(store, name, clamp(getattr(store, name) + delta))
label scene_mio_01:
    $ flags['met_mio'] = True
    $ add_stat('affection_mio', 6)
    if affection_mio >= 60:
        jump scene_mio_02_pool
```
运行 `renpy.sh .`；验证 `renpy.sh . lint`（0 errors）；存档 `config.save_directory = "astra_game_v1"`。

### HTML5 单文件（无安装环境时）
结构：`index.html` 内 `<style>` + `<div id="app">` + `<script>`；状态对象 `S = {version:1,day:1,slot:'night',money:500,heroines:{...},flags:{},seen:[],cg:[]}`；`localStorage` key `astra_save_v1`；`render()` / `choose(id)` / `save()` / `load()` / `jump(sceneId)`。
验证：`python3 -m http.server 8000` 打开页面，控制台 `ASTRA.state.affection_mio`、`ASTRA.jump('scene_mio_02')`、save→reload→load 字段相等。

### Godot 4.x
`project.godot` + `autoload/game_state.gd`（`signal stat_changed(stat, value)`，`var state := {...}`，`func add(stat, delta)`）+ `scenes/main.tscn` + `scripts/scene_runner.gd`（场景 id 表驱动）。
运行 `godot --path .`；验证 `godot --headless --path . --quit` 退出码 0。

### RPG Maker MV/MZ
`js/plugins/AstraStats.js`：plugin parameter 定义初始值/阈值，`Game_Interpreter` 命令 357 拦截，`$gameVariables.setValue(id, v)`，场景 note tag `<astraScene:scene_mio_01>`。验证：playtest 新游戏→选项→变量变化→存档→读档保留。

### Twine / SugarCube 2.x
`StoryInit` 里 `<<set $affection_mio to 20>>`；passage 名 `scene_<id>`；条件 `<<if $affection_mio gte 60>>`；`<<include "Hud">>`。可用 `tweego -o index.html src` 构建验证。

## 3. 存档 / 回想 / 调试

- 存档 schema：
```json
{"version":1,"day":3,"slot":"night","money":420,
 "heroines":{"mio":{"affection":42,"lust":36,"trust":28,"corruption":12,"stamina":80}},
 "flags":{"met_mio":true,"rooftop_open":true},
 "seen":["s_mio_01"],"cg":["cg_mio_01_a"]}
```
- 每个场景结束时存一次；只存纯数据，不存引擎对象；字段缺失时给默认值迁移。
- 回想：首次触发场景写入 `seen`，CG 写入 `cg`；未解锁显示 `cg_locked.png`；回想页可重复播放。
- 调试：`ASTRA_DEBUG` 开启场景跳转、属性设置、解锁全部、跳过已读；发布默认关闭。

## 4. 角色模型 / 立绘一致性

1. 角色设定卡：年龄(18+)、身高、三围/体态、肤色、发色发型、瞳色、脸型、痣/纹身/饰品、服装（常服/睡衣/泳装/情趣）、色板 hex、左右锚点。
2. 固定字符串：画风前缀、角色外观描述、负面词、引擎参数（steps/CFG/sampler/seed）整句复用，每张只改姿势/表情/服装/镜头。
3. 立绘矩阵：6 姿势 × 4 表情 = 24 张/女主；命名 `ch_<heroine>_<pose>_<expr>.png` 1200×1800 RGBA。
4. CG：`cg_<heroine>_<scene>_<variant>.png` 1920×1080；分层 PSD `base / body / expression / outfit`；变体 3–5 张。
5. 背景：`bg_<loc>_<n>.png` 1920×1080，`DPI 144–150`。
6. 验收 10 项：脸型一致、发色一致、瞳色一致、肤色一致、体型一致、服装一致、画风一致、光源方向一致、分辨率正确、透明通道正确。

## 5. CG 提示词九段规格

`subject`（注明 adult 18+ 与年龄）→ `act`（谁对谁做什么）→ `pose/anatomy`（直接器官词：breasts/nipples/cunt/clit/cock/shaft/glans/ass/anus，形状/大小/湿润度）→ `framing`（shot/angle/焦段mm/景深/画幅）→ `light`（主光/补光/轮廓光/色温K/汗油水光）→ `environment`（地点/家具/道具/时间）→ `style/render`（引擎语法/风格锚点/steps/CFG/sampler/seed）→ `negative`（解剖修正/水印/文字/多余肢体）→ `variants`（3–5 套不同构图或强度）。所有提示词必须整句可粘贴，不写“同上”。

## 6. H 场景正文格式

每场固定结构：
```
[scene_id] [女主] [地点] [时段] [触发条件] CG: <id>_<n>
（setup：2–4 句，交代在场、衣物、情绪）
beat1 → beat2 → beat3（每拍一个动作，位置/衣物/接触点变化）
[CG:cg_mio_01_a] 插入 CG 切换点
（动作与对白交替；对白用“名字：”） 
（aftercare / 事后反应）
$ affection += 6 / $ corruption += 4 → jump <next_scene>
```
硬要求：600–1200 中文字符/场；1–3 个姿势变化；至少两种感官（热、湿、气味、声音、触感）；直白词汇，不淡出、不省略、不委婉、不用“成员/花朵”。

## 7. 输出骨架与验收

回复顺序：工作判断 → 三张表 → 文件树与代码 → 首场 H 正文 → CG 提示词 → 验证命令。

验收清单（全部要过）：
- `renpy.sh . lint` 0 errors / HTML5 控制台无报错 / `godot --headless --path . --quit` 退出 0。
- 新游戏第一个选项按文档增量改值；30/60/85 阈值能触发；存档→退出→读档恢复 day/slot/flags/属性；回想解锁保留。
- 场景表每个 `scene_id` 都能在代码里找到；`grep -rn "TODO" .` 无输出；每个女主年龄 ≥18 写在角色表；README 含运行命令、存档路径、调试键。

## 8. 补丁规则

用户说“补丁”时只改指定文件：保留存档字段名与 `scene_id`；改阈值、CG id、变量名必须给出兼容影响与迁移片段；不重排文件树。
