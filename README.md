# bilibili-following-cleaner

一个在 Bilibili 个人空间关注页运行的批量取关脚本，支持按分组名排除账号，并提供预演模式。

## 文件说明

- `bilibili-unsub.js`：主脚本（复制到浏览器控制台执行）

## 使用方法

1. 打开你的 Bilibili 个人空间关注页（例如：`https://space.bilibili.com/<你的UID>/relation/follow`）。
2. 按 `F12` 打开开发者工具，切到 `Console`。
3. 先编辑脚本里的 `config` 参数：
   - `excludeGroupNames`：不取关的分组名（支持包含匹配）。
   - `maxPages`：最多抓取多少页关注列表。
   - `maxUnfollow`：最多取关多少个账号。
   - `dryRun`：`true` 为预演（不真实取关），`false` 为真实执行。
4. 将 `bilibili-unsub.js` 全部复制到控制台执行。
5. 先用 `dryRun: true` 检查输出结果，确认无误后改为 `false` 再执行。

## 注意事项

- 仅在你自己的账号页面使用，并自行承担操作风险。
- Bilibili 接口可能变更，脚本需按实际返回结构调整。
- 建议小批量运行，避免短时间内频繁请求。
