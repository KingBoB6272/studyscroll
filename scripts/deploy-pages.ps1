# Publishes StudyScroll to GitHub Pages (no git needed, only the GitHub CLI "gh").
# Usage, from the studyscroll folder:   powershell -ExecutionPolicy Bypass -File scripts\deploy-pages.ps1
# It runs the tests, then replaces the repo's main branch with this folder in one commit.
param(
  [string]$Repo = 'KingBoB6272/studyscroll',
  [string]$Message = "Publish StudyScroll $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

node --test
if ($LASTEXITCODE -ne 0) { throw 'Tests failed, so nothing was published' }

$body = Join-Path ([IO.Path]::GetTempPath()) "studyscroll-deploy-$PID.json"
function Invoke-Gh([string]$method, [string]$path, $data) {
  [IO.File]::WriteAllText($body, ($data | ConvertTo-Json -Depth 6 -Compress), (New-Object Text.UTF8Encoding $false))
  $out = gh api -X $method $path --input $body
  if ($LASTEXITCODE -ne 0) { throw "gh api $method $path failed" }
  return $out | ConvertFrom-Json
}

try {
  # The repo is public, so commits use GitHub's no-reply address, not the account's real email.
  $me = gh api user | ConvertFrom-Json
  $author = @{ name = $me.login; email = "$($me.id)+$($me.login)@users.noreply.github.com" }

  $tree = @()
  foreach ($f in Get-ChildItem $root -Recurse -File) {
    $rel = $f.FullName.Substring($root.Length + 1).Replace('\', '/')
    $blob = Invoke-Gh 'POST' "repos/$Repo/git/blobs" @{ content = [Convert]::ToBase64String([IO.File]::ReadAllBytes($f.FullName)); encoding = 'base64' }
    $tree += @{ path = $rel; mode = '100644'; type = 'blob'; sha = $blob.sha }
    Write-Host "uploaded $rel"
  }
  # Tells GitHub Pages to serve the files as they are.
  $empty = Invoke-Gh 'POST' "repos/$Repo/git/blobs" @{ content = ''; encoding = 'utf-8' }
  $tree += @{ path = '.nojekyll'; mode = '100644'; type = 'blob'; sha = $empty.sha }

  $head = gh api "repos/$Repo/git/ref/heads/main" | ConvertFrom-Json
  $newTree = Invoke-Gh 'POST' "repos/$Repo/git/trees" @{ tree = $tree }
  $commit = Invoke-Gh 'POST' "repos/$Repo/git/commits" @{ message = $Message; tree = $newTree.sha; parents = @($head.object.sha); author = $author; committer = $author }
  Invoke-Gh 'PATCH' "repos/$Repo/git/refs/heads/main" @{ sha = $commit.sha } | Out-Null
} finally {
  if (Test-Path $body) { Remove-Item $body }
}
$owner, $name = $Repo.Split('/')
Write-Host "Published. Live in a minute or two at https://$($owner.ToLower()).github.io/$name/"
