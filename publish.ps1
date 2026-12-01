$ErrorActionPreference = "Stop"

$repo = $PSScriptRoot
$sourceFile = Join-Path $repo "source-path.txt"
$target = Join-Path $repo "content"

if (-not (Test-Path -LiteralPath $sourceFile)) {
    throw "Missing source-path.txt. Put the public Obsidian folder path in that file."
}
if (-not (Test-Path -LiteralPath $target)) {
    throw "Missing content folder: $target"
}

$source = [System.IO.File]::ReadAllText($sourceFile, [System.Text.Encoding]::UTF8).Trim()
if (-not (Test-Path -LiteralPath $source)) {
    throw "Public notes folder not found: $source"
}

$sourceCount = (Get-ChildItem -LiteralPath $source -Recurse -File | Measure-Object).Count
if ($sourceCount -lt 10) {
    throw "Only $sourceCount files found. Stopping to avoid wiping the website content."
}

Write-Host "1/3 Syncing public notes to Quartz content..."
Write-Host "Source: $source"
Write-Host "Target: $target"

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
    throw "Sync failed. Robocopy exit code: $robocopyCode"
}

Write-Host "2/3 Committing to Git..."
& git -C $repo add -A content quartz/static/nav-order.txt
$changes = & git -C $repo status --porcelain content quartz/static/nav-order.txt
if ($changes) {
    $stamp = Get-Date -Format "yyyy-MM-dd HH:mm"
    & git -C $repo commit -m "publish: $stamp"
    if ($LASTEXITCODE -ne 0) {
        throw "git commit failed. Check Git identity and login."
    }
    Write-Host "Committed: publish: $stamp"
} else {
    Write-Host "No content changes; checking whether a push is needed."
}

Write-Host "3/3 Pushing to GitHub..."
& git -C $repo push origin main
if ($LASTEXITCODE -ne 0) {
    throw "git push failed. Check network and GitHub access, then run this script again."
}

Write-Host ""
Write-Host "Done. Cloudflare Pages will rebuild in 1-2 minutes."
Write-Host "Site: https://frigo.doldo.top"
