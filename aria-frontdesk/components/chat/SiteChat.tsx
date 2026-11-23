"use client";

import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { call, newVisitor, visitorId } from "@/lib/client";
import { Mark } from "../ui";
import { ChatBody, useInject, type ChatMsg, type Inject } from "./ChatBody";

/** Website chat, wired to the live agent. */
export function SiteChat({ slug, agent, clinic, hinglish, className, inject }: { slug: string; agent: string; clinic: string; hinglish: boolean; className?: string; inject?: Inject }) {
  const key = `aria.visitor.${slug}`;
  const [visitor, setVisitor] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [busy, setBusy] = useState(false);
  const [aiOn, setAiOn] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setVisitor(visitorId(key)), [key]);

  const load = useCallback(async () => {
    if (!visitor) return;
    try {
      const r = await call<{ messages: ChatMsg[]; aiOn: boolean }>(`/api/pub/${slug}/chatLoad`, { visitor });
      setMessages(r.messages);
      setAiOn(r.aiOn);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Can't open the chat.");
    }
  }, [slug, visitor]);

  // pick up replies from the clinic team
  useEffect(() => {
    void load();
    const t = setInterval(() => {
      if (document.visibilityState === "visible" && !busy) void load();
    }, 4000);
    return () => clearInterval(t);
  }, [load, busy]);

  const send = async (text: string) => {
    if (!visitor || busy) return;
    setBusy(true);
    setMessages((m) => [...m, { id: `tmp-${Date.now()}`, author: "patient", body: text, quick: [], at: Date.now() }]);
    try {
      const r = await call<{ messages: ChatMsg[] }>(`/api/pub/${slug}/chatSend`, { visitor, text });
      setMessages(r.messages);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't send. Try again.");
    } finally {
      setBusy(false);
    }
  };

  useInject(inject, send);

  const restart = () => {
    const v = newVisitor();
    try {
      localStorage.setItem(key, v);
    } catch {
      // private window: the new id still works for this page
    }
    setMessages([]);
    setVisitor(v);
  };

  return (
    <section aria-label={`Chat with ${agent}`} className={className}>
      <header className="flex items-center gap-3 bg-brand px-4 py-3 text-white">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15"><Mark className="h-5 w-5" /></span>
        <div className="mr-auto leading-tight">
          <p className="font-semibold">{agent}</p>
          <p className="text-xs text-white/80">{aiOn ? `AI assistant at ${clinic}` : `${clinic} team`}</p>
        </div>
        <button onClick={restart} aria-label="Start a new chat" title="Start a new chat" className="rounded-lg p-2 hover:bg-white/10"><RotateCcw className="h-4 w-4" /></button>
      </header>
      <ChatBody key={visitor ?? "none"} messages={messages} onSend={send} agent={agent} busy={busy} aiOn={aiOn} error={error} placeholder={hinglish ? "Hindi ya English mein likhiye" : "Ask anything, or book a visit"} />
    </section>
  );
}
