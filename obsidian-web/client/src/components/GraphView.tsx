import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Pause, Play, Plus, Save, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAppStore } from '../store/useAppStore';

interface SimNode {
  id: string;
  label: string;
  path: string;
  kind: 'note' | 'canvas' | 'base' | 'tag' | 'unresolved';
  tags: string[];
  degree: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface ColorGroup {
  query: string;
  color: string;
}

export const GraphView: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const index = useAppStore((s) => s.index);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const toast = useAppStore((s) => s.toast);
  const openFile = useAppStore((s) => s.openFile);
  const openOrCreateByWikilink = useAppStore((s) => s.openOrCreateByWikilink);
  const setLeftSidebar = useAppStore((s) => s.setLeftSidebar);
  const runSearch = useAppStore((s) => s.runSearch);

  const [controlsOpen, setControlsOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [search, setSearch] = useState('');
  const [showTags, setShowTags] = useState(true);
  const [showOrphans, setShowOrphans] = useState(true);
  const [showUnresolved, setShowUnresolved] = useState(true);
  const [showArrows, setShowArrows] = useState(true);
  const [showAttachments, setShowAttachments] = useState(false);
  const [nodeSize, setNodeSize] = useState(6);
  const [repelForce, setRepelForce] = useState(260);
  const [linkDistance, setLinkDistance] = useState(95);
  const [colorGroups, setColorGroups] = useState<ColorGroup[]>([
    { query: 'tag:#vps', color: '#10b981' },
    { query: 'tag:#проект', color: '#f59e0b' },
  ]);

  // Timelapse animation state
  const [timelapseActive, setTimelapseActive] = useState(false);
  const [timelapseProgress, setTimelapseProgress] = useState(1);
  const timelapseIntervalRef = useRef<number | null>(null);

  // Load graph config from .obsidian/graph.json
  useEffect(() => {
    if (!activeVaultId) return;
    void api.getGraphConfig(activeVaultId).then((res) => {
      if (res.graphConfig) {
        const c = res.graphConfig;
        if (typeof c.showTags === 'boolean') setShowTags(c.showTags);
        if (typeof c.showOrphans === 'boolean') setShowOrphans(c.showOrphans);
        if (typeof c.showUnresolved === 'boolean') setShowUnresolved(c.showUnresolved);
        if (typeof c.showArrows === 'boolean') setShowArrows(c.showArrows);
        if (typeof c.showAttachments === 'boolean') setShowAttachments(c.showAttachments);
        if (typeof c.nodeSize === 'number') setNodeSize(c.nodeSize);
        if (typeof c.repelForce === 'number') setRepelForce(c.repelForce);
        if (typeof c.linkDistance === 'number') setLinkDistance(c.linkDistance);
        if (Array.isArray(c.colorGroups)) setColorGroups(c.colorGroups);
      }
    }).catch(() => {});
  }, [activeVaultId]);

  const saveGraphConfig = useCallback(async () => {
    try {
      await api.saveGraphConfig(activeVaultId, {
        showTags,
        showOrphans,
        showUnresolved,
        showArrows,
        showAttachments,
        nodeSize,
        repelForce,
        linkDistance,
        colorGroups,
      });
      toast('Настройки графа сохранены', 'success');
    } catch (err) {
      toast(`Ошибка сохранения: ${(err as Error).message}`, 'error');
    }
  }, [activeVaultId, showTags, showOrphans, showUnresolved, showArrows, showAttachments, nodeSize, repelForce, linkDistance, colorGroups, toast]);

  // Timelapse: gradually reveal nodes over time
  const startTimelapse = useCallback(() => {
    if (timelapseIntervalRef.current) {
      window.clearInterval(timelapseIntervalRef.current);
    }
    setTimelapseProgress(0);
    setTimelapseActive(true);
    timelapseIntervalRef.current = window.setInterval(() => {
      setTimelapseProgress((p) => {
        if (p >= 1) {
          if (timelapseIntervalRef.current) window.clearInterval(timelapseIntervalRef.current);
          setTimelapseActive(false);
          return 1;
        }
        return Math.min(1, p + 0.012);
      });
    }, 50);
  }, []);

  const stopTimelapse = useCallback(() => {
    if (timelapseIntervalRef.current) {
      window.clearInterval(timelapseIntervalRef.current);
      timelapseIntervalRef.current = null;
    }
    setTimelapseActive(false);
    setTimelapseProgress(1);
  }, []);

  const camRef = useRef({ x: 0, y: 0, scale: 1 });
  const alphaRef = useRef(1);
  const startLoopRef = useRef<(() => void) | null>(null);
  const wakeGraph = useCallback((reheatAlpha = 0) => {
    if (reheatAlpha > 0) {
      alphaRef.current = Math.max(alphaRef.current, reheatAlpha);
    }
    startLoopRef.current?.();
  }, []);
  const simRef = useRef<{ nodes: SimNode[]; edges: Array<{ s: SimNode; t: SimNode; kind: string }> }>({
    nodes: [],
    edges: [],
  });
  const hoveredRef = useRef<string | null>(null);
  const dragRef = useRef<{ node: SimNode | null; pan: boolean; startX: number; startY: number }>({
    node: null,
    pan: false,
    startX: 0,
    startY: 0,
  });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; scale: number; midX: number; midY: number } | null>(null);

