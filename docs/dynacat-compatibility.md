# Dynacat 源码与兼容性

调研以 [上游提交 `07781b5`](https://github.com/Panonim/dynacat/commit/07781b5c9218e545d598ccb1b26560dac6d6bc52) 为基准，并对用户部署进行了只读检查。部署返回首页、页面内容、组件内容和事件流，`/api/v1/pages` 返回 404。

| 请求 | 数据与用途 | 上游源码 |
| --- | --- | --- |
| `GET /`、`GET /{page}` | 首页使用配置中的第一个页面。页面文档提供标题、slug、导航和动态刷新配置。 | [路由与模板](https://github.com/Panonim/dynacat/blob/07781b5/internal/dynacat/dynacat.go#L628-L659)、[页面元数据](https://github.com/Panonim/dynacat/blob/07781b5/internal/dynacat/templates/document.html)、[导航](https://github.com/Panonim/dynacat/blob/07781b5/internal/dynacat/templates/page.html) |
| `GET /api/pages/{page}/content/` | 返回首屏组件、有序分栏和每个组件的显示内容。 | [页面处理器](https://github.com/Panonim/dynacat/blob/07781b5/internal/dynacat/dynacat.go#L660-L700)、[分栏模板](https://github.com/Panonim/dynacat/blob/07781b5/internal/dynacat/templates/page-content.html) |
| `GET /api/widgets/{id}/content/` | 返回单个组件。首次加载延迟组件和定期刷新时使用。 | [组件处理器](https://github.com/Panonim/dynacat/blob/07781b5/internal/dynacat/dynacat.go#L765-L803)、[组件属性](https://github.com/Panonim/dynacat/blob/07781b5/internal/dynacat/templates/widget-base.html) |
| `GET /api/sse/updates` | `widget-update` 事件携带 `widgetId` 和组件片段。 | [事件流](https://github.com/Panonim/dynacat/blob/07781b5/internal/dynacat/sse.go#L297-L429)、[浏览器更新逻辑](https://github.com/Panonim/dynacat/blob/07781b5/internal/dynacat/static/js/page.js) |

文档化的 JSON API 默认关闭。它省略书签等配置项，并且缺少日历和自定义 API 组件的展示数据。网页的读取接口在默认配置下可用。组件模板中的列表、标题、图片和链接可转换为本地元素，分组可转换为本地标签页。日历模板提供一周起始日，日期与月份切换在浏览器中计算。[JSON API 文档](https://github.com/Panonim/dynacat/blob/07781b5/docs/docs/api.md) · [日历模板](https://github.com/Panonim/dynacat/blob/07781b5/internal/dynacat/templates/calendar.html) · [分组模板](https://github.com/Panonim/dynacat/blob/07781b5/internal/dynacat/templates/group.html)

Dynacat 在网页上完成密码和 OIDC 登录，通过 `SameSite=Strict` 会话 Cookie 授权。独立 Chrome 探针验证了站点授权、带 Cookie 的读取请求和事件流。部署在反向代理子路径时，接口和资源路径使用相同前缀。上游为编辑与组件管理提供独立的写入路径。[Dynacat 登录实现](https://github.com/Panonim/dynacat/blob/07781b5/internal/dynacat/auth.go) · [反向代理路径](https://github.com/Panonim/dynacat/blob/07781b5/docs/docs/configuration.md#base-url) · [Chrome 扩展的 Cookie 行为](https://developer.chrome.com/docs/extensions/develop/concepts/storage-and-cookies#partitioning_and_samesite_behavior)
