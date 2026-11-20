---
name: stride-deployment
description: >-
  Use this skill when building, packaging, deploying, or verifying Stride on the production server (Nginx, NPM, SSL, PWA).
---

# Stride Deployment Skill

This skill documents the server architecture, deployment script, and validation procedures.

## Infrastructure Map

- **Host**: Debian 12 LXC container (`192.168.5.67`) on internal network.
- **External Port / SSH**: `91.239.206.123:22200`
- **SSH Config Alias**: `stopprotocol` (key `~/.ssh/stop_protocol_deploy`).
- **Internal Web Server**: Nginx on `192.168.5.67:8080`.
- **Public Reverse Proxy**: Nginx Proxy Manager (`npm.proxmox.ge`).
  - Proxy Host ID: `1142`
  - Domain: `hannits.duckdns.org` -> `http://192.168.5.67:8080`
  - SSL: Let's Encrypt Cert ID `732`, Force SSL enabled, HTTP/2 enabled.
- **Neighbor Service (CRITICAL: DO NOT TOUCH)**:
  - Port `:8000` (FastAPI / Uvicorn `gambling-therapy-web.service`)
  - Domain: `ccpptt.duckdns.org` (Cert ID 726)

## Deployment Procedure

Run the deployment script from PowerShell:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File deploy\deploy.ps1   # pwsh is not installed
python scripts/verify_live.py
```

The script performs:
1. Runs `bun run build` locally to produce `dist/`.
2. Packages `dist/` and the project sources into tar archives.
3. Uploads them with `deploy/setup-server.sh` to `/srv/stride/`.
4. Extracts into `/srv/stride/dist` (previous version kept in `/srv/stride/dist.old`, timestamped archives in `/srv/stride/backups/`).
5. Rewrites the Stride nginx site config and reloads nginx.

Claude Code has the up-to-date version of this skill: `.claude/skills/server-and-deploy/SKILL.md`.

## Post-Deployment Verification

Verify public HTTP status codes:
- `https://hannits.duckdns.org/` -> 200 OK
- `https://hannits.duckdns.org/sw.js` -> 200 OK (Cache-Control: no-cache)
- `https://hannits.duckdns.org/manifest.webmanifest` -> 200 OK (Content-Type: application/manifest+json)
- `https://ccpptt.duckdns.org/` -> 200 OK (Neighbor service must remain intact)