  const filteredData = useMemo(() => {
    if (!index) return { nodes: [], edges: [] };
    const q = search.trim().toLowerCase();
    const attachmentExts = /\.(png|jpe?g|gif|webp|svg|bmp|mp3|wav|ogg|mp4|webm|pdf)$/i;
    let validNodes = index.nodes.filter((n) => {
      if (!showTags && n.kind === 'tag') return false;
      if (!showUnresolved && n.kind === 'unresolved') return false;
      if (!showOrphans && n.degree === 0) return false;
      if (!showAttachments && attachmentExts.test(n.path)) return false;
      if (q) {
        const hit =
          n.label.toLowerCase().includes(q) ||
          n.path.toLowerCase().includes(q) ||
          n.tags.some((t) => `#${t}`.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
    // Apply timelapse progress: show only first N% of nodes (sorted by path as proxy for creation order)
    if (timelapseProgress < 1) {
      const sortedByPath = [...validNodes].sort((a, b) => a.path.localeCompare(b.path));
      const count = Math.max(1, Math.floor(sortedByPath.length * timelapseProgress));
      const subset = new Set(sortedByPath.slice(0, count).map((n) => n.id));
      validNodes = validNodes.filter((n) => subset.has(n.id));
    }
    const idSet = new Set(validNodes.map((n) => n.id));
    const validEdges = index.edges.filter((e) => idSet.has(e.source) && idSet.has(e.target));
    return { nodes: validNodes, edges: validEdges };
  }, [index, search, showTags, showOrphans, showUnresolved, showAttachments, timelapseProgress]);

  useEffect(() => {
    const oldMap = new Map(simRef.current.nodes.map((n) => [n.id, n]));
    const nodes: SimNode[] = filteredData.nodes.map((n, i) => {
      const prev = oldMap.get(n.id);
      const angle = (i / Math.max(1, filteredData.nodes.length)) * Math.PI * 2;
      const r = 120 + (i % 4) * 35;
      return {
        id: n.id,
        label: n.label,
        path: n.path,
        kind: n.kind,
        tags: n.tags,
        degree: n.degree,
        x: prev ? prev.x : Math.cos(angle) * r,
        y: prev ? prev.y : Math.sin(angle) * r,
        vx: prev ? prev.vx : 0,
        vy: prev ? prev.vy : 0,
      };
    });
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const edges = filteredData.edges
      .map((e) => {
        const s = nodeById.get(e.source);
        const t = nodeById.get(e.target);
        return s && t ? { s, t, kind: e.kind as string } : null;
      })
      .filter((x): x is { s: SimNode; t: SimNode; kind: string } => x !== null);

    simRef.current = { nodes, edges };
    wakeGraph(0.8);
  }, [filteredData, wakeGraph]);

  useEffect(() => {
    let raf = 0;
    let running = false;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const resolveColor = (n: SimNode): string => {
      for (const g of colorGroups) {
        const gq = g.query.trim().toLowerCase();
        if (!gq) continue;
        if (gq.startsWith('tag:#') && n.tags.some((t) => `#${t}`.toLowerCase().includes(gq.slice(4)))) {
          return g.color;
        }
        if (gq.startsWith('path:') && n.path.toLowerCase().includes(gq.slice(5))) {
          return g.color;
        }
        if (n.label.toLowerCase().includes(gq)) return g.color;
      }
      if (n.kind === 'tag') return '#10b981';
      if (n.kind === 'canvas') return '#f59e0b';
      if (n.kind === 'base') return '#06b6d4';
      if (n.kind === 'unresolved') return '#71717a';
      return '#8b5cf6';
    };

    const tick = () => {
      running = false;
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = Math.max(300, Math.floor(rect.width));
      const cssH = Math.max(300, Math.floor(rect.height));
      if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
      }

      const { nodes, edges } = simRef.current;
      const alpha = alphaRef.current;
      const isSimulating = alpha >= 0.005 || dragRef.current.node !== null;

      if (isSimulating) {
        // Physics step scaled by alpha decay
        for (let i = 0; i < nodes.length; i++) {
          const a = nodes[i];
          a.vx += -a.x * 0.0025 * alpha;
          a.vy += -a.y * 0.0025 * alpha;
          for (let j = i + 1; j < nodes.length; j++) {
            const b = nodes[j];
            const dx = b.x - a.x || 0.01;
            const dy = b.y - a.y || 0.01;
            const dist2 = Math.max(25, dx * dx + dy * dy);
            const dist = Math.sqrt(dist2);
            const f = (repelForce / dist2) * alpha;
            const fx = (dx / dist) * f;
            const fy = (dy / dist) * f;
            a.vx -= fx;
            a.vy -= fy;
            b.vx += fx;
            b.vy += fy;
          }
        }

        for (const e of edges) {
          const dx = e.t.x - e.s.x;
          const dy = e.t.y - e.s.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const f = (dist - linkDistance) * 0.014 * alpha;
          const fx = (dx / dist) * f;
          const fy = (dy / dist) * f;
          e.s.vx += fx;
          e.s.vy += fy;
          e.t.vx -= fx;
          e.t.vy -= fy;
        }

        for (const n of nodes) {
          if (dragRef.current.node === n) continue;
          n.vx *= 0.84;
          n.vy *= 0.84;
          if (Math.abs(n.vx) < 0.01) n.vx = 0;
          if (Math.abs(n.vy) < 0.01) n.vy = 0;
          n.x += n.vx;
          n.y += n.vy;
        }
        alphaRef.current = alpha * 0.96;
      }

      // Draw
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);
        ctx.save();
        ctx.translate(cssW / 2 + camRef.current.x, cssH / 2 + camRef.current.y);
        ctx.scale(camRef.current.scale, camRef.current.scale);

        const hovId = hoveredRef.current;
        const connectedToHover = new Set<string>();
        if (hovId) {
          connectedToHover.add(hovId);
          for (const e of edges) {
            if (e.s.id === hovId) connectedToHover.add(e.t.id);
            if (e.t.id === hovId) connectedToHover.add(e.s.id);
          }
        }

        // Edges
        for (const e of edges) {
          const highlight = !hovId || e.s.id === hovId || e.t.id === hovId;
          ctx.strokeStyle = highlight ? 'rgba(161, 161, 170, 0.42)' : 'rgba(161, 161, 170, 0.08)';
          ctx.lineWidth = highlight ? 1.2 : 0.7;
          ctx.beginPath();
          ctx.moveTo(e.s.x, e.s.y);
          ctx.lineTo(e.t.x, e.t.y);
          ctx.stroke();

          if (showArrows && highlight) {
            const ang = Math.atan2(e.t.y - e.s.y, e.t.x - e.s.x);
            const r = nodeSize + Math.min(6, e.t.degree) + 3;
            const ax = e.t.x - Math.cos(ang) * r;
            const ay = e.t.y - Math.sin(ang) * r;
            ctx.fillStyle = 'rgba(161, 161, 170, 0.6)';
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(ax - Math.cos(ang - 0.4) * 6, ay - Math.sin(ang - 0.4) * 6);
            ctx.lineTo(ax - Math.cos(ang + 0.4) * 6, ay - Math.sin(ang + 0.4) * 6);
            ctx.closePath();
            ctx.fill();
          }
        }

        // Nodes
        for (const n of nodes) {
          const active = !hovId || connectedToHover.has(n.id);
          const r = nodeSize + Math.min(7, n.degree * 0.8);
          ctx.globalAlpha = active ? 1 : 0.2;
          ctx.beginPath();
          ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
          ctx.fillStyle = resolveColor(n);
          ctx.fill();

          if (n.id === hovId) {
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          if (camRef.current.scale > 0.55 || n.id === hovId) {
            ctx.font = `${n.id === hovId ? '600 ' : ''}11px Inter, sans-serif`;
            ctx.fillStyle = '#e4e4e7';
            ctx.textAlign = 'center';
            ctx.fillText(n.label, n.x, n.y + r + 13);
          }
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }

      if (alphaRef.current >= 0.005 || dragRef.current.node !== null || dragRef.current.pan) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      if (running) return;
      running = true;
      raf = requestAnimationFrame(tick);
    };
    startLoopRef.current = startLoop;
    alphaRef.current = Math.max(alphaRef.current, 0.6);
    startLoop();
    return () => {
      running = false;
      startLoopRef.current = null;
      cancelAnimationFrame(raf);
    };
  }, [colorGroups, linkDistance, nodeSize, repelForce, showArrows]);

  const toWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - rect.width / 2 - camRef.current.x) / camRef.current.scale,
      y: (clientY - rect.top - rect.height / 2 - camRef.current.y) / camRef.current.scale,
    };
  };

