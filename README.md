# Dynacat 浏览器扩展

在桌面浏览器的新标签页直接显示 Dynacat 网页。页面内容、布局和操作由 Dynacat 提供。

## 安装

### Chrome、Edge、Brave、Vivaldi（Chromium）

1. 从 [GitHub Releases](https://github.com/pzehrel/dynacat-browser-extension/releases) 下载并解压 `dynacat-browser-extension-chromium.zip`，或按下方步骤构建扩展。`v0.1.0` 的包名是 `dynacat-browser-extension.zip`。
2. 打开对应的扩展管理地址，启用「开发者模式」，选择「加载已解压的扩展程序」，然后选择包含 `manifest.json` 的目录。自行构建时选择 `dist/chromium/`。

   | 浏览器 | 扩展管理地址 |
   | --- | --- |
   | Chrome | `chrome://extensions` |
   | Edge | `edge://extensions` |
   | Brave | `brave://extensions` |
   | Vivaldi | `vivaldi://extensions` |

3. 在 Vivaldi 中打开「设置 → 标签页 → 新标签页」，勾选「由扩展控制」（Controlled by Extension）。

### Firefox（Gecko）

1. 使用桌面 Firefox 128 或以上版本。从 [GitHub Releases](https://github.com/pzehrel/dynacat-browser-extension/releases) 获取 `dynacat-browser-extension-gecko.zip`，或运行 `pnpm build:firefox` 自行构建。
2. 打开 `about:debugging#/runtime/this-firefox`，点击「临时载入附加组件」，选择 ZIP 文件。自行构建时选择 `dist/gecko/manifest.json`。
3. 打开新标签页。如果 Firefox 提示新标签页已更改，选择「保留更改」。从工具栏点击 Dynacat 会打开设置标签页。

重启 Firefox 后需要重新临时载入。正式版 Firefox 的永久安装需要 [Mozilla 签名](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/)的 XPI。

### 连接 Dynacat

1. 从浏览器工具栏打开 Dynacat，点击「复制扩展地址」，将地址加入 Dynacat 的允许嵌入列表。
2. 填写服务器地址，保留站点的端口和路径前缀，然后保存并授权。
3. 按 `Ctrl+T` 或 macOS 上的 `⌘+T` 打开新标签页。可以直接在地址栏输入网址或搜索。

把复制的地址加到 Dynacat 配置已有的 `server` 项中，并让服务器重新加载配置。

```yaml
server:
  allowed-embed-hosts:
    - chrome-extension://你的扩展ID
```

Firefox 复制的地址以 `moz-extension://` 开头。请粘贴完整地址。Firefox 的授权覆盖该协议和主机的所有端口，页面仍从填写的端口加载。

如果登录页无法嵌入，先在浏览器打开已配置的服务器地址并登录，再刷新新标签页。

Dynacat 网页随服务器更新，刷新新标签页即可查看。

## 构建和检查

使用 Node.js 22.13+ 或 24.x，以及 pnpm 12.16.1。GitHub Actions 使用 Node.js 24。

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm build
pnpm build:firefox
```

`pnpm check` 运行 ESLint、TypeScript 检查和 Vitest。`pnpm build` 输出到 `dist/chromium/`，`pnpm build:firefox` 输出到 `dist/gecko/`。

- `pnpm lint:fix` 自动修复支持修复的风格问题。
- `pnpm test:watch` 监听变更并重新运行测试。
- `pnpm build:watch` 监听变更并重新构建。
