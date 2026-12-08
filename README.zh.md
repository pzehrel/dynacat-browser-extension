# Dynacat 浏览器扩展

[English](README.md)

在桌面浏览器的新标签页直接显示你自托管的 [Dynacat](https://github.com/Panonim/dynacat) 仪表盘。你仍可在地址栏输入网址或搜索。

## 安装扩展

1. 从 [GitHub Releases](https://github.com/pzehrel/dynacat-browser-extension/releases) 下载适合你浏览器的安装包。

   | 浏览器 | 安装包 | 扩展管理页面 |
   | --- | --- | --- |
   | Chrome | Chromium | `chrome://extensions` |
   | Edge | Chromium | `edge://extensions` |
   | Brave | Chromium | `brave://extensions` |
   | Vivaldi | Chromium | `vivaldi://extensions` |
   | Firefox 128 或更新版本 | Gecko | `about:debugging#/runtime/this-firefox` |

2. 打开表中对应的扩展管理页面。
3. 载入扩展。

   - 在 Chrome、Edge、Brave 或 Vivaldi 中，先解压安装包。启用 **开发者模式**，点击 **加载已解压的扩展程序**，选择包含 `manifest.json` 的目录。

     Vivaldi 还需要在 **标签页** 设置中找到 **新标签页**，勾选 **由扩展控制**（Controlled by Extension）。[Vivaldi 帮助](https://help.vivaldi.com/desktop/appearance-customization/extensions/#third-party)

   - 在 Firefox 中，点击 **临时载入附加组件**，选择下载的 ZIP 文件。[Firefox 临时安装说明](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/)

     重启 Firefox 后需要重新载入扩展。正式版 Firefox 的永久安装需要 Mozilla 签名的 `.xpi` 文件。[Mozilla 签名说明](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/)

## 连接 Dynacat

先确认浏览器能打开仪表盘。你或服务器管理员需要能修改 Dynacat 配置。[Dynacat 部署指南](https://github.com/Panonim/dynacat#installation)

1. 从浏览器工具栏的扩展菜单打开 Dynacat，点击 **复制扩展地址**。Firefox 会在单独的标签页打开设置。
2. 将下例中 `-` 后的地址换成刚复制的完整地址，再把这一项加入 `dynacat.yml` 的 `server.allowed-embed-hosts` 列表。保留已有条目，保存后让 Dynacat 重新加载配置。Firefox 的扩展地址以 `moz-extension://` 开头。

   ```yaml
   server:
     allowed-embed-hosts:
       - chrome-extension://<你的扩展 ID>
   ```

3. 在 Dynacat 设置中填写 **服务器地址**。使用 `http://` 或 `https://`，保留端口和路径前缀，例如 `https://dashboard.example.com:8443/dynacat`。点击 **保存**，按浏览器提示授权。

   Firefox 的授权覆盖所填协议和主机名下的所有端口。新标签页按你填写的地址加载。

4. 按 `Ctrl+T` 打开新标签页，macOS 上按 `⌘+T`。如果浏览器询问是否保留更改，选择保留。

## 常见问题

- **新标签页空白。** 在浏览器中直接打开服务器地址。如果能打开，核对 `server.allowed-embed-hosts` 是否包含复制的完整扩展地址。
- **登录页打不开。** 直接打开服务器地址登录，再刷新新标签页。
- **提示需要访问权限。** 打开 Dynacat 设置，重新保存服务器地址并授权。

## 开源协议

本扩展采用 [MIT 许可证](https://opensource.org/license/mit)。
