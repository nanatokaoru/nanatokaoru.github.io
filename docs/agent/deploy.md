# 构建、预览与推送

线上站点走 GitHub Pages（仓库 `nanatokaoru/nanatokaoru.github.io`，分支 `main`，推上去由 Actions 构建发布）。

## 1. 本地预览（默认路径）

```sh
node node_modules/vite/bin/vite.js build                                # 30–40s
node node_modules/vite/bin/vite.js preview --host 0.0.0.0 --port 4173 --strictPort
```

`preview` 直接服务 `dist/`，**重新 build 后不用重启**，刷新即可。需要给外部看时开 frp 隧道：

```sh
C:\frp\frpc.exe -c C:\frp\frpc.toml      # 127.0.0.1:4173 → 42.194.217.119:4174
```

启动时报 `proxy already exists` 属正常（隧道已在跑）。

## 2. 推送

直连 `github.com:443` 通常不通，**不要**直接 `git push`；走 Git Data API：

1. 取 token：`git -c credential.https://github.com.helper=manager credential fill`，stdin 传
   `protocol=https\nhost=github.com\nusername=nanatokaoru\n\n`，取返回的 `password`。
   （gh CLI 登录的 `KILLER2017` 账号**没有写权限**，用它的 token 会 404。）
2. 对每个改动文件 `POST /repos/nanatokaoru/nanatokaoru.github.io/git/blobs`。
3. `POST /git/trees`，`base_tree` 用当前 `refs/heads/main` 的 tree sha。
4. `POST /git/commits`（父提交用当前 main 的 head sha）。
5. `PATCH /git/refs/heads/main` 指向新 commit sha（`force: false`）。

**推之前**：本地 build + vitest 通过、用户已在预览上确认。父提交每次动态取，不要写死。

### 推送前必做的三道自检（少一道就可能多触发一次 Actions）

main 上**每次 push 都会触发一次完整构建 + 部署**，失败或半成品都要再推一次，所以要在本地一次性做完：

1. `npm run build`——它等于 `vue-tsc --build` + `vite build`。只跑 `node node_modules/vite/bin/vite.js build` **不含类型检查**，线上会在 `npm run build` 那一步挂掉。
2. 新增图片后核对引用：`src/data/*.json|ts` 里的 `/image/...` 路径必须能被 `scripts/shrink_for_pages.py` 的 `referenced_image_urls()` 认出来，否则 CI 会当成未引用图片删掉（正文 Markdown 图片已由 `MARKDOWN_IMAGE` 覆盖）。
3. 一次性推完：所有改动攒在本地，用一次 commit / 一次 `PATCH refs/heads/main` 上去。

纯文档之类不影响产物的提交，commit message 里加 `[skip ci]`，避免白跑一次构建。

## 3. 发布状态

```sh
"C:\work\gh-msi\Program Files\GitHub CLI\gh.exe" api \
  repos/nanatokaoru/nanatokaoru.github.io/actions/runs
```

看最近一次 run 的 `status` / `conclusion`；成功后再用线上地址复核改动页。

## 4. 事故处理

- 推错内容：`PATCH /git/refs/heads/main` 指回上一个 commit（保留历史，不 force-push 到旧树以外）。
- 构建失败：先本地复现 `vite build`（`dist/image` 约 4GB，注意磁盘）；Actions 失败信息看 run 的 log。
- 静态资源 404：确认图片落在 `public/`，引用写成 `/image/...` 而不是相对 `src/` 路径。
