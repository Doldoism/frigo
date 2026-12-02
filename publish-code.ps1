$ErrorActionPreference = "Stop"

$repo = $PSScriptRoot
$head = Join-Path $repo "quartz\components\Head.tsx"

if (-not (Test-Path -LiteralPath $head)) {
    throw "Missing Head.tsx"
}

# Bump the cache-busting version whenever code is published.
$text = [System.IO.File]::ReadAllText($head, [System.Text.Encoding]::UTF8)
$pattern = 'fr-custom\.js"\)\s*\+\s*"\?v=(\d+)"'
$match = [regex]::Match($text, $pattern)
if ($match.Success) {
    $next = [int]$match.Groups[1].Value + 1
    $replacement = 'fr-custom.js") + "?v=' + $next + '"'
    $text = [regex]::Replace($text, $pattern, $replacement)
    [System.IO.File]::WriteAllText($head, $text, [System.Text.UTF8Encoding]::new($false))
    Write-Host "Bumped fr-custom.js cache version to v=$next"
}

Write-Host "1/3 Building the site..."
& npm.cmd run quartz -- build
if ($LASTEXITCODE -ne 0) {
    throw "Build failed. Nothing was committed."
}

Write-Host "2/3 Staging code and configuration files..."
$paths = @(
    "quartz/static/fr-custom.js",
    "quartz/styles/custom.scss",
    "quartz/components/Head.tsx",
    "quartz.config.yaml",
    "quartz/static/nav-order.txt",
    "quartz/static/icon.png",
    "quartz/static/favicon.ico",
    "quartz/static/sponsor",
    "quartz/static/fonts",
    "scripts",
    "package.json",
    "package-lock.json",
    "PUBLISHING.md",
    "publish.ps1",
    "publish-code.ps1",
    "source-path.txt"
)
$paths += (Get-ChildItem -LiteralPath $repo -Filter "*.cmd" -File | ForEach-Object { $_.Name })
& git -C $repo add -A -- $paths

$changes = & git -C $repo status --porcelain
if (-not $changes) {
    Write-Host "No code or configuration changes."
    exit 0
}

$stamp = Get-Date -Format "yyyy-MM-dd HH:mm"
Write-Host "3/3 Committing and pushing..."
& git -C $repo commit -m "code: $stamp"
if ($LASTEXITCODE -ne 0) {
    throw "git commit failed."
}
& git -C $repo push origin main
if ($LASTEXITCODE -ne 0) {
    throw "git push failed. The commit is local; fix access and run again."
}

Write-Host ""
Write-Host "Done. Cloudflare Pages will rebuild in 1-2 minutes."
