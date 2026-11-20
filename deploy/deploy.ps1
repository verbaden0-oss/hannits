# Деплой Stride на сервер владельца (задача 10).
#
# Запускать из корня проекта:
#   pwsh -File deploy\deploy.ps1
#
# Авторизация — ключ ~/.ssh/stop_protocol_deploy (алиас ssh «stopprotocol»),
# пароль не нужен. Перед первым запуском: в NPM (https://npm.proxmox.ge)
# создан прокси-хост hannits.duckdns.org -> http://192.168.5.67:8080 с SSL.
param(
  [string]$HostIp = '91.239.206.123',
  [int]$SshPort = 22200,
  [string]$SshUser = 'root',
  [string]$SshKey = "$env:USERPROFILE\.ssh\stop_protocol_deploy",
  [string]$RemoteDir = '/srv/stride',
  [string]$Domain = 'hannits.duckdns.org'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Get-Command bun -ErrorAction SilentlyContinue)) {
  if (Test-Path "$env:USERPROFILE\.bun\bin\bun.exe") {
    $env:PATH += ";$env:USERPROFILE\.bun\bin"
  } else {
    throw 'Bun не найден в PATH'
  }
}
if (-not (Get-Command scp -ErrorAction SilentlyContinue)) { throw 'scp не найден (нужен OpenSSH-клиент Windows)' }
if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) { throw 'ssh не найден (нужен OpenSSH-клиент Windows)' }
if (-not (Test-Path $SshKey)) {
  if (Test-Path "$env:USERPROFILE\.ssh\id_ed25519") {
    $SshKey = "$env:USERPROFILE\.ssh\id_ed25519"
  } else {
    throw "SSH-ключ не найден: $SshKey"
  }
}

Write-Host '== 1/4 Сборка (bun run build) =='
bun run build

Write-Host '== 2/4 Упаковка dist и исходников проекта =='
$tarDist = 'stride-dist.tar.gz'
$tarProject = 'stride-project.tar.gz'
if (Test-Path $tarDist) { Remove-Item $tarDist -Force }
if (Test-Path $tarProject) { Remove-Item $tarProject -Force }

tar -czf $tarDist -C dist .
tar --exclude="node_modules" --exclude="dist" --exclude=".git" --exclude="*.tsbuildinfo" --exclude="*.tar.gz" --exclude=".local/deploy" --exclude=".local/telegram" --exclude=".env" --exclude=".env.*" -czf $tarProject .

$common = @('-i', $SshKey, '-o', 'StrictHostKeyChecking=accept-new')
# Порт у ssh — флаг -p, у scp — -P (у scp -p значит «сохранить время файла»).
$sshOpts = @('-p', "$SshPort") + $common
$scpOpts = @('-P', "$SshPort") + $common
$target = "${SshUser}@${HostIp}"

Write-Host "== 3/4 Загрузка на ${target} =="
scp @scpOpts $tarDist $tarProject deploy\setup-server.sh deploy\setup-pocketbase.sh "${target}:${RemoteDir}/"

Write-Host '== 4/4 Распаковка, создание архивных копий и настройка nginx =='
$remote = @(
  "cd ${RemoteDir}",
  'mkdir -p backups',
  'TIMESTAMP=$(date +%Y%m%d_%H%M%S)',
  'if [ -d dist ]; then rm -rf dist.old && cp -r dist dist.old; fi',
  'rm -rf dist && mkdir dist',
  "tar --no-same-owner -xzf ${tarDist} -C dist",
  # `$TIMESTAMP — переменная bash на сервере, PowerShell не должен подставлять её сам.
  "cp ${tarDist} backups/stride-dist-`$TIMESTAMP.tar.gz",
  "cp ${tarDist} stride-dist-latest.tar.gz",
  "cp ${tarProject} backups/stride-project-`$TIMESTAMP.tar.gz",
  "cp ${tarProject} stride-project-latest.tar.gz",
  "rm -f ${tarDist} ${tarProject}",
  "bash setup-pocketbase.sh",
  "bash setup-server.sh"
) -join ' && '
ssh @sshOpts $target $remote

Remove-Item $tarDist, $tarProject -Force -ErrorAction SilentlyContinue
Write-Host "Готово. Проверьте: https://${Domain}"