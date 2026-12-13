import React, { useEffect, useRef } from 'react';
import {
  Bold,
  CheckSquare,
  Code,
  FileImage,
  Hash,
  Heading2,
  Highlighter,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Keyboard,
  Link,
  Link2,
  List,
  ListOrdered,
  MessageSquareCode,
  Quote,
  Redo2,
  Strikethrough,
  Undo2,
} from 'lucide-react';
import { api } from '../../lib/api';
import { compressImageToWebp } from '../../lib/imageCompress';
import { haptic } from '../../lib/mobileNative';
import {
  blur,
  insertAtLinePrefix,
  insertTextAtCursor,
  runIndentLess,
  runIndentMore,
  runRedo,
  runUndo,
  wrap,
} from '../../lib/editorBridge';
import { usePresence } from '../../lib/usePresence';
import { useAppStore } from '../../store/useAppStore';

interface MobileToolbarProps {
  visible: boolean;
}

interface ToolbarBtnProps {
  title: string;
  onAction: () => void;
  children: React.ReactNode;
}

const ToolbarBtn: React.FC<ToolbarBtnProps> = ({ title, onAction, children }) => (
  <button
    type="button"
    title={title}
    aria-label={title}
    onMouseDown={(e) => e.preventDefault()}
    onPointerDown={(e) => e.preventDefault()}
    onClick={() => {
      haptic('light');
      onAction();
    }}
    className="min-w-[42px] h-11 px-2 flex items-center justify-center rounded-lg text-zinc-300 hover:bg-white/10 active:bg-violet-600/30 active:text-white active:scale-90 shrink-0 transition-[transform,background-color,color] duration-150 cursor-pointer"
  >
    {children}
  </button>
);

export const MobileToolbar: React.FC<MobileToolbarProps> = ({ visible }) => {
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const toast = useAppStore((s) => s.toast);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const outerRef = useRef<HTMLDivElement>(null);
  const { mounted, visible: shown } = usePresence(visible, 200);

  useEffect(() => {
    if (!mounted) return;
    const vv = window.visualViewport;
    if (!vv) return;
    let rafId = 0;

    const applyPosition = () => {
      rafId = 0;
      const el = outerRef.current;
      if (!el) return;
      const keyboardOpen = vv.height < window.innerHeight - 90;
      const isIosPwa = document.documentElement.classList.contains('ios-pwa');
      if (keyboardOpen || isIosPwa) {
        const y = Math.round(vv.offsetTop + vv.height - 48);
        el.style.top = '0px';
        el.style.bottom = 'auto';
        el.style.transform = `translate3d(0, ${y}px, 0)`;
      } else {
        el.style.top = 'auto';
        el.style.bottom = '0px';
        el.style.transform = 'translate3d(0, 0, 0)';
      }
    };

    const schedule = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(applyPosition);
    };

    applyPosition();
    vv.addEventListener('resize', schedule);
    vv.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      vv.removeEventListener('resize', schedule);
      vv.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [mounted]);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0) return;
    void Promise.all(files.map((file) => compressImageToWebp(file)))
      .then((compressed) => Promise.all(compressed.map((file) => api.uploadAttachment(activeVaultId, file))))
      .then((results) => {
        insertTextAtCursor(results.map((r) => `![[${r.path}]]\n`).join(''));
        toast(`Загружено файлов: ${results.length}`, 'success');
      })
      .catch((err) => {
        toast(`Ошибка загрузки: ${(err as Error).message}`, 'error');
      });
  };

  if (!mounted) return null;

  return (
    <div
      ref={outerRef}
      style={{ bottom: '0px' }}
      className="no-print fixed left-0 right-0 z-30 h-12 pointer-events-none will-change-transform"
      onMouseDown={(e) => e.preventDefault()}
    >
      <div
        className={`h-full w-full pointer-events-auto border-t border-white/10 bg-[var(--bg-secondary)]/95 md:backdrop-blur-xl flex items-center transition-[transform,opacity] duration-200 ease-spring will-change-transform ${
          shown ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0'
        }`}
      >
      <div className="flex-1 flex items-center gap-0.5 px-1.5 overflow-x-auto no-scrollbar">
        <ToolbarBtn title="Чек-лист (- [ ])" onAction={() => void insertAtLinePrefix('- [ ] ')}>
          <CheckSquare className="w-4 h-4 text-violet-300" />
        </ToolbarBtn>
        <ToolbarBtn title="Отменить (Undo)" onAction={() => void runUndo()}>
          <Undo2 className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Повторить (Redo)" onAction={() => void runRedo()}>
          <Redo2 className="w-4 h-4" />
        </ToolbarBtn>

        <div className="w-px h-5 bg-white/10 mx-0.5 shrink-0" />

        <ToolbarBtn title="Вики-ссылка [[ ]]" onAction={() => void wrap('[[', ']]')}>
          <Link2 className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Встроить ![[ ]]" onAction={() => void wrap('![[', ']]')}>
          <FileImage className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Тег #" onAction={() => void insertTextAtCursor('#')}>
          <Hash className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Прикрепить файл" onAction={() => fileInputRef.current?.click()}>
          <ImagePlus className="w-4 h-4" />
        </ToolbarBtn>

        <div className="w-px h-5 bg-white/10 mx-0.5 shrink-0" />

        <ToolbarBtn title="Заголовок ##" onAction={() => void insertAtLinePrefix('## ')}>
          <Heading2 className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Жирный" onAction={() => void wrap('**', '**')}>
          <Bold className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Курсив" onAction={() => void wrap('*', '*')}>
          <Italic className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Зачёркнутый" onAction={() => void wrap('~~', '~~')}>
          <Strikethrough className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Выделение ==" onAction={() => void wrap('==', '==')}>
          <Highlighter className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Код" onAction={() => void wrap('`', '`')}>
          <Code className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Цитата" onAction={() => void insertAtLinePrefix('> ')}>
          <Quote className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Комментарий %%" onAction={() => void wrap('%%', '%%')}>
          <MessageSquareCode className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Внешняя ссылка" onAction={() => void wrap('[', '](https://)')}>
          <Link className="w-4 h-4" />
        </ToolbarBtn>

        <div className="w-px h-5 bg-white/10 mx-0.5 shrink-0" />

        <ToolbarBtn title="Маркированный список" onAction={() => void insertAtLinePrefix('- ')}>
          <List className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Нумерованный список" onAction={() => void insertAtLinePrefix('1. ')}>
          <ListOrdered className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Увеличить отступ" onAction={() => void runIndentMore()}>
          <IndentIncrease className="w-4 h-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Уменьшить отступ" onAction={() => void runIndentLess()}>
          <IndentDecrease className="w-4 h-4" />
        </ToolbarBtn>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleUpload}
      />

      <div className="border-l border-white/10 pl-1 pr-1.5 shrink-0">
        <button
          type="button"
          title="Скрыть клавиатуру"
          aria-label="Скрыть клавиатуру"
          onMouseDown={(e) => e.preventDefault()}
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => blur()}
          className="min-w-[44px] h-11 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 active:scale-90 transition-[transform,background-color,color] duration-150 cursor-pointer"
        >
          <Keyboard className="w-4 h-4" />
        </button>
      </div>
      </div>
    </div>
  );
};
