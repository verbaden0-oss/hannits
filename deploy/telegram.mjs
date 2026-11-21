/** Activate an approved Stride release. No secret values are printed or placed in archives. */
import { readFile, mkdir } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { withRemote } from './remote.mjs'
import { telegramApi } from '../server/telegram/transport.js'

function command(program, args) {
  const result = spawnSync(program, args, { stdio: 'inherit', timeout: 240_000 })
  if (result.status !== 0) throw new Error(`${program} failed`)
}
function quote(value) {
  if (typeof value !== 'string' || /[\r\n\0]/.test(value)) throw new Error('Invalid secret format for EnvironmentFile')
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}
try {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const secret = process.env.SESSION_SECRET
  if (!token || !secret || secret.length < 32) throw new Error('Bot token or encryption secret is missing')
  const api = telegramApi(token)
  const bot = await api('getMe', {})
  const webhook = await api('getWebhookInfo', {})
  if (!bot.is_bot || webhook.url) throw new Error('Bot has an existing webhook or cannot be verified; no provider settings changed')
  console.log('Bot verified; webhook absent. No messages sent.')
  const resume = process.argv.find((arg) => arg.startsWith('--resume='))?.slice('--resume='.length)
  if (resume && !/^\/srv\/stride\/telegram-stage-\d{14}$/.test(resume)) throw new Error('Invalid resume directory')
  const stage = resume ?? `/srv/stride/telegram-stage-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}`
  let archive
  if (!resume) {
    await mkdir('.local/deploy', { recursive: true, mode: 0o700 })
    command('bun', ['build', './server/telegram/index.js', '--compile', '--target=bun-linux-x64-baseline',
      '--env=disable', '--no-compile-autoload-dotenv', '--no-compile-autoload-bunfig',
      '--outfile=.local/deploy/stride-telegram'])
    command('tar', ['-czf', '.local/deploy/telegram-release.tar.gz',
      '-C', resolve('.local/deploy'), 'stride-telegram',
      '-C', resolve('.'), 'dist', 'deploy/setup-telegram.sh', 'deploy/setup-server.sh'])
    archive = await readFile('.local/deploy/telegram-release.tar.gz')
  }
  console.log(resume ? 'Retrying activation of the same staged application build.' : 'Uploading the isolated notification service and frontend release.')
  await withRemote(async (run) => {
    if (archive) console.log(await run(`set -eu; umask 077; mkdir -p '${stage}'; tar -xzf - -C '${stage}'`, archive))
    else await run(`set -eu; test -x '${stage}/stride-telegram';
      if [ ! -d '${stage}/dist' ] && [ -d '${stage}/dist-failed' ]; then mv '${stage}/dist-failed' '${stage}/dist'; fi;
      test -f '${stage}/dist/index.html'`)
    for (const name of ['setup-telegram.sh', 'setup-server.sh']) {
      await run(`umask 077; cat > '${stage}/deploy/${name}'`, await readFile(`deploy/${name}`))
    }
    const envLines = [
      `TELEGRAM_BOT_TOKEN=${quote(token)}`,
      `SESSION_SECRET=${quote(secret)}`,
    ]
    for (const key of ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT']) {
      if (process.env[key]) envLines.push(`${key}=${quote(process.env[key])}`)
    }
    const environment = envLines.join('\n') + '\n'
    await run(`umask 077; cat > '${stage}/telegram.env'; chmod 600 '${stage}/telegram.env'`, environment)
    console.log(await run(`bash '${stage}/deploy/setup-telegram.sh' '${stage}'`))
    await run(`rm -rf '${stage}'`)
  })
} catch (error) {
  console.error('Telegram deployment:', error.code ?? error.message)
  process.exitCode = 1
}
