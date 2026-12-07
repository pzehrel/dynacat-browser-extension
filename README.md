# Dynacat 浏览器扩展

仓库已具备 Chrome Manifest V3 构建和检查工具。新标签页、服务器设置和仪表盘的设计见功能计划。

## 构建和检查

使用 Node.js 22.13+ 或 24.x，以及 pnpm 12.16.1。GitHub Actions 使用 Node.js 24。

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm build
```

`pnpm check` 运行 ESLint、TypeScript 检查和 Vitest。测试在临时目录构建，核对产物的 Manifest V3、版本号和 HTML 入口。`pnpm build` 输出到 `dist/`。

- `pnpm lint:fix` 自动修复支持修复的风格问题。
- `pnpm test:watch` 监听变更并重新运行测试。
- `pnpm build:watch` 监听变更并重新构建。

## 设计资料

- [Dynacat 源码与兼容性记录](docs/dynacat-compatibility.md)
- [功能计划和架构](docs/extension-plan.md)
