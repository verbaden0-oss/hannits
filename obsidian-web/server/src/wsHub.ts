import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import type { IncomingMessage } from 'http';
import type { AuthManager } from './auth';

export type SyncEventType =
  | 'file:changed'
  | 'file:deleted'
  | 'file:renamed'
  | 'tree:changed'
  | 'config:changed'
  | 'vault:changed';

export interface SyncEvent {
  type: SyncEventType;
  vaultId: string;
  path?: string;
  newPath?: string;
  clientId?: string;
  mtime?: number;
}

interface ClientMeta {
  ws: WebSocket;
  vaultId: string;
  clientId: string;
  alive: boolean;
}

export class WsHub {
  private wss: WebSocketServer;
  private clients = new Set<ClientMeta>();
  private heartbeatTimer: NodeJS.Timeout;

  constructor(server: Server, auth: AuthManager) {
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });

    this.heartbeatTimer = setInterval(() => {
      for (const c of this.clients) {
        if (!c.alive) {
          this.clients.delete(c);
          try {
            c.ws.terminate();
          } catch {
            // ignore
          }
          continue;
        }
        c.alive = false;
        try {
          if (c.ws.readyState === WebSocket.OPEN) {
            c.ws.ping();
          }
        } catch {
          // ignore
        }
      }
    }, 30000);
    this.heartbeatTimer.unref?.();

    server.on('upgrade', (req: IncomingMessage, socket, head) => {
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname !== '/ws') {
        socket.destroy();
        return;
      }

      const origin = req.headers.origin;
      const host = req.headers.host;
      if (origin && host) {
        try {
          const originHost = new URL(origin).host;
          const isAllowed =
            originHost === host ||
            originHost.startsWith('localhost:') ||
            originHost.startsWith('127.0.0.1:');
          if (!isAllowed) {
            socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
            socket.destroy();
            return;
          }
        } catch {
          socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
          socket.destroy();
          return;
        }
      }

      const queryToken = url.searchParams.get('token') || undefined;
      const cookieToken = auth.extractTokenFromRawCookie(req.headers.cookie);
      const isAuthorized = auth.verifyToken(queryToken) || auth.verifyToken(cookieToken);
      if (!isAuthorized) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      this.wss.handleUpgrade(req, socket, head, (ws) => {
        const vaultId = url.searchParams.get('vaultId') || 'main-vault';
        const clientId = url.searchParams.get('clientId') || 'anon';
        const meta: ClientMeta = { ws, vaultId, clientId, alive: true };
        this.clients.add(meta);
        this.broadcastClientCount();

        ws.on('pong', () => {
          meta.alive = true;
        });

        ws.on('error', () => {
          this.clients.delete(meta);
        });

        ws.on('message', (raw) => {
          meta.alive = true;
          try {
            const msg = JSON.parse(raw.toString()) as { type?: string; vaultId?: string };
            if (msg.type === 'subscribe' && msg.vaultId) {
              meta.vaultId = msg.vaultId;
              this.broadcastClientCount();
            } else if (msg.type === 'ping') {
              ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
            }
          } catch {
            // ignore malformed ws frames
          }
        });

        ws.on('close', () => {
          this.clients.delete(meta);
          this.broadcastClientCount();
        });
      });
    });
  }

  public getConnectedCount(vaultId?: string): number {
    if (!vaultId) return this.clients.size;
    let n = 0;
    for (const c of this.clients) {
      if (c.vaultId === vaultId) n++;
    }
    return n;
  }

  private broadcastClientCount(): void {
    const counts = new Map<string, number>();
    for (const c of this.clients) {
      counts.set(c.vaultId, (counts.get(c.vaultId) || 0) + 1);
    }
    for (const c of this.clients) {
      if (c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(
          JSON.stringify({
            type: 'presence',
            vaultId: c.vaultId,
            connectedClients: counts.get(c.vaultId) || 1,
          })
        );
      }
    }
  }

  public closeAll(): void {
    clearInterval(this.heartbeatTimer);
    for (const c of this.clients) {
      try {
        c.ws.close(1001, 'Server shutting down');
      } catch {
        // ignore
      }
    }
    this.clients.clear();
    try {
      this.wss.close();
    } catch {
      // ignore
    }
  }

  public broadcast(event: SyncEvent): void {
    const payload = JSON.stringify(event);
    for (const c of this.clients) {
      if (c.ws.readyState !== WebSocket.OPEN) continue;
      if (event.type !== 'vault:changed' && c.vaultId !== event.vaultId) continue;
      if (event.clientId && c.clientId === event.clientId) continue;
      c.ws.send(payload);
    }
  }
}
