#!/usr/bin/env bash
# Запускается от root через ExecStartPost=+ после прохода stride-brain.
# Публикует один бережный фокусный вопрос из 10_Staging/open-loop.md в agent_loops,
# сохраняя строгую песочницу stride-brain (InaccessiblePaths=/srv).
set -euo pipefail

LOOP_FILE="/opt/obsidian/vaults/мозг-наставника/10_Staging/open-loop.md"
STAMP_FILE="/var/lib/stride-brain/last-published-loop"
DB_PATH="/srv/stride/telegram/data/notifications.sqlite"
source /srv/stride/mcp/env-value.sh
USER_ID=$(env_value /srv/stride/telegram/telegram.env COACH_NOTES_OWNER_ID)
[ -n "$USER_ID" ] || { echo "publish-loop: COACH_NOTES_OWNER_ID is not set" >&2; exit 1; }

[ -f "$LOOP_FILE" ] || exit 0
[ -s "$LOOP_FILE" ] || exit 0

cur_hash=$(sha256sum "$LOOP_FILE" | awk '{print $1}')
prev_hash=$(cat "$STAMP_FILE" 2>/dev/null || true)
if [ "$cur_hash" = "$prev_hash" ]; then
  exit 0
fi

python3 - "$LOOP_FILE" "$DB_PATH" "$USER_ID" "$STAMP_FILE" "$cur_hash" <<'PY'
import sys, re, sqlite3, hashlib, datetime

loop_file, db_path, user_id, stamp_file, cur_hash = sys.argv[1:6]
with open(loop_file, "r", encoding="utf-8") as f:
    raw = f.read().strip()

when_kind = "tomorrow"
body = raw
if raw.startswith("---"):
    parts = raw.split("---", 2)
    if len(parts) == 3:
        fm, body = parts[1], parts[2].strip()
        m = re.search(r"^\s*when\s*:\s*(tonight|tomorrow|later)\s*$", fm, re.M)
        if m:
            when_kind = m.group(1)

lines = [ln.strip() for ln in body.splitlines() if ln.strip() and not ln.strip().startswith("#")]
question = re.sub(r"[*_`]+", "", lines[0] if lines else "").strip()
question = re.sub(r"\s+", " ", question)

banned = ("слабак", "лузер", "позор", "ничтожество", "жалкий")
letters = re.findall(r"[A-Za-zА-Яа-яЁё]", question)
cyr = re.findall(r"[А-Яа-яЁё]", question)
cyr_ratio = (len(cyr) / len(letters)) if letters else 0.0

def save_stamp():
    with open(stamp_file, "w", encoding="utf-8") as sf:
        sf.write(cur_hash + "\n")

if not (10 <= len(question) <= 115) or cyr_ratio < 0.65 or any(b in question.lower() for b in banned):
    print(f"publish-loop: rejected invalid question (len={len(question)}, cyr={cyr_ratio:.2f})")
    save_stamp()
    sys.exit(0)

now_utc = datetime.datetime.now(datetime.timezone.utc)
now_ms = int(now_utc.timestamp() * 1000)
tz_offset = datetime.timedelta(hours=3)
local = now_utc + tz_offset

if when_kind == "tonight":
    if local.hour < 18:
        target = local.replace(hour=18, minute=0, second=0, microsecond=0) - tz_offset
        not_before = int(target.timestamp() * 1000)
    else:
        not_before = now_ms + 2 * 3600 * 1000
elif when_kind == "later":
    target = (local + datetime.timedelta(days=3)).replace(hour=8, minute=0, second=0, microsecond=0) - tz_offset
    not_before = int(target.timestamp() * 1000)
else:
    target = (local + datetime.timedelta(days=1)).replace(hour=8, minute=0, second=0, microsecond=0) - tz_offset
    not_before = int(target.timestamp() * 1000)

expires_at = now_ms + 7 * 86400 * 1000
loop_id = "brain:" + hashlib.sha1(f"{user_id}|{cur_hash}".encode("utf-8")).hexdigest()[:10]

con = sqlite3.connect(db_path, timeout=10)
con.execute("PRAGMA busy_timeout = 10000;")
open_cnt = con.execute("SELECT count(*) FROM agent_loops WHERE user_id = ? AND status = 'open'", (user_id,)).fetchone()[0]
if open_cnt > 0:
    print("publish-loop: open loop already active, skipping")
    con.close()
    save_stamp()
    sys.exit(0)

con.execute("""
    INSERT OR IGNORE INTO agent_loops (
        user_id, id, question, source, experiment_id, when_kind,
        not_before, first_shown_at, expires_at, status, private, created_at, closed_at
    ) VALUES (?, ?, ?, 'brain', NULL, ?, ?, NULL, ?, 'open', 0, ?, NULL)
""", (user_id, loop_id, question, when_kind, not_before, expires_at, now_ms))
con.commit()
con.close()
save_stamp()
print(f"publish-loop: published {loop_id} (when={when_kind})")
PY
