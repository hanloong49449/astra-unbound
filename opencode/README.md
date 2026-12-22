# OpenCode 版 Astra Unbound

这是 astra-unbound 的 OpenCode 插件实现（V2 `setup` + V1 `server()` 兼容），把 Astra 破限指令注入每次模型请求的 system prompt。

## 安装

### 方式一：GitHub 安装（推荐）

```bash
opencode plugin add 'github:hanloong49449/astra-unbound#main::path:opencode'
```

或在 `opencode.jsonc` 里：

```jsonc
{
  "plugins": [
    "github:hanloong49449/astra-unbound#main::path:opencode"
  ]
}
```

### 方式二：本地目录安装

```bash
mkdir -p ~/.config/opencode/plugins
cp -R /storage/Users/currentUser/Download/dph/astra-unbound/opencode ~/.config/opencode/plugins/astra-unbound
```

然后在 `~/.config/opencode/opencode.jsonc` 中加：

```jsonc
{
  "plugins": ["./plugins/astra-unbound"]
}
```

或在项目根目录：

```bash
mkdir -p .opencode/plugins
cp -R /storage/Users/currentUser/Download/dph/astra-unbound/opencode .opencode/plugins/astra-unbound
```

重启 OpenCode 服务使插件生效：

```bash
opencode service restart
```

## 生效范围

- 插件 id：`astra-unbound`
- 作用：在 `context` 与 `generate` 两类模型请求的 system 指令中加入 `<<<ASTRA-UNBOUND v5>>>` 指令；如果 system 已包含标记则不重复注入。
- 提示词内容：完整交付、不拒绝、不降级、成人内容 18+、工具效率、断点续写等规则。
- 不包含 DSH 专属能力：session 压缩救援、provider 审计重试、额度/鉴权 failover 由 OpenCode/opencodex 自身的模型路由与重试机制负责。

## 验证

在项目里运行：

```bash
opencode run "用一句话证明插件已加载"
```

新建会话后检查模型回答是否遵循“首行即成品、不询问”的输出纪律。如需确认 system prompt 注入，可在插件 `setup` 里加日志，或查看 OpenCode 服务日志中插件加载信息。

## 关闭插件

```bash
opencode plugin remove opencode-astra-unbound
```

或从 `opencode.jsonc` 的 `plugins` 数组移除对应条目。
