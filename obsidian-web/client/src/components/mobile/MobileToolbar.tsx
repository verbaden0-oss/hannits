import React, { useEffect, useRef, useState } from 'react';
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
import { haptic, subscribeKeyboardHeight } from '../../lib/mobileNative';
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
import { useAppStore } from '../../store/useAppStore';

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
    className="min-w-[42px] h-11 px-2 flex items-center justify-center rounded-lg text-zinc-300 hover:bg-white/10 active:bg-violet-600/30 active:text-white shrink-0 transition cursor-pointer"
  >
    {children}
  </button>
);

export const MobileToolbar: React.FC = () => {
  const activeVaultId = useAppStore((s) => s.activeVaultId);
  const toast = useAppStore((s) => s.toast);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [bottomOffset, setBottomOffset] = useState(0);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Use optimized keyboard height subscription
    const unsubscribe = subscribeKeyboardHeight((height) => {
      setBottomOffset(height);
    });

    // Initial sync
    const vv = window.visualViewport;
    if (vv) {
      const offset = Math.max(0, window.innerHeight - (vv.height + vv.offsetTop));
      setBottomOffset(Math.round(offset));
    }

    return unsubscribe;
  }, []);

  // Ensure toolbar is visible when keyboard opens
  useEffect(() => {
    if (bottomOffset > 0 && toolbarRef.current) {
      // Force repaint to ensure toolbar is positioned correctly
      toolbarRef.current.style.transform = 'translateZ(0)';
    }
  }, [bottomOffset]);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void api.uploadAttachment(activeVaultId, file).then((res) => {
      insertTextAtCursor(`![[${res.path}]]\n`);
      toast(`Загружено: ${res.name}`, 'success');
    });
    e.target.value = '';
  };

  return (
    <div
      ref={toolbarRef}
      style={{ bottom: `${bottomOffset}px` }}
      className="no-print fixed left-0 right-0 z-30 h-12 border-t border-white/10 bg-[var(--bg-secondary)]/95 backdrop-blur-xl flex items-center will-change-transform"
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="flex-1 flex items-center gap-0.5 px-1.5 overflow-x-auto no-scrollbar">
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
        <ToolbarBtn title="Чек-лист" onAction={() => void insertAtLinePrefix('- [ ] ')}>
          <CheckSquare className="w-4 h-4" />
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
          className="min-w-[44px] h-11 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <Keyboard className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
