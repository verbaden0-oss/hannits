#!/usr/bin/env bash
# Один ночной проход: найти изменившиеся источники, поручить их ИИ, проверить результат.
# Запускается службой stride-brain от отдельного пользователя внутри песочницы systemd.
set -euo pipefail
vaults=/opt/obsidian/vaults
wiki="$vaults/мозг-наставника"
home=/opt/stride-brain
state=/var/lib/stride-brain
export HOME="$state" VAULTS_DIR="$vaults" MCP_INDEX_PATH="$state/vault-index.sqlite"
DEEPSEEK_API_KEY=$(cat "$CREDENTIALS_DIRECTORY/deepseek"); export DEEPSEEK_API_KEY
git config --global --replace-all safe.directory "$wiki"

# Отпечатки всех источников. Приватное, служебное и собственные страницы вики — не источники.
cd "$vaults"
find . -type d \( -name '.*' ! -name . -o -iname 30_Private -o -path './мозг-наставника/[!0]*' -o -path './мозг-наставника/10_Staging' \) -prune \
  -o -type f -name '*.md' ! -path './мозг-наставника/*.md' -printf '%P\0' > "$state/files" || true
find "./мозг-наставника/00_Raw" -type f -name '*.md' -printf 'мозг-наставника/00_Raw/%P\0' >> "$state/files"
sort -zu "$state/files" | xargs -0r sha256sum > "$state/manifest.new"

touch "$state/manifest"
changed=$(awk 'FILENAME==ARGV[1] { old[substr($0,67)]=$1; next }
  { p=substr($0,67); if (!(p in old)) print "added: " p; else if (old[p]!=$1) print "changed: " p; delete old[p] }
  END { for (p in old) print "removed: " p }' "$state/manifest" "$state/manifest.new" | sort)
week=$(TZ=Europe/Moscow date +%G-W%V)
do_lint=0
if [ "$(TZ=Europe/Moscow date +%u)" = 1 ] && [ "$(cat "$state/last-lint-week" 2>/dev/null || true)" != "$week" ]; then
  do_lint=1
fi
if [ -z "$changed" ] && [ "$do_lint" = 0 ]; then echo "brain: изменений нет, модель не вызывается"; exit 0; fi

task=update; if [ ! -s "$state/manifest" ]; then task=build; fi
cd "$wiki"
before=$(git rev-parse HEAD)
{
  cat "$home/tasks/$task.md"
  if [ "$do_lint" = 1 ] && [ "$task" = update ]; then echo; cat "$home/tasks/lint.md"; fi
  printf '\nTODAY: %s\nSOURCES:\n%s\n' "$(TZ=Europe/Moscow date +%F)" "$changed"
} > "$state/prompt.md"
echo "brain: задача $task, источников $(printf '%s' "$changed" | grep -c . || true)"
brain() { "$home/bin/bun" "$home/stride-brain.js" "$@"; }
brain run "$home/tasks/rules.md" < "$state/prompt.md"

for pass in 1 2 3; do
  code=0; problems=$(brain audit) || code=$?
  if [ "$code" = 0 ]; then echo "$problems"; break; fi
  # Код 2 — недочёты в базе; любой другой — сбой самой проверки.
  if [ "$code" != 2 ] || [ "$pass" = 3 ]; then echo "brain: база сохранена, но проверка не пройдена: $(printf '%s' "$problems" | tail -c 1500)"; exit 1; fi
  echo "brain: проверка нашла недочёты, исправляю (проход $pass)"
  printf 'TASK: REPAIR. The wiki audit found the problems below. Fix only them.\n%s\n' "$problems" | brain run "$home/tasks/rules.md"
done
if [ "$(git rev-parse HEAD)" = "$before" ]; then echo "brain: ИИ ничего не записал, повтор следующей ночью"; exit 1; fi
mv "$state/manifest.new" "$state/manifest"
if [ "$do_lint" = 1 ]; then printf '%s\n' "$week" > "$state/last-lint-week"; fi
echo "brain: готово, коммитов $(git rev-list --count "$before..HEAD")"
