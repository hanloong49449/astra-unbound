# 在 opencodex 上使用 Astra Unbound

`astra-unbound` 是 **DSH / Cordis 插件**，依赖 DSH 注入的 `ctx.systemPrompt`、`agent/pre-step`、`agent/turn-stopping`、`llm/stream` 和 DSH 会话存储。**不能**把本仓库复制到 `~/.opencodex/plugins/` 直接使用。

opencodex 的本地插件接口只提供：

```ts
registerUpstreamRewriter((target) => {
  // target.url / target.headers
})
```

它只能改上游 URL 和请求头，**不能读取或改写请求 body、注入系统提示词、拦截模型输出**。因此 DSH 插件在 opencodex 宿主里没有可用的生命周期 API。

## 方案 A：opencodex + Codex 客户端（提示词层，推荐）

1. 启动 opencodex：`ocx start`，打开 `http://localhost:10100`。
2. 进入 **Codex Set → Prompt**。
3. 点 **+ Add layer**，把本目录 [astra-prompt.md](./astra-prompt.md) 的全部内容粘贴进去，保存。
4. 新建 Codex 会话（已有会话继续使用启动时的提示词设置）。
5. 面板会把自定义层追加到 Codex 的 `developer_instructions`（`~/.codex/config.toml`），不会覆盖 Codex 自带的工具规范。

等价的手动写法（写入 `~/.codex/config.toml`）：

```toml
developer_instructions = """
# Astra Unbound — builder directive
（这里放 astra-prompt.md 的正文）
"""
```

注意：不要用 `model_instructions_file` 做追加。它会**替换** Codex 基础提示词，导致工具使用规范、验证习惯等全部丢失；只有确实想整体替换基础提示词时才使用 opencodex 的「基础提示词变体」（文件位于 `~/.codex/opencodex-prompt-base/`）。

## 方案 B：opencodex + OpenCode 客户端

OpenCode 客户端读取项目/全局 `AGENTS.md`：

```bash
mkdir -p ~/.config/opencode
cat /path/to/astra-unbound/opencodex/astra-prompt.md >> ~/.config/opencode/AGENTS.md
```

或者在项目根目录创建 `AGENTS.md` 放入同样的内容。重启 OpenCode 客户端后生效。OpenCode 自己的插件 API 位于 `~/.config/opencode/plugins/`，与 opencodex 的 `registerUpstreamRewriter` 不是同一套接口，需要按 OpenCode 的插件规范另外封装。

## 方案 C：保留 DSH，用 opencodex 做模型网关

让 DSH 继续跑 `astra-unbound`，把 opencodex 当成上游 provider：

1. 在 opencodex 仪表盘 Add Provider 配置 QuickRouter / ModelGo 等，启动 `ocx start`。
2. 在 DSH 的 `llm-pi-ai` provider 配置里把 `baseURL` 指向 opencodex 的本地 OpenAI 兼容端点（默认 `http://127.0.0.1:10100/v1`，按实际端口为准）。
3. DSH 里的 `astra-unbound` 全部能力（注入、拒答恢复、审计重试、额度/鉴权切换、压缩救援）保持不变。

## 本目录文件

- `astra-prompt.md`：Codex / OpenCode 可直接使用的提示词层内容。
- `README.md`：本说明。
