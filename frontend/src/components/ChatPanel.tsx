import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { ChatMessage } from '../types';
import { RoleBadge } from './RoleBadge';

interface ChatPanelProps {
  messages: ChatMessage[];
  selfId: string;
  onSendMessage: (text: string) => void;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({ messages, selfId, onSendMessage }) => {
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setDraft('');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <p className="text-xs text-[#71717A]">No messages yet.</p>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.isSystem || msg.senderRole === 'system') {
              return (
                <div
                  key={msg.id}
                  className="flex items-baseline justify-between gap-2 py-1 text-[11px] text-[#71717A] border-b border-[#1E1E22]"
                >
                  <span className="break-words">{msg.text}</span>
                  <span className="font-mono text-[10px] tabular-nums shrink-0">
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    })}
                  </span>
                </div>
              );
            }

            const isSelf = msg.senderId === selfId;
            return (
              <div key={msg.id} className="space-y-0.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-medium text-[#FAFAFA]">
                    {msg.senderName}
                  </span>
                  {isSelf && <span className="text-[11px] text-[#71717A]">(you)</span>}
                  <RoleBadge role={msg.senderRole} compact />
                  <span className="ml-auto text-[11px] font-mono tabular-nums text-[#71717A]">
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    })}
                  </span>
                </div>
                <p className="text-[13px] text-[#A1A1AA] break-words whitespace-pre-wrap leading-snug">
                  {msg.text}
                </p>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="shrink-0 p-2.5 border-t border-[#27272A] bg-[#111113] flex gap-2"
      >
        <input
          type="text"
          value={draft}
          maxLength={500}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message room..."
          className="flex-1 h-8 rounded-md bg-[#18181B] border border-[#27272A] focus:border-[#3F3F46] focus:outline-none px-2.5 text-xs text-[#FAFAFA] placeholder:text-[#71717A] transition-colors duration-100"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="inline-flex items-center justify-center h-8 w-8 rounded-md bg-[#F4F4F5] hover:bg-[#FAFAFA] disabled:bg-[#18181B] disabled:text-[#71717A] disabled:border disabled:border-[#27272A] text-[#0B0B0C] transition-colors duration-100 cursor-pointer disabled:cursor-not-allowed"
          aria-label="Send message"
        >
          <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </form>
    </div>
  );
};
