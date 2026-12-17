import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';

export default function SelectionAskButton({ containerRef, onAskSelection }) {
  const [popup, setPopup] = useState(null);

  useEffect(() => {
    const updateSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        setPopup(null);
        return;
      }

      const text = sel.toString().trim();
      if (text.length < 2 || text.length > 160) {
        setPopup(null);
        return;
      }

      const anchorNode = sel.anchorNode;
      if (!containerRef?.current || !anchorNode || !containerRef.current.contains(anchorNode)) {
        setPopup(null);
        return;
      }

      // Ignore selections inside input/textarea
      const parentEl = anchorNode.nodeType === 3 ? anchorNode.parentElement : anchorNode;
      if (parentEl && parentEl.closest('input, textarea, select')) {
        setPopup(null);
        return;
      }

      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        setPopup(null);
        return;
      }

      const contextSentence = parentEl?.textContent?.trim()?.slice(0, 220) || text;
      setPopup({
        text,
        contextSentence,
        top: Math.max(12, rect.top - 42),
        left: Math.min(window.innerWidth - 110, Math.max(12, rect.left + rect.width / 2 - 42)),
      });
    };

    const handleClearOnScroll = () => setPopup(null);

    document.addEventListener('mouseup', updateSelection);
    document.addEventListener('touchend', updateSelection);
    document.addEventListener('keyup', updateSelection);
    window.addEventListener('scroll', handleClearOnScroll, true);

    return () => {
      document.removeEventListener('mouseup', updateSelection);
      document.removeEventListener('touchend', updateSelection);
      document.removeEventListener('keyup', updateSelection);
      window.removeEventListener('scroll', handleClearOnScroll, true);
    };
  }, [containerRef]);

  if (!popup) return null;

  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        const prompt = `Giải thích nghĩa và cách dùng cụm/từ tiếng Anh "${popup.text}" trong ngữ cảnh câu: "${popup.contextSentence}". Giải thích thật ngắn gọn, dễ hiểu cho người mất gốc TOEIC 0-350.`;
        onAskSelection(prompt, `Cụm từ: "${popup.text}"`);
        window.getSelection()?.removeAllRanges();
        setPopup(null);
      }}
      style={{ top: `${popup.top}px`, left: `${popup.left}px` }}
      className="fixed z-50 inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-lg ring-2 ring-white transition hover:bg-indigo-700"
    >
      <Sparkles className="h-3.5 w-3.5" /> Hỏi AI
    </button>
  );
}
