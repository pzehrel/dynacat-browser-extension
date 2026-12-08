# Dynacat 浏览器扩展

在 Chrome 新标签页直接显示 Dynacat 网页。页面内容、布局和操作由 Dynacat 提供。

## 安装

1. 从 [GitHub Releases](https://github.com/pzehrel/dynacat-browser-extension/releases) 下载并解压 `dynacat-browser-extension.zip`，或按下方步骤构建扩展。
2. 打开 `chrome://extensions`，启用「开发者模式」，选择「加载已解压的扩展程序」，然后选择解压后包含 `manifest.json` 的目录。自行构建时选择 `dist/`。
3. 在 Chrome 工具栏的「扩展程序」菜单中打开 Dynacat，点击「复制扩展地址」，将地址加入 Dynacat 的允许嵌入列表。
4. 填写服务器地址，保留站点的路径前缀，然后保存并授权。
5. 按 `Ctrl+T` 打开新标签页。可以直接在地址栏输入网址或搜索。

把复制的地址加到 Dynacat 配置已有的 `server` 项中，并让服务器重新加载配置。

```yaml
server:
  allowed-embed-hosts:
    - chrome-extension://你的扩展ID
```

如果登录页无法嵌入，先在浏览器打开已配置的服务器地址并登录，再刷新新标签页。

Dynacat 网页随服务器更新，刷新新标签页即可查看。

## 构建和检查

使用 Node.js 22.13+ 或 24.x，以及 pnpm 12.16.1。GitHub Actions 使用 Node.js 24。

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm build
```

`pnpm check` 运行 ESLint、TypeScript 检查和 Vitest。`pnpm build` 输出到 `dist/`。

- `pnpm lint:fix` 自动修复支持修复的风格问题。
- `pnpm test:watch` 监听变更并重新运行测试。
- `pnpm build:watch` 监听变更并重新构建。
