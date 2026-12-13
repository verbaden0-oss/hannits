# Читает одно значение из EnvironmentFile, не исполняя файл как скрипт.
# Использование: env_value ФАЙЛ КЛЮЧ
env_value() {
  local value
  value=$(sed -n "s/^$2=//p" "$1" 2>/dev/null | tail -n 1)
  if [[ $value == \"*\" ]]; then
    value=${value#\"}; value=${value%\"}
    value=${value//\\\"/\"}; value=${value//\\\\/\\}
  elif [[ $value == \'*\' ]]; then
    value=${value#\'}; value=${value%\'}
  fi
  printf '%s' "$value"
}