  const hitNode = (wx: number, wy: number): SimNode | null => {
    for (const n of simRef.current.nodes) {
      const r = nodeSize + Math.min(7, n.degree * 0.8) + 4;
      if ((n.x - wx) ** 2 + (n.y - wy) ** 2 <= r * r) return n;
    }
    return null;
  };

  return (
    <div ref={wrapRef} data-ignore-swipe="1" className="relative w-full h-full bg-[#0f1015] overflow-hidden">
      <canvas
        ref={canvasRef}
        data-ignore-swipe="1"
        className="w-full h-full block cursor-grab active:cursor-grabbing touch-none"
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          if (pointersRef.current.size === 2) {
            const pts = Array.from(pointersRef.current.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
            pinchRef.current = {
              dist,
              scale: camRef.current.scale,
              midX: (pts[0].x + pts[1].x) / 2,
              midY: (pts[0].y + pts[1].y) / 2,
            };
            dragRef.current = { node: null, pan: false, startX: 0, startY: 0 };
            return;
          }
          const w = toWorld(e.clientX, e.clientY);
          const hit = hitNode(w.x, w.y);
          dragRef.current = { node: hit, pan: !hit, startX: e.clientX, startY: e.clientY };
          wakeGraph(hit ? 0.25 : 0);
        }}
        onPointerMove={(e) => {
          if (pointersRef.current.has(e.pointerId)) {
            pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }
          if (pointersRef.current.size === 2 && pinchRef.current) {
            const pts = Array.from(pointersRef.current.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
            const nextScale = Math.min(3.5, Math.max(0.25, pinchRef.current.scale * (dist / pinchRef.current.dist)));
            const rect = canvasRef.current?.getBoundingClientRect();
            if (rect) {
              const cx = pinchRef.current.midX - rect.left - rect.width / 2;
              const cy = pinchRef.current.midY - rect.top - rect.height / 2;
              const ratio = nextScale / camRef.current.scale;
              camRef.current.x = cx - (cx - camRef.current.x) * ratio;
              camRef.current.y = cy - (cy - camRef.current.y) * ratio;
            }
            camRef.current.scale = nextScale;
            wakeGraph(0);
            return;
          }
          const w = toWorld(e.clientX, e.clientY);
          const nextHover = hitNode(w.x, w.y)?.id || null;
          if (nextHover !== hoveredRef.current) {
            hoveredRef.current = nextHover;
            wakeGraph(0);
          }
          if (dragRef.current.node) {
            dragRef.current.node.x = w.x;
            dragRef.current.node.y = w.y;
            dragRef.current.node.vx = 0;
            dragRef.current.node.vy = 0;
            wakeGraph(0.25);
          } else if (dragRef.current.pan) {
            camRef.current.x += e.clientX - dragRef.current.startX;
            camRef.current.y += e.clientY - dragRef.current.startY;
            dragRef.current.startX = e.clientX;
            dragRef.current.startY = e.clientY;
            wakeGraph(0);
          }
        }}
        onPointerUp={(e) => {
          pointersRef.current.delete(e.pointerId);
          if (pointersRef.current.size < 2) pinchRef.current = null;
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {
            // ignore
          }
          const moved = Math.hypot(e.clientX - dragRef.current.startX, e.clientY - dragRef.current.startY);
          const n = dragRef.current.node;
          dragRef.current = { node: null, pan: false, startX: 0, startY: 0 };
          if (n && moved < 8) {
            if (n.kind === 'note' || n.kind === 'canvas' || n.kind === 'base') {
              void openFile(n.path);
            } else if (n.kind === 'unresolved') {
              void openOrCreateByWikilink(n.label);
            } else if (n.kind === 'tag') {
              setLeftSidebar(true, 'search');
              void runSearch(`tag:${n.label}`);
            }
          }
        }}
        onPointerCancel={(e) => {
          pointersRef.current.delete(e.pointerId);
          if (pointersRef.current.size < 2) pinchRef.current = null;
          dragRef.current = { node: null, pan: false, startX: 0, startY: 0 };
        }}
        onWheel={(e) => {
          const factor = e.deltaY < 0 ? 1.12 : 0.89;
          const prevScale = camRef.current.scale;
          const nextScale = Math.min(3.5, Math.max(0.25, prevScale * factor));
          const rect = canvasRef.current?.getBoundingClientRect();
          if (rect) {
            const cx = e.clientX - rect.left - rect.width / 2;
            const cy = e.clientY - rect.top - rect.height / 2;
            const ratio = nextScale / prevScale;
            camRef.current.x = cx - (cx - camRef.current.x) * ratio;
            camRef.current.y = cy - (cy - camRef.current.y) * ratio;
          }
          camRef.current.scale = nextScale;
          wakeGraph(0);
        }}
      />

      {/* Top-right Controls toggle */}
      <div className="absolute top-3 right-3 flex items-center gap-2">
        <button
          onClick={() => {
            camRef.current = { x: 0, y: 0, scale: 1 };
            wakeGraph(0);
          }}
          title="Сбросить камеру"
          className="p-2 rounded-xl border border-white/10 bg-zinc-900/80 backdrop-blur-xl text-zinc-300 hover:text-white cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          onClick={() => setControlsOpen(!controlsOpen)}
          className="px-3 py-2 rounded-xl border border-white/10 bg-zinc-900/80 backdrop-blur-xl text-xs font-medium text-zinc-200 flex items-center gap-1.5 hover:bg-zinc-800 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-violet-400" />
          <span>Настройки графа</span>
        </button>
      </div>

      {controlsOpen && (
        <div className="absolute top-14 right-3 w-72 max-h-[82%] overflow-y-auto rounded-2xl border border-white/10 bg-zinc-900/95 md:backdrop-blur-xl p-4 shadow-2xl space-y-4 text-xs z-20 max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:right-0 max-md:w-full max-md:max-h-[70%] max-md:rounded-b-none max-md:rounded-t-3xl safe-bottom anim-modal-in">
          <div className="hidden max-md:flex items-center justify-between pb-2 border-b border-white/10">
            <span className="text-xs font-bold text-white">Настройки графа</span>
            <button
              type="button"
              onClick={() => setControlsOpen(false)}
              className="p-1.5 rounded-lg bg-white/10 text-zinc-300 hover:text-white cursor-pointer"
              aria-label="Закрыть настройки графа"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Фильтр (имя или #тег)..."
              className="w-full rounded-lg bg-black/40 border border-white/10 pl-8 pr-3 py-1.5 text-zinc-100 outline-none focus:border-violet-500"
            />
          </div>

          <div className="space-y-1.5">
            <div className="font-semibold text-zinc-400 uppercase tracking-wider text-[10px]">Фильтры</div>
            {[
              { label: 'Показывать теги', val: showTags, set: setShowTags },
              { label: 'Изолированные заметки', val: showOrphans, set: setShowOrphans },
              { label: 'Несуществующие ссылки', val: showUnresolved, set: setShowUnresolved },
              { label: 'Вложения (изображения, PDF)', val: showAttachments, set: setShowAttachments },
              { label: 'Направленные стрелки', val: showArrows, set: setShowArrows },
            ].map((item) => (
              <label key={item.label} className="flex items-center justify-between py-0.5 cursor-pointer">
                <span className="text-zinc-300">{item.label}</span>
                <input
                  type="checkbox"
                  checked={item.val}
                  onChange={(e) => item.set(e.target.checked)}
                  className="accent-violet-500 cursor-pointer"
                />
              </label>
            ))}
          </div>

          <div className="flex gap-2 border-t border-white/10 pt-3">
            <button
              onClick={timelapseActive ? stopTimelapse : startTimelapse}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-pointer ${
                timelapseActive
                  ? 'border-amber-500/50 bg-amber-500/20 text-amber-200'
                  : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10'
              }`}
            >
              {timelapseActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {timelapseActive ? 'Стоп' : 'Timelapse'}
            </button>
            <button
              onClick={() => void saveGraphConfig()}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> Сохранить
            </button>
          </div>

          <div className="space-y-2 border-t border-white/10 pt-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-400 uppercase tracking-wider text-[10px]">Группы цветов</span>
              <button
                onClick={() => setColorGroups([...colorGroups, { query: 'tag:#', color: '#3b82f6' }])}
                className="text-violet-400 hover:text-violet-300 flex items-center gap-0.5 cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Добавить
              </button>
            </div>
            {colorGroups.map((g, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={g.color}
                  onChange={(e) =>
                    setColorGroups(colorGroups.map((x, idx) => (idx === i ? { ...x, color: e.target.value } : x)))
                  }
                  className="w-6 h-6 rounded bg-transparent border-none cursor-pointer"
                />
                <input
                  value={g.query}
                  onChange={(e) =>
                    setColorGroups(colorGroups.map((x, idx) => (idx === i ? { ...x, query: e.target.value } : x)))
                  }
                  className="flex-1 rounded bg-black/40 border border-white/10 px-2 py-1 text-zinc-200 outline-none"
                />
                <button
                  onClick={() => setColorGroups(colorGroups.filter((_, idx) => idx !== i))}
                  className="text-zinc-500 hover:text-red-400 p-1"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t border-white/10 pt-3">
            <div className="font-semibold text-zinc-400 uppercase tracking-wider text-[10px]">Физика и вид</div>
            <label className="block">
              <div className="flex justify-between text-zinc-300 mb-1">
                <span>Размер узлов</span>
                <span>{nodeSize}</span>
              </div>
              <input type="range" min={3} max={14} value={nodeSize} onChange={(e) => setNodeSize(Number(e.target.value))} className="w-full accent-violet-500" />
            </label>
            <label className="block">
              <div className="flex justify-between text-zinc-300 mb-1">
                <span>Отталкивание</span>
                <span>{repelForce}</span>
              </div>
              <input type="range" min={80} max={600} value={repelForce} onChange={(e) => setRepelForce(Number(e.target.value))} className="w-full accent-violet-500" />
            </label>
            <label className="block">
              <div className="flex justify-between text-zinc-300 mb-1">
                <span>Длина связей</span>
                <span>{linkDistance}</span>
              </div>
              <input type="range" min={40} max={220} value={linkDistance} onChange={(e) => setLinkDistance(Number(e.target.value))} className="w-full accent-violet-500" />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
