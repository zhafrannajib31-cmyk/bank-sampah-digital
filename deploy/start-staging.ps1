param(
  [switch]$ValidateOnly,
  [string]$EnvFile = (Join-Path $PSScriptRoot '.env.staging')
)

$root = Split-Path -Parent $PSScriptRoot

if (Test-Path $EnvFile) {
  foreach ($line in Get-Content $EnvFile) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') {
      [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim('"', "'"))
    }
  }
}

$required = @('DATABASE_URL', 'JWT_SECRET', 'CORS_ORIGINS', 'NEXT_PUBLIC_API_URL')
$missing = @($required | Where-Object { [string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($_)) })
if ($missing.Count -gt 0) {
  throw "Environment wajib belum diisi: $($missing -join ', '). Salin deploy/.env.staging.example ke deploy/.env.staging."
}

$beDir = Join-Path $root 'be-bsd'
$feDir = Join-Path $root 'fe-bsd'

if ($ValidateOnly) {
  Write-Host "Validasi OK. FE :3000 -> $($env:NEXT_PUBLIC_API_URL) | BE :3001 | CORS: $($env:CORS_ORIGINS)"
  return
}

Push-Location $beDir
try {
  & npx prisma generate
  if ($LASTEXITCODE -ne 0) { throw 'prisma generate gagal.' }
  & npx prisma migrate deploy
  if ($LASTEXITCODE -ne 0) { throw 'prisma migrate deploy gagal.' }
  $env:PORT = '3001'
  & npm run build
  if ($LASTEXITCODE -ne 0) { throw 'build BE gagal.' }
  Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', 'npm', 'run', 'start') -WorkingDirectory $beDir -WindowStyle Hidden | Out-Null
} finally {
  Pop-Location
}

Push-Location $feDir
try {
  & npm run build
  if ($LASTEXITCODE -ne 0) { throw 'build FE gagal.' }
} finally {
  Pop-Location
}

Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', 'npm', 'run', 'start', '--', '-p', '3000') -WorkingDirectory $feDir -WindowStyle Hidden | Out-Null

Write-Host 'BE :3001 dan FE :3000 dimulai. Cek GET http://localhost:3001/health.'
