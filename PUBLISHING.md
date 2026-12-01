# 文库发布说明（方案 B）

## 日常怎么写、怎么发布

1. 在 Obsidian 里正常写公开文件夹：
   `E:\道尔多冷冻库壹号\02 法藏\02 闻慧\中药与方剂`
2. 保存笔记。
3. 双击仓库里的 **`发布文库.cmd`**。
4. 等窗口显示“完成”，Cloudflare Pages 会在 1–2 分钟内自动更新：
   `https://frigo.doldo.top`

不需要手动复制、不需要打开 Git、不需要构建。

## 脚本做了什么

- 把公开文件夹镜像同步到 `content`；
- 排除 `.obsidian`、`.trash`、`.DS_Store`；
- 把 `content` 的变化提交到 Git；
- 推送到 `Doldoism/frigo` 的 `main` 分支；
- GitHub 推送后，Cloudflare Pages 自动重新构建。

## 边界

- 只有公开文件夹里的内容会被同步；私人笔记只要不放在这个文件夹，就不会被发布。
- 在公开文件夹里删除/改名笔记，网站也会同步删除/改名；相关链接可能失效。
- 图片等附件放在公开文件夹里即可，会一起同步。
- 第一次运行可能弹出 GitHub 登录，登录一次即可。
- 如果脚本报错，窗口不要马上关，把红字发给我。

## 左栏自定义顺序

顺序只在仓库里维护，不改 Obsidian 笔记：

`quartz/static/nav-order.txt`

- 每行一个笔记文件名，不带 `.md`；
- 行的先后就是左栏从上到下的顺序；
- 没有写进文件的笔记，会自动排在下面，按原来的标题顺序；
- 不用写数字，也不用改笔记的 frontmatter；
- 改完这个文件后，双击 `发布文库.cmd` 一起提交。

`上一篇 / 下一篇` 也按这个文件排，不需要另外维护。

## 本地预览（可选）

如果只想在本机看效果，在 `refrigeratory` 目录运行：

```powershell
node .\quartz\bootstrap-cli.mjs build --serve
```

然后打开 `http://localhost:8080/`。

## 上线设置（Cloudflare Pages）

- 仓库：`Doldoism/frigo`
- 分支：`main`
- Build command：`npm run quartz -- build`
- Output directory：`public`
- Node：22（仓库已有 `.node-version`）
- 自定义域：`frigo.doldo.top`

## 第一次推送前：GitHub 部署密钥

这台电脑已经生成了一个只对 `frigo` 仓库有写权限的 SSH 部署密钥。

1. 打开 GitHub 仓库 → Settings → Deploy keys → Add deploy key。
2. Title 随便填，比如 `Doldo Windows`。
3. 粘贴公钥（私钥不要外发）：

```text
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAINXTf89h0kD7ug81uoBw1y24M5o4vuGdSlMGKpS/+WzK doldo-frigo-deploy
```

4. 勾选 **Allow write access**。
5. 点 Add key。

添加后告诉我，我执行第一次推送；以后 `发布文库.cmd` 就能直接推送。

