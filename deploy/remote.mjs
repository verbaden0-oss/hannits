/** SSH transport: secret values go only to private temporary files/stdin, never command lines or logs. */
import { mkdtemp, writeFile, rm, mkdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

export async function withRemote(action) {
  const privateKey = process.env.STRIDE_SSH_PRIVATE_KEY
  const knownHosts = process.env.STRIDE_SSH_KNOWN_HOSTS
  if (!privateKey || !knownHosts) throw new Error('SSH secrets are missing')
  const directory = resolve('.local/deploy')
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const temporary = await mkdtemp(join(directory, 'ssh-'))
  try {
    const key = join(temporary, 'identity')
    const hosts = join(temporary, 'known_hosts')
    let normalizedKey = privateKey.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\r\n/g, '\n').trim()
    // Single-line secret inputs can strip LF on paste. Restore PEM framing only;
    // never change the encoded key payload or weaken server identity checks.
    const pem = /^-----BEGIN ([A-Z ]*PRIVATE KEY)-----\s*([A-Za-z0-9+/=\s]+?)\s*-----END \1-----$/.exec(normalizedKey)
    if (!normalizedKey.includes('\n') && pem) {
      const payload = pem[2].replace(/\s/g, '')
      normalizedKey = `-----BEGIN ${pem[1]}-----\n${payload.match(/.{1,64}/g).join('\n')}\n-----END ${pem[1]}-----`
    }
    await writeFile(key, normalizedKey + '\n', { mode: 0o600 })
    await writeFile(hosts, knownHosts.replace(/\r\n/g, '\n').trim() + '\n', { mode: 0o600 })
    const hostCheck = spawnSync('ssh-keygen', ['-F', '[91.239.206.123]:22200', '-f', hosts], { timeout: 5000 })
    if (hostCheck.status !== 0) {
      const format = knownHosts.trim().startsWith('SHA256:') ? 'fingerprint, not a known_hosts entry'
        : knownHosts.includes('PRIVATE KEY') ? 'private key, not a known_hosts entry'
        : /(?:^|\s)ssh-(?:ed25519|rsa)\s/.test(knownHosts) ? 'host entry does not match the required address and port'
        : 'not a recognized known_hosts entry'
      const keyCheck = spawnSync('ssh-keygen', ['-y', '-P', '', '-f', key], { timeout: 5000 })
      const keyError = keyCheck.stderr?.toString() ?? ''
      const keyFormat = keyCheck.status === 0 ? 'valid, unencrypted format'
        : /passphrase|encrypted/i.test(keyError) ? 'passphrase required'
        : !privateKey.includes('PRIVATE KEY') ? 'not private-key content'
        : 'invalid private-key encoding'
      throw new Error(`Trusted server identity: ${format}. Deployment private key: ${keyFormat}. No server changes made.`)
    }
    const privateCheck = spawnSync('ssh-keygen', ['-y', '-P', '', '-f', key], { timeout: 5000 })
    if (privateCheck.status !== 0) {
      const error = privateCheck.stderr?.toString() ?? ''
      const format = /passphrase|encrypted/i.test(error) ? 'encrypted key needs its passphrase'
        : !normalizedKey.startsWith('-----BEGIN ') ? 'value is not the contents of a private-key file'
        : !/-----END [A-Z ]*PRIVATE KEY-----$/.test(normalizedKey) ? 'private-key footer is missing or truncated'
        : !normalizedKey.includes('\n') ? 'private-key block has no line breaks'
        : 'private-key block is present but its encoding is invalid'
      throw new Error(`Server host identity verified. Deployment private key: ${format}. No server changes made.`)
    }
    const args = ['-p', '22200', '-i', key, '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes',
      '-o', 'StrictHostKeyChecking=yes', '-o', `UserKnownHostsFile=${hosts}`, '-o', 'GlobalKnownHostsFile=/dev/null',
      '-o', 'ConnectTimeout=12', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=3',
      'root@91.239.206.123']
    const run = (command, input) => new Promise((accept, reject) => {
      const process = spawn('ssh', [...args, command], { stdio: ['pipe', 'pipe', 'pipe'], timeout: 240_000 })
      let stdout = ''
      let stderr = ''
      process.stdout.on('data', (chunk) => { stdout += chunk.toString() })
      process.stderr.on('data', (chunk) => { stderr += chunk.toString() })
      process.on('error', () => reject(new Error('Unable to start SSH')))
      process.stdin.on('error', () => { /* close handler reports SSH failure */ })
      process.on('close', (code) => {
        if (code === 0) accept(stdout)
        else reject(new Error(`SSH failed (${code ?? 'timeout'}): ${stderr.slice(0, 1500)}`))
      })
      process.stdin.end(input)
    })
    return await action(run)
  } finally { await rm(temporary, { recursive: true, force: true }) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    console.log(await withRemote((run) => run(`set -eu
printf 'Architecture: '; uname -m
printf 'PocketBase: '; systemctl is-active stride-pocketbase
printf 'Nginx: '; systemctl is-active nginx
printf 'Bun: '; command -v bun || true
test ! -x /root/.bun/bin/bun || /root/.bun/bin/bun --version
printf '\\nStride nginx configuration:\\n'
cat /etc/nginx/sites-available/stride
printf '\\nStride directory:\\n'
find /srv/stride -maxdepth 1 -mindepth 1 -printf '%f\\n' | sort
printf '\\nTelegram service installed: '
systemctl is-active stride-telegram || true`)))
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}
