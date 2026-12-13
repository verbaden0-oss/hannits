import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Globe,
  Grid3x3,
  Maximize2,
  Pencil,
  Plus,
  Redo2,
  Square,
  StickyNote,
  Trash2,
  Undo2,
} from 'lucide-react';
import { renderObsidianMarkdown } from '../lib/markdown';
import { useAppStore } from '../store/useAppStore';
import type { CanvasDocument, CanvasEdgeData, CanvasNodeData } from '../types';

interface CanvasEditorProps {
  filePath: string;
  content: string;
  onChange: (next: string) => void;
}

const CANVAS_COLORS: Record<string, { border: string; bg: string; dot: string }> = {
  '1': { border: 'border-red-500/50', bg: 'bg-red-500/10', dot: '#ef4444' },
  '2': { border: 'border-orange-500/50', bg: 'bg-orange-500/10', dot: '#f97316' },
  '3': { border: 'border-amber-400/50', bg: 'bg-amber-400/10', dot: '#f59e0b' },
  '4': { border: 'border-emerald-500/50', bg: 'bg-emerald-500/10', dot: '#10b981' },
  '5': { border: 'border-cyan-400/50', bg: 'bg-cyan-400/10', dot: '#06b6d4' },
  '6': { border: 'border-violet-500/50', bg: 'bg-violet-500/10', dot: '#8b5cf6' },
};

function sidePoint(n: CanvasNodeData, side: 'top' | 'right' | 'bottom' | 'left') {
  if (side === 'top') return { x: n.x + n.width / 2, y: n.y };
  if (side === 'bottom') return { x: n.x + n.width / 2, y: n.y + n.height };
  if (side === 'left') return { x: n.x, y: n.y + n.height / 2 };
  return { x: n.x + n.width, y: n.y + n.height / 2 };
}

