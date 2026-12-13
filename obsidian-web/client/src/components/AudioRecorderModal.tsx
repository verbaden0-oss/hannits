import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Upload, X } from 'lucide-react';
import { api } from '../lib/api';
import { getActiveEditorView } from '../lib/editorBridge';
import { useAppStore } from '../store/useAppStore';

export const AudioRecorderModal: React.FC = () => {
  const modal = useAppStore((s) => s.modal);
  const setModal = useAppStore((s) => s.setModal);
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const panes = useAppStore((s) => s.panes);
  const activePaneId = useAppStore((s) => s.activePaneId);
  const fileCache = useAppStore((s) => s.fileCache);
  const saveFileContent = useAppStore((s) => s.saveFileContent);
  const createNewNote = useAppStore((s) => s.createNewNote);
  const refreshVaultData = useAppStore((s) => s.refreshVaultData);
  const toast = useAppStore((s) => s.toast);

  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [level, setLevel] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const cleanupStreams = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    setLevel(0);
  };

  useEffect(() => {
    return () => {
      cleanupStreams();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (modal !== 'audio-recorder') {
      if (recording) mediaRecorderRef.current?.stop();
      cleanupStreams();
      setRecording(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal]);

  if (modal !== 'audio-recorder') return null;

  const startRecording = async () => {
    setErrMsg(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrMsg('Браузер не поддерживает запись аудио (MediaRecorder / HTTPS требуется вне localhost).');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
        setAudioUrl(null);
      }
      setAudioBlob(null);

      const candidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4;codecs=mp4a.40.2',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const mime = candidates.find((c) => MediaRecorder.isTypeSupported(c)) || '';
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const isApple = /iPad|iPhone|iPod|Safari/i.test(navigator.userAgent) && !/Chrome|Chromium/i.test(navigator.userAgent);
        const fallbackMime = mime || (isApple ? 'audio/mp4' : 'audio/webm');
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || fallbackMime });
        setAudioBlob(blob);
        setAudioUrl(URL.createObjectURL(blob));
        cleanupStreams();
      };

      // Live audio level meter
      try {
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          setLevel(Math.min(100, Math.round((sum / data.length / 128) * 100)));
          rafRef.current = window.requestAnimationFrame(tick);
        };
        tick();
      } catch {
        // level meter is optional
      }

      setElapsedSec(0);
      recorder.start();
      setRecording(true);
      timerRef.current = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    } catch (err) {
      setErrMsg(`Нет доступа к микрофону: ${(err as Error).message}`);
      cleanupStreams();
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const saveAndInsert = async () => {
    if (!audioBlob) return;
    setUploading(true);
    try {
      const ext = audioBlob.type.includes('ogg')
        ? 'ogg'
        : audioBlob.type.includes('mp4') || audioBlob.type.includes('aac') || audioBlob.type.includes('m4a')
        ? 'm4a'
        : 'weba';
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
      const file = new File([audioBlob], `recording-${stamp}.${ext}`, {
        type: audioBlob.type || 'audio/webm',
      });
      const uploaded = await api.uploadAttachment(activeVaultId, file);
      await refreshVaultData();

      const embed = `![[${uploaded.path}]]`;
      const view = getActiveEditorView();
      const activePane = panes.find((p) => p.id === activePaneId);
      const activeTab = activePane?.tabs.find((t) => t.id === activePane.activeTabId);

      if (view && activeTab?.kind === 'note') {
        const pos = view.state.selection.main.head;
        view.dispatch({ changes: { from: pos, insert: `\n${embed}\n` } });
      } else if (activeTab?.kind === 'note') {
        const cur = fileCache[activeTab.path]?.content || '';
        await saveFileContent(activeTab.path, `${cur.trimEnd()}\n\n${embed}\n`);
      } else {
        const title = `Голосовая заметка ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}-${pad(now.getMinutes())}`;
        await createNewNote('', title, `# ${title}\n\n${embed}\n`);
      }

      toast(`Аудиозапись сохранена: ${uploaded.path}`, 'success');
      setModal(null);
    } catch (err) {
      toast(`Ошибка сохранения аудио: ${(err as Error).message}`, 'error');
    } finally {
      setUploading(false);
    }
  };

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  return (
    <div
      onClick={() => {
        if (!recording && !audioBlob && !uploading) setModal(null);
      }}
      className="fixed inset-0 z-50 modal-backdrop anim-backdrop-in flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-white/15 bg-[#16171f] shadow-2xl overflow-hidden anim-modal-in"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 text-rose-400" />
            <h2 className="text-sm font-bold text-white">Диктофон (Audio Recorder)</h2>
          </div>
          <button
            onClick={() => setModal(null)}
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-center">
          <div className="text-3xl font-mono font-bold text-zinc-100 tabular-nums">
            {mm}:{ss}
          </div>

          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full w-full origin-left bg-gradient-to-r from-violet-500 to-rose-500 transition-transform duration-75"
              style={{ transform: `scaleX(${recording ? Math.max(0.04, level / 100) : 0})` }}
            />
          </div>

          {errMsg && (
            <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl p-2.5">
              {errMsg}
            </div>
          )}

          <div className="flex justify-center gap-3">
            {!recording ? (
              <button
                onClick={() => void startRecording()}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Mic className="w-4 h-4" /> Начать запись
              </button>
            ) : (
              <button
                onClick={stopRecording}
                className="px-4 py-2.5 rounded-xl bg-zinc-700 hover:bg-zinc-600 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Square className="w-4 h-4" /> Остановить
              </button>
            )}
          </div>

          {audioUrl && (
            <div className="space-y-3 pt-2 border-t border-white/10">
              <audio controls src={audioUrl} className="w-full" />
              <button
                disabled={uploading}
                onClick={() => void saveAndInsert()}
                className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Сохранение...' : 'Сохранить во вложения и вставить ![[...]]'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
