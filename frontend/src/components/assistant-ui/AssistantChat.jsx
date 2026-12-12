import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Sparkles,
  Send,
  Mic,
  MicOff,
  ArrowUpRight,
  Plus,
  X,
  PanelRightClose,
  PanelRightOpen,
  MessageSquare,
  ChevronDown,
  Trash2,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useVoiceInput } from "@/hooks/useVoiceInput";
import { useLanguage } from "@/lib/i18n";

export default function AssistantChat({
  messages = [],
  sending = false,
  sessions = [],
  activeSessionId = null,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  collapsed = false,
  onToggleCollapse,
  openPoem = null,
  openPoemMuted = false,
  onToggleMuteOpenPoem,
  extraAttachedPoems = [],
  onDetachExtraPoem,
  onSendMessage,
  onSelectPoemLink,
  inputRef = null,
}) {
  const { speechLang, t } = useLanguage();
  const [input, setInput] = useState("");
  const [advisorEnabled, setAdvisorEnabled] = useState(false);
  const [chatsOpen, setChatsOpen] = useState(false);
  const [liveVoiceText, setLiveVoiceText] = useState("");
  const [pendingVoice, setPendingVoice] = useState(null);

  const bottomRef = useRef(null);
  const localInputRef = useRef(null);
  const pendingAutoRecordRef = useRef(false);

  const mode = advisorEnabled ? "rhyme_advisor" : "assistant";
  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;

  const setTextareaRef = (el) => {
    localInputRef.current = el;
    if (typeof inputRef === "function") {
      inputRef(el);
    } else if (inputRef) {
      inputRef.current = el;
    }
  };

  useLayoutEffect(() => {
    const el = localInputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(112, Math.max(40, el.scrollHeight))}px`;
  }, [input, collapsed]);

  const voice = useVoiceInput({
    lang: speechLang,
    mode: "chat",
    autoStopSilenceMs: 2400,
    messages: {
      unsupported: t("chat.voiceUnsupported"),
      denied: t("chat.voiceDenied"),
      micError: t("chat.voiceMicError"),
      micAccess: t("chat.voiceMicAccess"),
      transcribeFail: t("chat.voiceTranscribeFail"),
    },
    onLiveUpdate: ({ committed, interim }) => {
      const live = [committed, interim].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
      setLiveVoiceText(live);
    },
    onFinalTranscript: (finalText) => {
      const clean = String(finalText || "").trim();
      setLiveVoiceText("");
      if (clean) {
        setPendingVoice(clean);
      }
    },
  });

  useEffect(() => {
    if (!chatsOpen && !collapsed) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, sending, chatsOpen, collapsed, liveVoiceText, pendingVoice, voice.isListening]);

  useEffect(() => {
    if (!collapsed && pendingAutoRecordRef.current) {
      pendingAutoRecordRef.current = false;
      setChatsOpen(false);
      setPendingVoice(null);
      setLiveVoiceText("");
      voice.toggle();
    }
  }, [collapsed, voice]);

  const submitText = async (textToSend, forcedMode = mode) => {
    const clean = textToSend.trim();
    if (!clean || sending) return;
    if (voice.isListening) {
      voice.stop();
    }
    setInput("");
    setChatsOpen(false);
    await onSendMessage?.({
      message: clean,
      mode: forcedMode,
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitText(input, mode);
  };

  const handleKeyDown = (e) => {
    if (e.nativeEvent?.isComposing || e.isComposing) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitText(input, mode);
    }
  };

  const handleSpeakToggle = () => {
    if (voice.isListening) {
      voice.stop();
      return;
    }
    setChatsOpen(false);
    setPendingVoice(null);
    setLiveVoiceText("");
    voice.toggle();
  };

  const handleConfirmPendingVoice = async () => {
    const clean = String(pendingVoice || "").trim();
    if (!clean || sending) return;
    setPendingVoice(null);
    setChatsOpen(false);
    await onSendMessage?.({
      message: clean,
      mode,
    });
  };

  if (collapsed) {
    return (
      <div className="flex h-full flex-col items-center justify-between rounded-xl border border-border bg-card py-3 px-1.5 shadow-xs">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={onToggleCollapse}
          title={t("studio.expandAssistant")}
          aria-label={t("studio.expandAssistant")}
        >
          <PanelRightOpen className="size-4 text-primary" />
        </Button>

        <button
          type="button"
          onClick={onToggleCollapse}
          className="flex flex-col items-center gap-2 py-2 text-muted-foreground hover:text-foreground transition-colors"
          title={t("studio.expandAssistant")}
        >
          <Sparkles className="size-4 text-primary" />
          <span
            className="text-[11px] font-medium tracking-wider uppercase"
            style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
          >
            {t("studio.assistantLabel")}
          </span>
        </button>

        <Button
          type="button"
          variant="default"
          size="icon-xs"
          onClick={() => {
            pendingAutoRecordRef.current = true;
            onToggleCollapse?.();
          }}
          title={t("chat.speakToChat")}
          aria-label={t("chat.speakToChat")}
        >
          <Mic className="size-3.5" />
        </Button>
      </div>
    );
  }

  const dedupExtras = extraAttachedPoems.filter((p) => p.id !== openPoem?.id);

  return (
    <Card className="flex h-full min-h-0 flex-col border-primary/20 bg-card">
      {/* Fixed Two-Row Header (Zero Layout Jump) */}
      <CardHeader className="shrink-0 border-b border-border/80 bg-secondary/40 px-4 py-3">
        <div className="flex flex-nowrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setChatsOpen((v) => !v)}
              className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
              title={chatsOpen ? t("studio.backToChat") : t("studio.chatsBtn")}
            >
              <MessageSquare className="size-3.5 shrink-0 text-primary" />
              <span className="truncate max-w-[165px]">
                {activeSession?.title || t("studio.chatsBtn")}
              </span>
              <span className="shrink-0 text-[10px] text-muted-foreground">
                ({sessions.length})
              </span>
              <ChevronDown
                className={`size-3 shrink-0 text-muted-foreground transition-transform ${
                  chatsOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => {
                setChatsOpen(false);
                onNewChat?.();
              }}
              title={t("studio.newChat")}
              aria-label={t("studio.newChat")}
            >
              <Plus className="size-3.5" />
            </Button>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onToggleCollapse}
            title={t("studio.collapseAssistant")}
            aria-label={t("studio.collapseAssistant")}
          >
            <PanelRightClose className="size-4 text-muted-foreground" />
          </Button>
        </div>

        {/* Stable Creative Advisor Row */}
        <div className="mt-2.5 flex flex-nowrap items-center justify-between gap-3 border-t border-border/60 pt-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-foreground">
              {t("chat.creativeAdvisor")}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {advisorEnabled ? t("chat.advisorOnHint") : t("chat.advisorOffHint")}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={advisorEnabled}
            aria-label={t("chat.creativeAdvisor")}
            onClick={() => setAdvisorEnabled((v) => !v)}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
              advisorEnabled ? "border-accent bg-accent" : "border-border bg-muted"
            }`}
          >
            <span
              className={`inline-block size-3.5 rounded-full bg-white shadow-xs transition-transform ${
                advisorEnabled ? "translate-x-4" : "translate-x-0.5"
              }`}
            />
          </button>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 min-h-0 flex-col gap-3 p-3.5">
        {chatsOpen ? (
          /* Inline Chats History Drawer */
          <div className="flex-1 min-h-0 space-y-2 overflow-y-auto rounded-xl border border-border/70 bg-background/60 p-3">
            <div className="flex items-center justify-between pb-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t("studio.chatsBtn")}
              </span>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => {
                  setChatsOpen(false);
                  onNewChat?.();
                }}
              >
                <Plus className="size-3" />
                {t("studio.newChat")}
              </Button>
            </div>

            {sessions.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                {t("studio.emptyChats")}
              </p>
            ) : (
              sessions.map((sess) => {
                const isActive = sess.id === activeSessionId;
                return (
                  <div
                    key={sess.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      onSelectSession?.(sess);
                      setChatsOpen(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectSession?.(sess);
                        setChatsOpen(false);
                      }
                    }}
                    className={`group flex cursor-pointer items-start justify-between gap-2 rounded-lg border p-2.5 text-left transition-all ${
                      isActive
                        ? "border-primary bg-primary/8 shadow-xs"
                        : "border-border/80 bg-card hover:bg-secondary/50"
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {sess.title}
                      </p>
                      {sess.preview && (
                        <p className="line-clamp-1 text-[11px] text-muted-foreground">
                          {sess.preview}
                        </p>
                      )}
                      <p className="text-[10px] text-muted-foreground">
                        {t("studio.messagesCount", { n: sess.message_count ?? 0 })}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => onDeleteSession?.(e, sess.id)}
                      aria-label={t("studio.deleteChatTitle")}
                      title={t("studio.deleteChatTitle")}
                      className="rounded-md p-1 text-muted-foreground opacity-60 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          /* Independently Scrollable Message Feed */
          <div className="flex-1 min-h-0 space-y-3 overflow-y-auto rounded-xl border border-border/70 bg-background/60 p-3">
            {messages.length === 0 && !voice.isListening && pendingVoice === null ? (
              <div className="py-10 text-center text-xs leading-relaxed text-muted-foreground">
                {t("chat.emptyFeed")}
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isUser = msg.role === "user";
                return (
                  <div
                    key={msg.id || idx}
                    className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[92%] rounded-xl px-3.5 py-2 text-sm leading-relaxed whitespace-pre-line ${
                        isUser
                          ? "bg-primary text-primary-foreground"
                          : "border border-border bg-card text-card-foreground shadow-xs"
                      }`}
                    >
                      {!isUser && msg.mode === "rhyme_advisor" && (
                        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-accent">
                          {t("chat.creativeAdvisor")}
                        </div>
                      )}

                      <p>{msg.content}</p>

                      {!isUser && Array.isArray(msg.links) && msg.links.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5 border-t border-border/70 pt-2">
                          {msg.links.map((link) => (
                            <button
                              key={link.poem_id}
                              type="button"
                              onClick={() => onSelectPoemLink?.(link.poem_id)}
                              className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/8 px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
                            >
                              <span>{t("chat.openPoem", { title: link.title })}</span>
                              <ArrowUpRight className="size-3.5" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {/* Live Dictation Bubble in Chat */}
            {voice.isListening && (
              <div className="flex flex-col items-end">
                <div className="max-w-[92%] rounded-xl border border-accent/40 bg-accent/10 px-3.5 py-2.5 text-sm text-foreground shadow-xs">
                  <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold text-accent">
                    <span className="inline-block size-2 animate-pulse rounded-full bg-accent" />
                    <span>{t("chat.voiceListeningLabel")}</span>
                  </div>
                  <p className="whitespace-pre-line">
                    {liveVoiceText || "..."}
                  </p>
                </div>
              </div>
            )}

            {/* Voice Confirmation Card */}
            {pendingVoice !== null && !voice.isListening && (
              <div className="flex flex-col items-end">
                <div className="w-full max-w-[96%] rounded-xl border border-primary/35 bg-card p-3 shadow-sm space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-primary">
                    <span>{t("chat.voiceConfirmTitle")}</span>
                  </div>
                  <textarea
                    rows={3}
                    value={pendingVoice}
                    onChange={(e) => setPendingVoice(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.nativeEvent?.isComposing || e.isComposing) return;
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleConfirmPendingVoice();
                      }
                    }}
                    className="w-full resize-none rounded-lg border border-input bg-background/70 px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => setPendingVoice(null)}
                    >
                      {t("chat.cancelVoice")}
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      disabled={sending || !pendingVoice.trim()}
                      onClick={handleConfirmPendingVoice}
                    >
                      <Check className="size-3.5" />
                      <span>{t("chat.confirmSend")}</span>
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {sending && (
              <div className="text-xs italic text-muted-foreground">{t("chat.thinking")}</div>
            )}
            <div ref={bottomRef} />
          </div>
        )}

        {/* Two Equal Bottom Blocks: (1) Text Input + Send, (2) Prominent Hero Speak Button */}
        <form onSubmit={handleSubmit} className="shrink-0 space-y-2.5">
          {/* Open-Poem Default Context & Extra Multi-Select Chips */}
          {(openPoem || dedupExtras.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {openPoem && !openPoemMuted && (
                <span className="inline-flex max-w-[230px] items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                  <span className="truncate">
                    {t("chat.openContextPrefix")}: «{openPoem.title}»
                  </span>
                  <button
                    type="button"
                    onClick={onToggleMuteOpenPoem}
                    title={t("chat.muteOpenPoem")}
                    aria-label={t("chat.muteOpenPoem")}
                    className="rounded-full p-0.5 hover:bg-primary/15"
                  >
                    <X className="size-2.5" />
                  </button>
                </span>
              )}

              {openPoem && openPoemMuted && (
                <button
                  type="button"
                  onClick={onToggleMuteOpenPoem}
                  className="inline-flex items-center gap-1 rounded-md border border-dashed border-border bg-secondary/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                >
                  <Plus className="size-3" />
                  <span>{t("chat.reattachOpen")}</span>
                </button>
              )}

              {dedupExtras.map((poem) => (
                <span
                  key={poem.id}
                  className="inline-flex max-w-[200px] items-center gap-1 rounded-full border border-border bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-foreground"
                >
                  <span className="truncate">«{poem.title}»</span>
                  <button
                    type="button"
                    onClick={() => onDetachExtraPoem?.(poem.id)}
                    aria-label={t("chat.detachPoem")}
                    className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="size-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Block 1: Text Input + Send */}
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label htmlFor="assistant-chat-input" className="sr-only">
                {t("chat.defaultTitle")}
              </label>
              <textarea
                ref={setTextareaRef}
                id="assistant-chat-input"
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  advisorEnabled
                    ? t("chat.placeholderAdvisor")
                    : t("chat.placeholderArchive")
                }
                className="w-full max-h-28 resize-none overflow-y-auto rounded-xl border border-input bg-card px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground/75 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
              />
            </div>

            <Button type="submit" size="sm" disabled={sending || !input.trim()}>
              <Send className="size-3.5" />
              <span>{t("chat.send")}</span>
            </Button>
          </div>

          {/* Block 2: Prominent Hero Speak Button */}
          <div className="space-y-1">
            <button
              type="button"
              onClick={handleSpeakToggle}
              aria-pressed={voice.isListening}
              className={`flex w-full items-center justify-center gap-2.5 rounded-xl px-4 py-3 text-sm font-semibold shadow-sm transition-all cursor-pointer ${
                voice.isListening
                  ? "bg-accent text-accent-foreground ring-2 ring-accent/40 animate-pulse"
                  : "bg-primary text-primary-foreground hover:bg-primary/90"
              }`}
            >
              {voice.isListening ? (
                <>
                  <MicOff className="size-4.5" />
                  <span>{t("chat.stopSpeaking")}</span>
                </>
              ) : (
                <>
                  <Mic className="size-4.5" />
                  <span>{t("chat.speakToChat")}</span>
                </>
              )}
            </button>

            <p className="text-center text-[11px] leading-snug text-muted-foreground">
              {voice.isListening ? t("chat.voiceListeningLabel") : t("chat.speakHint")}
            </p>
          </div>

          {voice.voiceError && (
            <p role="status" aria-live="polite" className="text-xs text-destructive">
              {voice.voiceError}
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
