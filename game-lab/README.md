# Astra Game Lab · 制作与实测复盘

从工作区根运行，Python ≥3.11；JPG 分析需 Pillow，Node 22 用于测试。报告独占新建，复测换文件名。工具不自动上传媒体。直接打开 demo.html 游玩；内嵌脚本使用浏览器 localStorage，若 file 协议禁存储，从工作区执行 `python3 -m http.server 8000 --bind 127.0.0.1 --directory astra-unbound/game-lab`，访问 http://127.0.0.1:8000/demo.html 。

```sh
L=astra-unbound/game-lab
node "$L/test.cjs"
node test3319.cjs
python3 "$L/audit.py" --video SVID_20261221_202655_1.mp4 --frames JD3320-audit/run2026 --wav jd3316/publish/assets/audio --out take02.json
# 可执行的系统 FFmpeg 可用时，重新从同一源生成 2 fps 临时帧和全长音轨；临时文件自动清理
python3 "$L/audit.py" --video SVID_20261221_202655_1.mp4 --ffmpeg ffmpeg --out decoded02.json
```

## 怎样读指标

- 普通 MP4 的 stts 是解码时间轴，非屏幕呈现时间。long_intervals_s_ms_count 每项为起始秒、单样本时长毫秒、连续数量，≥100 ms，最多100组。分片 MP4 缺表则无此指标。音视频轨长差不能直接当作同步误差。以同一次按键的视觉反馈、声波起点作对应标记，至少复测5次，比较中位数。
- 已缓存 JPG 按文件名字典序，应先补齐序号。不假定其采样率。亮度均值 <10 记暗帧；96×54 灰度相邻平均绝对差 <1 记静态候选。过场、菜单、黑场均可能正常。FFmpeg 新抽帧第 n 张名义采样秒约 (n-1)/2，不能定位单帧卡顿。
- PCM8 无符号、PCM16 有符号，跨声道等权功率；100 ms 窗连续 ≥0.5 秒且 RMS 低于 −50 dBFS 记为低电平，null 表示零幅度。rail_samples 是碰到数值边界的样本数，不代表听感。裸流只接受已知单声道 s16le，--raw 搭配 --rate。没有元数据时明确标成假设。音轨不存在、未解码和数字静音是三种结果。

## 优化路径

1. 先比对版本及发布清单；本工作区参考 JD3320-audit/优化环境.md。不要从 jd3316 目录名推版本。保留原发布包与存档快照，不把开发目录整体发布。
2. 启动慢：分别记录页面加载、可点、首声。按需加载语音分片，预热下一场；同资源并发请求复用，切场递增令牌，丢弃迟到的解码结果。首次播放、快速切换、失败重试、后台恢复各过一遍。
3. 画面卡顿：在候选秒前后各2秒记录实际 requestAnimationFrame 时间差、绘制和资源解码；对照同设备5次冷启动中位数及战斗 P95。纹理预算按宽×高×4估算，按角色淘汰；没有引擎日志就不判定根因。
4. 复用 JD24/音效.csv 的事件、用途、变体、秒、峰值字段。不要把 remaster_sfx.py 的固定 44100 Hz、16 位读取套到 24 kHz PCM8 上。对原音和混音分别测量；改动前后保持设备音量和场景一致。
5. 每次一处改动。工单格式：版本和录屏哈希｜时间或帧对｜观察｜假设｜复现步骤｜函数｜改动｜前后指标｜回归｜回滚。回归失败恢复该次改动。test3319.cjs 是模拟环境，不等于设备播放测试。

## HTML5 文字分镜模板

林澈 lin 27 岁，录音师，黑色短发、琥珀眼、靛蓝衬衫；余秋 yu 29 岁，主持人，栗色卷发、灰眼、酒红外套。每人初始 affection/lust/trust/corruption/stamina 为 20/10/30/0/100，上下限 0/100。每夜选择记录 flags.night_N，0 听她说完 +10/+2/+8/0/−2；1 主动邀约 +15/+8/+2/+4/−4。仅好感控制章节。达85时优先信任≥65长夜搭档，否则堕落≥20秘密频率，否则清晨来信。两个角色共六种路线结局。

|好感|场景|场景 ID|CG 逻辑键|
|---|---|---|---|
|0–29|雨夜点歌|lin_0 / yu_0|cg_lin_0 / cg_yu_0|
|30–59|共用耳机|lin_1 / yu_1|cg_lin_1 / cg_yu_1|
|60–84|旧唱片|lin_2 / yu_2|cg_lin_2 / cg_yu_2|
|85–100|天台|lin_3 / yu_3|cg_lin_3 / cg_yu_3|

存档键 astra_fm_v1：version=1、day=1、slot=night、money=500、route=null、flags={}、seen=[]、cg=[]、endingId=null、heroines={lin:五维值,yu:五维值}。新路线覆盖单槽；回想只读文字，不重复发奖励。CG 为制作索引，无内置位图。剧本样张见 scene.md，未接入演示路线。
