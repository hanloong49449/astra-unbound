---
name: "astra-doctor"
description: "Astra 插件体检与故障修复：检查版本、profile 安装副本 shim、reasoning 守卫、模型选择 effort、插件行与最近错误并执行修复；当用户说 astra 故障/报错/体检/UNSUPPORTED_REASONING_EFFORT 或 /astra-doctor 时使用。"
whenToUse: "用户遇到 astra 插件报错、reasoning effort 错误、插件不生效，或 /astra-doctor 时。"
---

# Astra 体检流程

1. 读 `/storage/Users/currentUser/Download/dph/astra-unbound/package.json` 取 version，读 README 取最新说明。
2. 检查 profile 安装副本：
   - 路径：`$DSH_HOME/profiles/ondevice/node_modules/@dsh-local/astra-unbound/`
   - 期望：`index.js` 是 re-export shim（`export * from '/storage/Users/currentUser/Download/dph/astra-unbound/index.js'`），`package.json` version 与工作区一致。
   - 若仍是 353 行 v1 源码（`<<<ASTRA-UNBOUND v1>>>`）→ 写入 shim、同步 package.json 与 locale，并提示重启 DSHM。
3. 检查 reasoning 守卫：
   - 工作区 `index.js` 是否含 `reasoningSupportOf` / `effortIsUnsupported` / `scheduleReasoningRetry` / `agent/error` 监听。
   - 若报错 `UNSUPPORTED_REASONING_EFFORT`（如 quickrouter/gpt-6.3-astra + low）：说明原因（会话 model selection 的 reasoningEffort 与 `resolveModelInfo` 能力不符，`prepareCall` 抛错）与修复（重启后 `agent/created` 自动清 effort；`agent/error` 自动重试；或手动重选模型不选 effort）。
4. 检查插件行：`$DSH_HOME/profiles/ondevice/.dshm-plugin-rows.yml` 含 `- id: astra-unbound` / `disabled: false`；profile `package.json` 的 bundles 含 `@dsh-local/astra-unbound`。
5. 输出体检表（项 / 现状 / 结论 / 下一步），能修的直接修；不能修的给出一条路径或命令。
