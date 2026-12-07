# Dynacat 浏览器扩展

在 Chrome 新标签页查看 Dynacat 仪表盘。打开新标签页后，可以直接在地址栏输入网址或搜索。

## 安装

1. 构建扩展。
2. 打开 `chrome://extensions`，启用「开发者模式」，选择「加载已解压的扩展程序」，然后选择 `dist/`。
3. 在 Chrome 工具栏的「扩展程序」菜单中点击 Dynacat。填写服务器地址，保留站点的路径前缀，然后保存并授权。
4. 按 `Ctrl+T` 打开新标签页。可以在「扩展程序」菜单中将 Dynacat 固定到工具栏。

若服务器要求登录，点击「登录 Dynacat」，在原网页登录后回到新标签页重试。点击仪表盘内的编辑图标可在原网页打开配置。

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
