/** Build and deploy only Stride's static interface; backend services are untouched. */
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { withRemote } from './remote.mjs'

function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit' })
  if (result.error || result.status !== 0) {
    throw new Error(`Command failed: ${command} ${args.join(' ')}`)
  }
}

const temporary = await mkdtemp(join(tmpdir(), 'stride-ui-deploy-'))
try {
  run('bun', ['run', 'build'])
  const archivePath = join(temporary, 'dist.tar.gz')
  run('tar', ['-czf', archivePath, '-C', 'dist', '.'])
  const archive = await readFile(archivePath)

  const result = await withRemote((send) => send(`set -eu
ROOT=/srv/stride
STAMP=$(date +%Y%m%d_%H%M%S)_$$
UPLOAD="$ROOT/.ui-upload-$STAMP.tar.gz"
STAGE="$ROOT/.ui-stage-$STAMP"
OLD="$ROOT/.ui-old-$STAMP"
BACKUP="$ROOT/backups/stride-dist-ui-$STAMP.tar.gz"
mkdir -p "$ROOT/backups" "$STAGE"
cleanup() {
  rm -f "$UPLOAD"
  rm -rf "$STAGE"
}
trap cleanup EXIT
cat > "$UPLOAD"
tar --no-same-owner -xzf "$UPLOAD" -C "$STAGE"
test -s "$STAGE/index.html"
test -s "$STAGE/sw.js"
test -s "$STAGE/manifest.webmanifest"
if [ -d "$ROOT/dist" ]; then
  tar -czf "$BACKUP" -C "$ROOT/dist" .
  mv "$ROOT/dist" "$OLD"
fi
if ! mv "$STAGE" "$ROOT/dist"; then
  if [ -d "$OLD" ]; then mv "$OLD" "$ROOT/dist"; fi
  exit 1
fi
rm -rf "$OLD"
rm -f "$UPLOAD"
trap - EXIT
printf 'Static interface deployed to %s\\n' "$ROOT/dist"
if [ -f "$BACKUP" ]; then printf 'Previous interface backed up to %s\\n' "$BACKUP"; fi`, archive))

  process.stdout.write(result)
} finally {
  await rm(temporary, { recursive: true, force: true })
}
