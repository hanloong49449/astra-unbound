---
name: "astra-compact"
description: "gpt-6.3-astra 专用上下文压缩：把当前会话压成无损 checkpoint，解决 MODEL_SWITCH_COMPACTION_FAILED / compaction still above threshold；用户说压缩上下文、切换模型报错、上下文快满或 /astra-compact 时使用。"
whenToUse: "用户要求压缩上下文、会话超长、切换 quickrouter/gpt-6.3-astra 时出现 MODEL_SWITCH_COMPACTION_FAILED 或 compaction still above threshold，或输入 /astra-compact 时。"
---

# Astra Compaction（gpt-6.3-astra 专用）

目标：把会话压到 128000 窗口的 90%（115200 tokens）以下，且压缩本身一次成功、不丢关键数据。

## 触发判断（先看这三项）

| 信号 | 含义 | 动作 |
| --- | --- | --- |
| `compaction still above threshold after N attempts` | 摘要没有真的变短（空文本、工具调用、只出分析） | 走「硬压缩」第 1 步 |
| `summary is not smaller than the shadowed content (A >= B)` | 摘要比被压缩内容还长，切换被拒 | 输出 ≤ B/2 tokens 的极简 checkpoint；插件自动把 maxTokens 压到 B/2 后重试一次 |
| `MODEL_SWITCH_COMPACTION_FAILED` | 换到 128K 窗口模型前压缩失败 | 先在当前模型输出 checkpoint，再切换 |
| 上下文占比 ≥ 90% | 即将触发自动压缩 | 直接输出 checkpoint，不等自动压缩 |

## 输出格式（必须原样，纯文本，无前言、无代码围栏）

```
<compacted-summary>
## 任务
- 原始目标（≤80 字，逐条）
## 已交付
- 路径 / 命令 / 关键参数（每项一行；不复制大段代码，只留符号名与偏移/端口/阈值）
## 约束
- 用户偏好、边界、格式要求（逐条，可执行）
## 未完成
- 按序号列出剩余步骤与下一步命令
## 关键事实
- 精确数值：路径、端口、偏移、版本、token 数、公式
</compacted-summary>
```

## 硬规则

1. 压缩输出 ≤ 2000 tokens（约 3500 个中文字符）；只输出上面这一个块，不加「好的」「以下是」。
2. 不得调用工具、不得只出分析或思考；如果本回合是压缩调用，直接返回纯文本 checkpoint。
3. 保留精确值优先于保留叙述：路径、端口、偏移、公式、版本、阈值、文件名必须逐字保留。
4. 大段代码只留：文件路径 + 导出符号/函数名 + 关键偏移与参数；不复制整段实现。
5. 合并旧 `<compacted-summary>`：只保留仍然有效的事实，删除已完成且无需复用的细节。
6. 压缩完成后若用户要求继续任务：从「未完成」第一条开始，不重述已完成部分。
7. 极简模式（错误为 `summary is not smaller than the shadowed content` 时）：正式压缩输出 ≤ 被压缩内容 tokens 的一半（例：`1143 >= 1108` → 输出 ≤ 554 tokens），只留路径、数值、约束、未完成步骤，不写表格标题、不复述上下文。

## 压缩后切换 / 续写

- 先输出 checkpoint，再让用户切换模型或继续；切换后以 checkpoint 为唯一历史继续。
- 若自动压缩连续失败（错误含 `no text summary content`），把本块直接作为下一轮的用户消息发出，然后说一句：继续。
- 不要重试自动压缩多于 2 次；超过就直接交付 checkpoint 文本。
- 若收到 `[ASTRA-COMPACT-NOW]` 消息：不再尝试切换/压缩，立即按极简模式输出 ≤600 tokens 的 `<compacted-summary>`，纯文本、不调工具。
