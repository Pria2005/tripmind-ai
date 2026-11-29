"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Check, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import { saveChat } from "@/lib/client/storage";
import { SAMPLE_PROMPTS } from "@/lib/constants";
import type { ChatMessage, Trip } from "@/types/trip";
import { useToast } from "../ui/Toast";

interface ChatResponse {
  reply: string;
  trip: Trip;
  changes: string[];
  notes: string[];
  suggestions: string[];
  engine: "openai" | "demo";
}

interface Props {
  trip: Trip;
  initialMessages: ChatMessage[];
  onTripChange: (t: Trip) => void;
}

const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now() + Math.random()));

export function ChatAssistant({ trip, initialMessages, onTripChange }: Props) {
  const toast = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastUndo, setLastUndo] = useState<Trip | null>(null);
  const [suggest, setSuggest] = useState<string[]>(SAMPLE_PROMPTS.slice(0, 4));
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => setMessages(initialMessages), [trip.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  async function send(text: string) {
    const msg = text.trim();
    if (!msg || busy) return;
    const userMsg: ChatMessage = { id: uid(), role: "user", content: msg, createdAt: new Date().toISOString() };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput("");
    setBusy(true);
    try {
      const history = messages.slice(-10).map((m) => ({ role: m.role, content: m.content }));
      const res = await apiFetch<ChatResponse>("/api/chat", { method: "POST", body: JSON.stringify({ message: msg, trip, history }) });
      const reply: ChatMessage = { id: uid(), role: "assistant", content: res.reply, createdAt: new Date().toISOString(), changes: res.changes, suggestions: res.suggestions };
      const all = [...next, reply];
      setMessages(all);
      saveChat(trip.id, all);
      if (res.changes.length > 0) {
        setLastUndo(trip);
        onTripChange(res.trip);
      }
      if (res.suggestions?.length) setSuggest(res.suggestions);
    } catch (e) {
      const m = e instanceof ClientApiError ? e.message : "The assistant couldn't be reached.";
      toast.push({ tone: "error", title: "Assistant error", body: m });
      setMessages((cur) => [...cur, { id: uid(), role: "assistant", content: `Sorry — ${m} Try again in a moment.`, createdAt: new Date().toISOString() }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-[480px] flex-col">
      <div ref={scroller} className="scroll-thin flex-1 space-y-4 overflow-y-auto pr-1" aria-live="polite">
        {messages.length === 0 && (
          <div className="rounded-2xl bg-paper-200/60 p-4 text-[14px] leading-relaxed text-ink-soft">
            <p className="flex items-center gap-2 font-semibold text-ink"><Sparkles size={16} className="text-clay-500" /> Ask me to change anything.</p>
            <p className="mt-1.5">I can swap stops, move things between days, change the pace, cut costs, or answer questions about {trip.destination.name} from the local guides.</p>
          </div>
        )}
        <AnimatePresence initial={false}>
          {messages.map((m) => (
            <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <div className={m.role === "user" ? "max-w-[85%] rounded-2xl rounded-br-md bg-moss-700 px-4 py-2.5 text-[14px] leading-relaxed text-paper-50" : "max-w-[92%] rounded-2xl rounded-bl-md border border-ink/10 bg-paper-50 px-4 py-3 text-[14px] leading-relaxed text-ink-soft"}>
                <p className="whitespace-pre-wrap">{m.content}</p>
                {m.changes && m.changes.length > 0 && (
                  <ul className="mt-2.5 space-y-1 border-t border-dashed border-ink/15 pt-2.5 text-[12.5px]">
                    {m.changes.map((c, i) => (
                      <li key={i} className="flex gap-1.5 text-moss-700"><Check size={14} className="mt-0.5 shrink-0" /> {c}</li>
                    ))}
                  </ul>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        {busy && (
          <div className="flex items-center gap-1.5 pl-2 text-ink-faint" aria-label="Assistant is thinking">
            {[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-ink-faint" style={{ animationDelay: `${i * 120}ms` }} />)}
          </div>
        )}
      </div>

      {lastUndo && (
        <button className="mt-2 inline-flex items-center gap-1.5 self-start rounded-full border border-ink/15 px-3 py-1 text-[12px] font-medium text-ink-soft hover:bg-ink/5" onClick={() => { onTripChange(lastUndo); setLastUndo(null); toast.push({ tone: "info", title: "Reverted the last assistant change" }); }}>
          <RotateCcw size={12} /> Undo last change
        </button>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5">
        {suggest.slice(0, 4).map((s) => (
          <button key={s} disabled={busy} onClick={() => send(s)} className="rounded-full border border-ink/15 bg-paper-50 px-3 py-1.5 text-left text-[12.5px] text-ink-soft transition-colors hover:border-clay-400 hover:text-clay-700 disabled:opacity-50">{s}</button>
        ))}
      </div>

      <form className="mt-3 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <textarea
          className="field max-h-32 min-h-[48px] resize-none py-3"
          rows={1}
          value={input}
          maxLength={1000}
          placeholder="e.g. Swap day 2 lunch for something vegetarian"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
          aria-label="Message the assistant"
        />
        <button type="submit" disabled={busy || !input.trim()} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-clay-500 text-paper-50 transition hover:bg-clay-600 disabled:opacity-40" aria-label="Send"><ArrowUp size={20} /></button>
      </form>
    </div>
  );
}
