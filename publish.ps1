# 方案 B 发布脚本：把 Obsidian 公开文件夹同步到 Quartz，再推送到 GitHub。
# 日常使用：双击同目录的“发布文库.cmd”，不需要手动复制或提交。

$ErrorActionPreference = "Stop"

$repo = $PSScriptRoot
$source = "E:\道尔多冷冻库壹号\02 法藏\02 闻慧\中药与方剂"
$target = Join-Path $repo "content"

if (-not (Test-Path -LiteralPath $source)) {
    throw "找不到公开笔记文件夹：$source"
}
if (-not (Test-Path -LiteralPath $target)) {
    throw "找不到 Quartz 的 content 文件夹：$target"
}

$sourceCount = (Get-ChildItem -LiteralPath $source -Recurse -File | Measure-Object).Count
if ($sourceCount -lt 10) {
    throw "公开笔记文件夹里只有 $sourceCount 个文件，数量异常，已停止，避免误删网站内容。"
}

Write-Host "1/3 同步公开笔记到 Quartz content ..."
Write-Host "来源：$source"
Write-Host "目标：$target"

$robocopyArgs = @(
    $source,
    $target,
    "/MIR",
    "/XD", ".obsidian", ".trash",
    "/XF", ".DS_Store",
    "/NFL", "/NDL", "/NJH", "/NJS"
)
& robocopy @robocopyArgs
$robocopyCode = $LASTEXITCODE
if ($robocopyCode -ge 8) {
    throw "同步失败，robocopy 退出码：$robocopyCode"
}

Write-Host "2/3 提交到 Git ..."
& git -C $repo add -A content quartz/static/nav-order.txt
$changes = & git -C $repo status --porcelain content quartz/static/nav-order.txt
if ($changes) {
    $stamp = Get-Date -Format "yyyy-MM-dd HH:mm"
    & git -C $repo commit -m "publish: $stamp"
    if ($LASTEXITCODE -ne 0) {
        throw "git commit 失败。请检查 Git 是否已登录、提交身份是否配置。"
    }
    Write-Host "已提交：publish: $stamp"
} else {
    Write-Host "公开笔记没有变化，只检查是否需要推送。"
}

Write-Host "3/3 推送到 GitHub ..."
& git -C $repo push origin main
if ($LASTEXITCODE -ne 0) {
    throw "git push 失败。请检查网络和 GitHub 登录；修复后重新双击本脚本即可。"
}

Write-Host ""
Write-Host "完成。Cloudflare Pages 会在 1-2 分钟内自动重新构建。"
Write-Host "网站：https://frigo.doldo.top"
