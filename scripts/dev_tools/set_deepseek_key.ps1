# scripts/dev_tools/set_deepseek_key.ps1
# Удобная и безопасная установка ключа DeepSeek на сервер и локально.

[CmdletBinding()]
param(
  [Parameter(Mandatory = $false)]
  [string]$Key
)

if (-not $Key) {
  $raw = Read-Host "Вставьте ключ DeepSeek (начинается с sk-)"
  $Key = $raw.Trim()
}

if (-not $Key) {
  Write-Error "Ключ не может быть пустым."
  exit 1
}

$SshKey = "$env:USERPROFILE\.ssh\stop_protocol_deploy"
$HostIp = "91.239.206.123"
$SshPort = 22200

Write-Host "`n[1/3] Запись ключа в /srv/stride/telegram/coach.env на сервере..." -ForegroundColor Cyan

$remoteCommand = "sed -i 's/^DEEPSEEK_API_KEY=.*/DEEPSEEK_API_KEY=$Key/' /srv/stride/telegram/coach.env && chown stride-telegram:stride-telegram /srv/stride/telegram/coach.env && chmod 600 /srv/stride/telegram/coach.env && systemctl restart stride-telegram"

ssh -i $SshKey -p $SshPort -o BatchMode=yes root@$HostIp $remoteCommand

if ($LASTEXITCODE -eq 0) {
  Write-Host "   Ключ записан на сервере, служба stride-telegram перезапущена!" -ForegroundColor Green
} else {
  Write-Error "Ошибка при обновлении на сервере."
  exit 1
}

Write-Host "`n[2/3] Проверка статуса службы на сервере..." -ForegroundColor Cyan
ssh -i $SshKey -p $SshPort -o BatchMode=yes root@$HostIp "systemctl is-active stride-telegram"

Write-Host "`n[3/3] Настройка локального окружения для бенчмарка (coach_eval.ts)..." -ForegroundColor Cyan
$envPath = Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) ".env"
$lines = @()
if (Test-Path $envPath) {
  $lines = Get-Content $envPath | Where-Object { -not ($_ -match "^(DEEPSEEK_API_KEY|COACH_EVAL_KEY)=") }
}
$lines += "DEEPSEEK_API_KEY=$Key"
$lines += "COACH_EVAL_KEY=$Key"
Set-Content -Path $envPath -Value $lines -Encoding utf8
Write-Host "   Локальный .env обновлен (файл в .gitignore, защищен от git)." -ForegroundColor Green

Write-Host "`nГотово! Ключ активирован." -ForegroundColor Green
Write-Host "Чтобы протестировать качество ответов живой модели, запусти: bun scripts/dev_tools/coach_eval.ts" -ForegroundColor Gray