function nearestSide(n: CanvasNodeData, wx: number, wy: number): 'top' | 'right' | 'bottom' | 'left' {
  const sides: Array<'top' | 'right' | 'bottom' | 'left'> = ['top', 'right', 'bottom', 'left'];
  let best: 'top' | 'right' | 'bottom' | 'left' = 'left';
  let bestDist = Infinity;
  for (const s of sides) {
    const p = sidePoint(n, s);
    const d = Math.hypot(p.x - wx, p.y - wy);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

function isSafeHttpUrl(url: string | undefined): boolean {
  if (!url) return false;
  return /^https?:\/\//i.test(url.trim());
}

const GRID_SIZE = 24;
const snapToGrid = (v: number) => Math.round(v / GRID_SIZE) * GRID_SIZE;

export const CanvasEditor: React.FC<CanvasEditorProps> = ({ content, onChange }) => {
  const index = useAppStore((s) => s.index);
  const openFile = useAppStore((s) => s.openFile);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const boardRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; scale: number; cx: number; cy: number; camX: number; camY: number } | null>(null);

  const doc = useMemo<CanvasDocument>(() => {
    try {
      const parsed = JSON.parse(content) as Partial<CanvasDocument>;
      return {
        nodes: Array.isArray(parsed.nodes) ? parsed.nodes : [],
        edges: Array.isArray(parsed.edges) ? parsed.edges : [],
      };
    } catch {
      return { nodes: [], edges: [] };
    }
  }, [content]);

  const [cam, setCam] = useState({ x: 80, y: 80, scale: 1 });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState<string | null>(null);
  const [urlPrompt, setUrlPrompt] = useState<{ open: boolean; value: string }>({ open: false, value: 'https://obsidian.md' });
  const [edgeLabelPrompt, setEdgeLabelPrompt] = useState<{ edgeId: string; value: string } | null>(null);
  const [notePickerOpen, setNotePickerOpen] = useState(false);
  const [dragPatch, setDragPatch] = useState<{ id: string; patch: Partial<CanvasNodeData> } | null>(null);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const dragPatchRef = useRef<{ id: string; patch: Partial<CanvasNodeData> } | null>(null);

  // Undo/Redo history
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const lastContentRef = useRef(content);

  const pushUndo = useCallback(() => {
    if (lastContentRef.current !== content) {
      undoStackRef.current.push(lastContentRef.current);
      if (undoStackRef.current.length > 50) undoStackRef.current.shift();
      redoStackRef.current = [];
      lastContentRef.current = content;
    }
  }, [content]);

  const undo = useCallback(() => {
    if (undoStackRef.current.length === 0) return;
    const prev = undoStackRef.current.pop()!;
    redoStackRef.current.push(content);
    lastContentRef.current = prev;
    onChange(prev);
  }, [content, onChange]);

  const redo = useCallback(() => {
    if (redoStackRef.current.length === 0) return;
    const next = redoStackRef.current.pop()!;
    undoStackRef.current.push(content);
    lastContentRef.current = next;
    onChange(next);
  }, [content, onChange]);

  const renderedNodes = useMemo(
    () =>
      dragPatch
        ? doc.nodes.map((n) => (n.id === dragPatch.id ? { ...n, ...dragPatch.patch } : n))
        : doc.nodes,
    [doc.nodes, dragPatch]
  );

  const actionRef = useRef<
    | null
    | { type: 'pan'; sx: number; sy: number; cx: number; cy: number }
    | { type: 'move'; id: string; sx: number; sy: number; ox: number; oy: number }
    | { type: 'resize'; id: string; sx: number; sy: number; ow: number; oh: number }
    | { type: 'connect'; fromId: string; fromSide: 'top' | 'right' | 'bottom' | 'left'; wx: number; wy: number }
  >(null);
  const [connectLine, setConnectLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  const commit = useCallback(
    (next: CanvasDocument) => {
      pushUndo();
      onChange(JSON.stringify(next, null, 2));
    },
    [onChange, pushUndo]
  );

  // Keyboard shortcuts: Ctrl+Z (Undo), Ctrl+Shift+Z / Ctrl+Y (Redo), Delete/Backspace (delete selected)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (inInput) return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.key.toLowerCase() === 'z' || e.code === 'KeyZ')) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && (e.key.toLowerCase() === 'y' || e.code === 'KeyY')) {
        e.preventDefault();
        redo();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedNodeId) {
          e.preventDefault();
          commit({
            nodes: doc.nodes.filter((n) => n.id !== selectedNodeId),
            edges: doc.edges.filter((edge) => edge.fromNode !== selectedNodeId && edge.toNode !== selectedNodeId),
          });
          setSelectedNodeId(null);
        } else if (selectedEdgeId) {
          e.preventDefault();
          commit({
            ...doc,
            edges: doc.edges.filter((edge) => edge.id !== selectedEdgeId),
          });
          setSelectedEdgeId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commit, doc, redo, selectedEdgeId, selectedNodeId, undo]);

  const toWorld = (clientX: number, clientY: number) => {
    const r = boardRef.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    return {
      x: (clientX - r.left - cam.x) / cam.scale,
      y: (clientY - r.top - cam.y) / cam.scale,
    };
  };

  const addNode = (partial: Partial<CanvasNodeData>) => {
    const r = boardRef.current?.getBoundingClientRect();
    const cx = r ? (r.width / 2 - cam.x) / cam.scale - 130 : 120;
    const cy = r ? (r.height / 2 - cam.y) / cam.scale - 70 : 120;
    const node: CanvasNodeData = {
      id: `node-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type: 'text',
      x: Math.round(cx + (Math.random() - 0.5) * 40),
      y: Math.round(cy + (Math.random() - 0.5) * 40),
      width: 260,
      height: 150,
      color: '6',
      ...partial,
    };
    commit({
      ...doc,
      nodes: node.type === 'group' ? [node, ...doc.nodes] : [...doc.nodes, node],
    });
    setSelectedNodeId(node.id);
  };

  const zoomToFit = () => {
    if (doc.nodes.length === 0 || !boardRef.current) {
      setCam({ x: 80, y: 80, scale: 1 });
      return;
    }
    const minX = Math.min(...doc.nodes.map((n) => n.x));
    const minY = Math.min(...doc.nodes.map((n) => n.y));
    const maxX = Math.max(...doc.nodes.map((n) => n.x + n.width));
    const maxY = Math.max(...doc.nodes.map((n) => n.y + n.height));
    const r = boardRef.current.getBoundingClientRect();
    const scale = Math.min(1.2, Math.max(0.3, Math.min((r.width - 100) / (maxX - minX || 1), (r.height - 100) / (maxY - minY || 1))));
    setCam({
      scale,
      x: r.width / 2 - ((minX + maxX) / 2) * scale,
      y: r.height / 2 - ((minY + maxY) / 2) * scale,
    });
  };

  return (
    <div
      ref={boardRef}
      data-ignore-swipe="1"
      className="relative w-full h-full overflow-hidden bg-[#0e0f14] select-none touch-none"
      style={{
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.09) 1px, transparent 1px)',
        backgroundSize: `${24 * cam.scale}px ${24 * cam.scale}px`,
        backgroundPosition: `${cam.x}px ${cam.y}px`,
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointersRef.current.size === 2) {
          const pts = Array.from(pointersRef.current.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
          pinchRef.current = {
            dist,
            scale: cam.scale,
            cx: (pts[0].x + pts[1].x) / 2,
            cy: (pts[0].y + pts[1].y) / 2,
            camX: cam.x,
            camY: cam.y,
          };
          actionRef.current = null;
          return;
        }
        if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.canvasBg === '1') {
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
          setEditingNodeId(null);
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore synthetic pointer capture failure
          }
          actionRef.current = { type: 'pan', sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y };
        }
      }}
      onPointerMove={(e) => {
        if (pointersRef.current.has(e.pointerId)) {
          pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }
        if (pointersRef.current.size === 2 && pinchRef.current) {
          const pts = Array.from(pointersRef.current.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
          const p = pinchRef.current;
          const nextScale = Math.min(2.4, Math.max(0.25, p.scale * (dist / p.dist)));
          const rect = boardRef.current?.getBoundingClientRect();
          const ox = rect ? p.cx - rect.left : p.cx;
          const oy = rect ? p.cy - rect.top : p.cy;
          const ratio = nextScale / p.scale;
          setCam({
            scale: nextScale,
            x: ox - (ox - p.camX) * ratio,
            y: oy - (oy - p.camY) * ratio,
          });
          return;
        }
        const act = actionRef.current;
        if (!act) return;
        if (act.type === 'pan') {
          setCam((c) => ({ ...c, x: act.cx + (e.clientX - act.sx), y: act.cy + (e.clientY - act.sy) }));
        } else if (act.type === 'move') {
          const dx = (e.clientX - act.sx) / cam.scale;
          const dy = (e.clientY - act.sy) / cam.scale;
          const rawX = act.ox + dx;
          const rawY = act.oy + dy;
          const nextPatch = {
            id: act.id,
            patch: {
              x: snapEnabled ? snapToGrid(rawX) : Math.round(rawX),
              y: snapEnabled ? snapToGrid(rawY) : Math.round(rawY),
            },
          };
          dragPatchRef.current = nextPatch;
          setDragPatch(nextPatch);
        } else if (act.type === 'resize') {
          const dx = (e.clientX - act.sx) / cam.scale;
          const dy = (e.clientY - act.sy) / cam.scale;
          const rawW = act.ow + dx;
          const rawH = act.oh + dy;
          const nextPatch = {
            id: act.id,
            patch: {
              width: Math.max(140, snapEnabled ? snapToGrid(rawW) : Math.round(rawW)),
              height: Math.max(80, snapEnabled ? snapToGrid(rawH) : Math.round(rawH)),
            },
          };
          dragPatchRef.current = nextPatch;
          setDragPatch(nextPatch);
        } else if (act.type === 'connect') {
          const w = toWorld(e.clientX, e.clientY);
          const src = renderedNodes.find((n) => n.id === act.fromId);
          if (src) {
            const p = sidePoint(src, act.fromSide);
            setConnectLine({ x1: p.x, y1: p.y, x2: w.x, y2: w.y });
          }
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
        const act = actionRef.current;
        if ((act?.type === 'move' || act?.type === 'resize') && dragPatchRef.current) {
          const applied = dragPatchRef.current;
          dragPatchRef.current = null;
          setDragPatch(null);
          commit({
            ...doc,
            nodes: doc.nodes.map((n) => (n.id === applied.id ? { ...n, ...applied.patch } : n)),
          });
        } else if (act?.type === 'connect') {
          const w = toWorld(e.clientX, e.clientY);
          const target = renderedNodes.find(
            (n) =>
              n.id !== act.fromId &&
              n.type !== 'group' &&
              w.x >= n.x &&
              w.x <= n.x + n.width &&
              w.y >= n.y &&
              w.y <= n.y + n.height
          );
          if (target) {
            const newEdge: CanvasEdgeData = {
              id: `edge-${Date.now()}`,
              fromNode: act.fromId,
              fromSide: act.fromSide,
              toNode: target.id,
              toSide: nearestSide(target, w.x, w.y),
              color: '6',
            };
            commit({ ...doc, edges: [...doc.edges, newEdge] });
          }
          setConnectLine(null);
        }
        actionRef.current = null;
      }}
      onPointerCancel={(e) => {
        pointersRef.current.delete(e.pointerId);
        if (pointersRef.current.size < 2) pinchRef.current = null;
        dragPatchRef.current = null;
        setDragPatch(null);
        actionRef.current = null;
        setConnectLine(null);
      }}
      onWheel={(e) => {
        const rect = boardRef.current?.getBoundingClientRect();
        const factor = e.deltaY < 0 ? 1.08 : 0.92;
        setCam((c) => {
          const nextScale = Math.min(2.4, Math.max(0.25, c.scale * factor));
          if (!rect) return { ...c, scale: nextScale };
          const ox = e.clientX - rect.left;
          const oy = e.clientY - rect.top;
          const ratio = nextScale / c.scale;
          return {
            scale: nextScale,
            x: ox - (ox - c.x) * ratio,
            y: oy - (oy - c.y) * ratio,
          };
        });
      }}
    >
      {/* Transformed Canvas Layer */}
      <div
        data-canvas-bg="1"
        style={{
          transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.scale})`,
          transformOrigin: '0 0',
        }}
        className="absolute inset-0 pointer-events-none"
      >
        {/* SVG Edges */}
        <svg style={{ zIndex: 15 }} className="overflow-visible absolute top-0 left-0 w-1 h-1 pointer-events-auto">
          <defs>
            <marker id="pz-arrow" markerWidth="10" markerHeight="10" refX="8" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 z" fill="#c084fc" />
            </marker>
          </defs>
          {doc.edges.map((edge) => {
            const fromN = renderedNodes.find((n) => n.id === edge.fromNode);
            const toN = renderedNodes.find((n) => n.id === edge.toNode);
            if (!fromN || !toN) return null;
            const p1 = sidePoint(fromN, edge.fromSide || 'right');
            const p2 = sidePoint(toN, edge.toSide || 'left');
            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2;
            const d = `M ${p1.x} ${p1.y} C ${mx} ${p1.y}, ${mx} ${p2.y}, ${p2.x} ${p2.y}`;
            const selected = selectedEdgeId === edge.id;
            const colorHex = CANVAS_COLORS[edge.color || '6']?.dot || '#8b5cf6';
            return (
              <g
                key={edge.id}
                onClick={(ev) => {
                  ev.stopPropagation();
                  setSelectedEdgeId(edge.id);
                  setSelectedNodeId(null);
                }}
                className="cursor-pointer"
              >
                <path d={d} stroke="transparent" strokeWidth={14} fill="none" />
                <path
                  d={d}
                  stroke={selected ? '#ffffff' : colorHex}
                  strokeWidth={selected ? 2.5 : 1.8}
                  fill="none"
                  markerEnd="url(#pz-arrow)"
                />
                {edge.label && (
                  <g transform={`translate(${mx}, ${my})`}>
                    <rect x={-42} y={-11} width={84} height={22} rx={8} fill="#181920" stroke="rgba(255,255,255,0.15)" />
                    <text textAnchor="middle" dominantBaseline="central" fill="#e4e4e7" fontSize={11}>
                      {edge.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
          {connectLine && (
            <line
              x1={connectLine.x1}
              y1={connectLine.y1}
              x2={connectLine.x2}
              y2={connectLine.y2}
              stroke="#a855f7"
              strokeWidth={2}
              strokeDasharray="5,5"
            />
          )}
        </svg>

        {/* Nodes */}
        {renderedNodes.map((node) => {
          const palette = CANVAS_COLORS[node.color || '6'] || CANVAS_COLORS['6'];
          const selected = selectedNodeId === node.id;
          const editing = editingNodeId === node.id;
          const isGroup = node.type === 'group';

          return (
            <div
              key={node.id}
              style={{
                left: node.x,
                top: node.y,
                width: node.width,
                height: node.height,
                zIndex: isGroup ? 1 : selected ? 20 : 10,
              }}
              onPointerDown={(e) => {
                if (e.button !== 0 && e.pointerType === 'mouse') return;
                pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
                if (pointersRef.current.size >= 2) {
                  // Let 2-finger pinch zoom bubble to boardRef
                  return;
                }
                e.stopPropagation();
                setSelectedNodeId(node.id);
                setSelectedEdgeId(null);
                if (!editing && pointersRef.current.size === 1) {
                  try {
                    boardRef.current?.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                  actionRef.current = {
                    type: 'move',
                    id: node.id,
                    sx: e.clientX,
                    sy: e.clientY,
                    ox: node.x,
                    oy: node.y,
                  };
                }
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (node.type === 'file' && node.file) {
                  void openFile(node.file);
                } else {
                  setEditingNodeId(node.id);
                  setEditingDraft(node.type === 'group' ? node.label || '' : node.text || '');
                }
              }}
              className={`pointer-events-auto absolute rounded-2xl border backdrop-blur-md transition-shadow flex flex-col ${
                palette.border
              } ${isGroup ? 'bg-white/[0.02]' : `${palette.bg} bg-[#181920]/90 shadow-xl`} ${
                selected ? 'ring-2 ring-white/70' : ''
              }`}
            >
              {isGroup ? (
                <div className="px-3 py-1.5 text-xs font-semibold text-zinc-300">
                  {editing ? (
                    <input
                      autoFocus
                      value={editingDraft !== null ? editingDraft : node.label || ''}
                      onChange={(e) => setEditingDraft(e.target.value)}
                      onBlur={() => {
                        const val = editingDraft ?? node.label ?? '';
                        setEditingNodeId(null);
                        setEditingDraft(null);
                        if (val !== (node.label || '')) {
                          commit({
                            ...doc,
                            nodes: doc.nodes.map((n) => (n.id === node.id ? { ...n, label: val } : n)),
                          });
                        }
                      }}
                      className="bg-black/40 border border-white/20 rounded px-1.5 py-0.5 text-xs outline-none"
                    />
                  ) : (
                    node.label || 'Группа'
                  )}
                </div>
              ) : (
                <div className="p-3 flex-1 overflow-auto text-xs text-zinc-100 whitespace-pre-wrap select-text">
                  {node.type === 'file' ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 font-semibold text-violet-300">
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{node.file}</span>
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Двойной клик — открыть заметку
                      </div>
                    </div>
                  ) : node.type === 'link' ? (
                    <a
                      href={isSafeHttpUrl(node.url) ? node.url : '#'}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="text-sky-400 underline flex items-center gap-1.5 break-all"
                    >
                      <Globe className="w-3.5 h-3.5 shrink-0" />
                      <span>{node.url}</span>
                    </a>
                  ) : editing ? (
                    <textarea
                      autoFocus
                      value={editingDraft !== null ? editingDraft : node.text || ''}
                      onChange={(e) => setEditingDraft(e.target.value)}
                      onBlur={() => {
                        const val = editingDraft ?? node.text ?? '';
                        setEditingNodeId(null);
                        setEditingDraft(null);
                        if (val !== (node.text || '')) {
                          commit({
                            ...doc,
                            nodes: doc.nodes.map((n) => (n.id === node.id ? { ...n, text: val } : n)),
                          });
                        }
                      }}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                          (e.target as HTMLTextAreaElement).blur();
                        }
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                      className="w-full h-full bg-transparent outline-none resize-none text-xs text-zinc-100"
                    />
                  ) : node.text ? (
                    <div
                      className="prose prose-invert prose-xs max-w-none"
                      dangerouslySetInnerHTML={{
                        __html: renderObsidianMarkdown(node.text, {
                          vaultId: activeVaultId,
                          notes: index?.notes || [],
                          embeddedMap: {},
                        }),
                      }}
                    />
                  ) : (
                    <span className="text-zinc-500 italic">Двойной клик...</span>
                  )}
                </div>
              )}

              {/* 4 Connection handles */}
              {!isGroup &&
                (['top', 'right', 'bottom', 'left'] as const).map((side) => {
                  const posCls =
                    side === 'top'
                      ? 'left-1/2 -top-1.5 -translate-x-1/2'
                      : side === 'bottom'
                      ? 'left-1/2 -bottom-1.5 -translate-x-1/2'
                      : side === 'left'
                      ? 'top-1/2 -left-1.5 -translate-y-1/2'
                      : 'top-1/2 -right-1.5 -translate-y-1/2';
                  return (
                    <div
                      key={side}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        try {
                          boardRef.current?.setPointerCapture(e.pointerId);
                        } catch {
                          // ignore
                        }
                        const w = toWorld(e.clientX, e.clientY);
                        actionRef.current = { type: 'connect', fromId: node.id, fromSide: side, wx: w.x, wy: w.y };
                      }}
                      title="Перетащите к другой карточке для связи"
                      className={`absolute ${posCls} w-3 h-3 rounded-full bg-violet-500 border border-white opacity-0 hover:opacity-100 ${
                        selected ? 'opacity-80' : ''
                      } cursor-crosshair transition`}
                    />
                  );
                })}

              {/* Resize handle */}
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  try {
                    boardRef.current?.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                  actionRef.current = {
                    type: 'resize',
                    id: node.id,
                    sx: e.clientX,
                    sy: e.clientY,
                    ow: node.width,
                    oh: node.height,
                  };
                }}
                className="absolute bottom-0 right-0 w-3.5 h-3.5 cursor-nwse-resize"
              />
            </div>
          );
        })}
      </div>

      {/* Bottom Floating Toolbar */}
      {/* Note picker lives outside the scrollable toolbar so it is not clipped */}
      {notePickerOpen && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-[4.5rem] left-1/2 -translate-x-1/2 z-40 w-60 max-w-[calc(100%-16px)] max-h-56 overflow-y-auto overscroll-contain rounded-xl border border-white/10 bg-zinc-900 p-1.5 shadow-2xl"
        >
          {(index?.notes || [])
            .filter((n) => n.ext === '.md')
            .map((n) => (
              <button
                key={n.path}
                onClick={() => {
                  addNode({ type: 'file', file: n.path, height: 120 });
                  setNotePickerOpen(false);
                }}
                className="w-full text-left px-2 py-1 rounded-lg hover:bg-white/10 text-xs text-zinc-200 truncate cursor-pointer"
              >
                {n.title}
              </button>
            ))}
        </div>
      )}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="canvas-toolbar absolute bottom-4 left-1/2 -translate-x-1/2 max-w-[calc(100%-16px)] flex items-center gap-1 overflow-x-auto no-scrollbar overscroll-x-contain rounded-2xl border border-white/10 bg-zinc-900/90 backdrop-blur-xl px-2.5 py-1.5 shadow-2xl z-30"
      >
        <button
          onClick={() => addNode({ type: 'text', text: 'Новая карточка' })}
          className="px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-xs text-zinc-200 flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <StickyNote className="w-3.5 h-3.5 text-violet-400" /> Карточка
        </button>
        <div className="relative shrink-0">
          <button
            onClick={() => setNotePickerOpen(!notePickerOpen)}
            className="px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-xs text-zinc-200 flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <FileText className="w-3.5 h-3.5 text-emerald-400" /> Заметка
          </button>
        </div>
        <button
          onClick={() => setUrlPrompt({ open: true, value: 'https://obsidian.md' })}
          className="px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-xs text-zinc-200 flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Globe className="w-3.5 h-3.5 text-sky-400" /> Ссылка
        </button>
        <button
          onClick={() => addNode({ type: 'group', label: 'Новая группа', width: 420, height: 280 })}
          className="px-2.5 py-1.5 rounded-xl hover:bg-white/10 text-xs text-zinc-200 flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Square className="w-3.5 h-3.5 text-amber-400" /> Группа
        </button>
        <div className="w-px h-5 bg-white/10 mx-1 shrink-0" />
        <button
          onClick={undo}
          title="Отменить (Ctrl+Z)"
          disabled={undoStackRef.current.length === 0}
          className="p-1.5 rounded-xl hover:bg-white/10 text-zinc-300 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          onClick={redo}
          title="Повторить (Ctrl+Shift+Z)"
          disabled={redoStackRef.current.length === 0}
          className="p-1.5 rounded-xl hover:bg-white/10 text-zinc-300 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
        >
          <Redo2 className="w-4 h-4" />
        </button>
        <button
          onClick={() => setSnapEnabled(!snapEnabled)}
          title={snapEnabled ? 'Привязка к сетке: ВКЛ' : 'Привязка к сетке: ВЫКЛ'}
          className={`p-1.5 rounded-xl hover:bg-white/10 cursor-pointer shrink-0 ${snapEnabled ? 'text-violet-400' : 'text-zinc-500'}`}
        >
          <Grid3x3 className="w-4 h-4" />
        </button>
        <button
          onClick={zoomToFit}
          title="Вписать всё в экран"
          className="p-1.5 rounded-xl hover:bg-white/10 text-zinc-300 cursor-pointer shrink-0"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        {selectedNodeId && (
          <>
            <div className="w-px h-5 bg-white/10 mx-1" />
            <button
              title="Редактировать / Открыть"
              onClick={() => {
                const node = doc.nodes.find((n) => n.id === selectedNodeId);
                if (!node) return;
                if (node.type === 'file' && node.file) void openFile(node.file);
                else {
                  setEditingNodeId(node.id);
                  setEditingDraft(node.type === 'group' ? node.label || '' : node.text || '');
                }
              }}
              className="p-1.5 rounded-xl hover:bg-white/10 text-zinc-200 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <div className="flex items-center gap-1 px-1">
              {Object.entries(CANVAS_COLORS).map(([k, v]) => (
                <button
                  key={k}
                  onClick={() =>
                    commit({
                      ...doc,
                      nodes: doc.nodes.map((n) => (n.id === selectedNodeId ? { ...n, color: k } : n)),
                    })
                  }
                  style={{ backgroundColor: v.dot }}
                  className="w-3.5 h-3.5 rounded-full cursor-pointer hover:scale-125 transition"
                />
              ))}
            </div>
            <button
              onClick={() => {
                commit({
                  nodes: doc.nodes.filter((n) => n.id !== selectedNodeId),
                  edges: doc.edges.filter((e) => e.fromNode !== selectedNodeId && e.toNode !== selectedNodeId),
                });
                setSelectedNodeId(null);
              }}
              className="p-1.5 rounded-xl hover:bg-red-500/20 text-red-400 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </>
        )}

        {selectedEdgeId && (
          <>
            <div className="w-px h-5 bg-white/10 mx-1" />
            <button
              onClick={() => {
                const curEdge = doc.edges.find((edge) => edge.id === selectedEdgeId);
                setEdgeLabelPrompt({ edgeId: selectedEdgeId, value: curEdge?.label || '' });
              }}
              className="px-2 py-1 rounded-lg hover:bg-white/10 text-xs text-zinc-200 flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Подпись
            </button>
            <button
              onClick={() => {
                commit({
                  ...doc,
                  edges: doc.edges.filter((e) => e.id !== selectedEdgeId),
                });
                setSelectedEdgeId(null);
              }}
              className="p-1.5 rounded-xl hover:bg-red-500/20 text-red-400 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </>
        )}
      </div>

      {/* Inline URL Card Modal */}
      {urlPrompt.open && (
        <div
          onClick={() => setUrlPrompt({ open: false, value: 'https://obsidian.md' })}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const raw = urlPrompt.value.trim();
              if (raw && isSafeHttpUrl(raw)) {
                addNode({ type: 'link', url: raw, height: 95 });
              }
              setUrlPrompt({ open: false, value: 'https://obsidian.md' });
            }}
            className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#181922] shadow-2xl p-4 space-y-3 text-xs"
          >
            <div className="text-sm font-bold text-white">Добавить веб-ссылку на Canvas</div>
            <input
              autoFocus
              value={urlPrompt.value}
              onChange={(e) => setUrlPrompt({ open: true, value: e.target.value })}
              placeholder="https://..."
              className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-zinc-100 outline-none focus:border-violet-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUrlPrompt({ open: false, value: 'https://obsidian.md' })}
                className="px-3 py-1.5 rounded-xl bg-white/10 text-zinc-200 cursor-pointer"
              >
                Отмена
              </button>
              <button type="submit" className="px-3 py-1.5 rounded-xl bg-violet-600 text-white cursor-pointer">
                Добавить
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inline Edge Label Modal */}
      {edgeLabelPrompt && (
        <div
          onClick={() => setEdgeLabelPrompt(null)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const target = edgeLabelPrompt;
              setEdgeLabelPrompt(null);
              commit({
                ...doc,
                edges: doc.edges.map((edge) =>
                  edge.id === target.edgeId ? { ...edge, label: target.value } : edge
                ),
              });
            }}
            className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#181922] shadow-2xl p-4 space-y-3 text-xs"
          >
            <div className="text-sm font-bold text-white">Подпись связи</div>
            <input
              autoFocus
              value={edgeLabelPrompt.value}
              onChange={(e) => setEdgeLabelPrompt({ ...edgeLabelPrompt, value: e.target.value })}
              placeholder="Название связи..."
              className="w-full rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-zinc-100 outline-none focus:border-violet-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEdgeLabelPrompt(null)}
                className="px-3 py-1.5 rounded-xl bg-white/10 text-zinc-200 cursor-pointer"
              >
                Отмена
              </button>
              <button type="submit" className="px-3 py-1.5 rounded-xl bg-violet-600 text-white cursor-pointer">
                Сохранить
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Minimap */}
      <div className="hidden md:block absolute bottom-4 right-4 w-36 h-24 rounded-xl border border-white/10 bg-black/50 backdrop-blur-md p-1.5 pointer-events-none">
        <div className="relative w-full h-full overflow-hidden">
          {doc.nodes.map((n) => (
            <div
              key={n.id}
              style={{
                left: `${Math.max(0, Math.min(90, (n.x + 200) / 14))}%`,
                top: `${Math.max(0, Math.min(85, (n.y + 200) / 10))}%`,
                width: `${Math.max(6, n.width / 16)}px`,
                height: `${Math.max(4, n.height / 14)}px`,
                backgroundColor: CANVAS_COLORS[n.color || '6']?.dot || '#8b5cf6',
              }}
              className="absolute rounded-[2px] opacity-70"
            />
          ))}
        </div>
      </div>
    </div>
  );
};
