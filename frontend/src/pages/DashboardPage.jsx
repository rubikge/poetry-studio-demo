import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  Plus,
  Trash2,
  History,
  RotateCcw,
  Search,
  CheckCircle2,
  BookmarkCheck,
  Undo2,
  BookMarked,
} from "lucide-react";
import { api } from "@/lib/api";
import { diffLines } from "@/lib/diffLines";
import { useLanguage } from "@/lib/i18n";
import AssistantChat from "@/components/assistant-ui/AssistantChat";
import TagInput, { parseTags } from "@/components/TagInput";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const STATUS_DOT = {
  idea: "bg-amber-600/80",
  draft: "bg-accent",
  finished: "bg-primary",
};

export default function DashboardPage() {
  const { currentUser } = useOutletContext() || {};
  const userId = currentUser?.id;
  const { lang, t } = useLanguage();

  const [poems, setPoems] = useState([]);
  const [filterStatus, setFilterStatus] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPoemId, setSelectedPoemId] = useState(null);
  const [selectedPoemIds, setSelectedPoemIds] = useState([]);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [status, setStatus] = useState("idea");
  const [tags, setTags] = useState("");

  const [saveState, setSaveState] = useState("saved");
  const [saveNotice, setSaveNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [suggestingTags, setSuggestingTags] = useState(false);

  const [revisionsOpen, setRevisionsOpen] = useState(false);
  const [revisions, setRevisions] = useState([]);
  const [loadingRevs, setLoadingRevs] = useState(false);
  const [showFullRevIds, setShowFullRevIds] = useState({});
  const [restoreBanner, setRestoreBanner] = useState(null);

  const [chatSessions, setChatSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatSending, setChatSending] = useState(false);
  const [chatCollapsed, setChatCollapsed] = useState(false);

  const [openPoemMuted, setOpenPoemMuted] = useState(false);
  const [extraAttachedPoems, setExtraAttachedPoems] = useState([]);

  const chatInputRef = useRef(null);
  const bodyTextareaRef = useRef(null);
  const lastSavedRef = useRef({
    id: null,
    title: "",
    body: "",
    status: "idea",
    tags: "",
  });
  const sessionSnapshottedRef = useRef(false);
  const needsCheckpointRef = useRef(false);
  const autoTaggedIdsRef = useRef(new Set());
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useLayoutEffect(() => {
    const el = bodyTextareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(360, el.scrollHeight + 8)}px`;
  }, [body, selectedPoemId, chatCollapsed]);

  const statusLabel = (value) => {
    if (value === "idea") return t("studio.statusIdea");
    if (value === "draft") return t("studio.statusDraft");
    if (value === "finished") return t("studio.statusFinished");
    return value;
  };

  const saveStatusText = () => {
    if (saveState === "saving") return t("studio.saveSaving");
    if (saveState === "checkpoint") return t("studio.saveCheckpoint");
    if (saveState === "unsaved") return t("studio.saveUnsaved");
    return t("studio.saveSaved");
  };

  const triggerAutoTag = useCallback(
    async (poemId, poemTitle, poemBody, currentTagsStr, force = false) => {
      if (!poemTitle.trim() && !poemBody.trim()) return;
      if (!force && poemId && autoTaggedIdsRef.current.has(poemId)) return;
      if (poemId) autoTaggedIdsRef.current.add(poemId);

      setSuggestingTags(true);
      try {
        const existingList = parseTags(currentTagsStr);
        const res = await api.suggestTags({
          title: poemTitle,
          body: poemBody,
          existing_tags: existingList,
          locale: lang,
        });
        const suggested = Array.isArray(res?.tags) ? res.tags : [];
        if (suggested.length > 0 && isMountedRef.current) {
          setTags((prev) => {
            const merged = [...parseTags(prev)];
            for (const tag of suggested) {
              if (!merged.includes(tag)) merged.push(tag);
            }
            return merged.join(", ");
          });
        }
      } catch {
        // non-blocking helper
      } finally {
        if (isMountedRef.current) setSuggestingTags(false);
      }
    },
    [lang]
  );

  const populateEditor = useCallback(
    (poem) => {
      if (!poem) {
        setSelectedPoemId(null);
        setTitle("");
        setBody("");
        setStatus("idea");
        setTags("");
        lastSavedRef.current = {
          id: null,
          title: "",
          body: "",
          status: "idea",
          tags: "",
        };
        sessionSnapshottedRef.current = false;
        needsCheckpointRef.current = false;
        setSaveState("saved");
        return;
      }

      const nextTitle = poem.title || "";
      const nextBody = poem.body || "";
      const nextStatus = poem.status || "idea";
      const nextTags = poem.tags || "";

      setSelectedPoemId(poem.id);
      setTitle(nextTitle);
      setBody(nextBody);
      setStatus(nextStatus);
      setTags(nextTags);

      lastSavedRef.current = {
        id: poem.id,
        title: nextTitle,
        body: nextBody,
        status: nextStatus,
        tags: nextTags,
      };
      sessionSnapshottedRef.current = false;
      needsCheckpointRef.current = false;
      setSaveState("saved");

      if (
        !nextTags.trim() &&
        (nextTitle.trim() || nextBody.trim().length >= 20) &&
        !autoTaggedIdsRef.current.has(poem.id)
      ) {
        triggerAutoTag(poem.id, nextTitle, nextBody, nextTags);
      }
    },
    [triggerAutoTag]
  );

  const flushCheckpoint = useCallback(
    async (poemId) => {
      if (!userId || !poemId || !needsCheckpointRef.current) return;
      try {
        const res = await api.checkpointPoem(poemId, {
          user_id: userId,
          change_note: "Auto-saved checkpoint",
        });
        needsCheckpointRef.current = false;
        sessionSnapshottedRef.current = false;
        if (res?.revision_count !== undefined) {
          setPoems((prev) =>
            prev.map((p) =>
              p.id === poemId ? { ...p, revision_count: res.revision_count } : p
            )
          );
        }
        if (res?.created) {
          setSaveState("checkpoint");
        }
      } catch {
        // silent background checkpoint
      }
    },
    [userId]
  );

  const saveCurrentDraft = useCallback(async () => {
    if (!userId) return null;
    const snap = lastSavedRef.current;
    const isDirty =
      snap.id !== selectedPoemId ||
      snap.title !== title ||
      snap.body !== body ||
      snap.status !== status ||
      snap.tags !== tags;

    if (!isDirty) return null;
    if (!selectedPoemId && !title.trim() && body.trim().length < 8) return null;

    setSaveState("saving");
    setErrorMsg("");
    try {
      if (selectedPoemId) {
        const saved = await api.updatePoem(selectedPoemId, {
          user_id: userId,
          locale: lang,
          title: title.trim() || t("studio.historyUntitled"),
          body,
          status,
          tags,
          change_note: "Before edits",
          create_revision: !sessionSnapshottedRef.current,
        });
        sessionSnapshottedRef.current = true;
        needsCheckpointRef.current = true;
        lastSavedRef.current = {
          id: saved.id,
          title: saved.title,
          body: saved.body,
          status: saved.status,
          tags: saved.tags,
        };
        setPoems((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
        setExtraAttachedPoems((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
        setSaveState("saved");
        return saved;
      }

      const created = await api.createPoem({
        user_id: userId,
        locale: lang,
        title:
          title.trim() ||
          body.trim().split("\n")[0].slice(0, 48) ||
          t("studio.historyUntitled"),
        body,
        status,
        tags,
        change_note: "Initial draft",
      });
      setSelectedPoemId(created.id);
      if (!title.trim()) setTitle(created.title);
      lastSavedRef.current = {
        id: created.id,
        title: created.title,
        body: created.body,
        status: created.status,
        tags: created.tags,
      };
      sessionSnapshottedRef.current = false;
      needsCheckpointRef.current = false;
      setPoems((prev) => [created, ...prev]);
      setSaveState("saved");

      if (!created.tags?.trim() && created.body.trim().length >= 20) {
        triggerAutoTag(created.id, created.title, created.body, "");
      }
      return created;
    } catch (err) {
      setErrorMsg(err.message || t("studio.errorAutosave"));
      setSaveState("unsaved");
      return null;
    }
  }, [body, lang, selectedPoemId, status, t, tags, title, triggerAutoTag, userId]);

  const selectPoemSafely = useCallback(
    async (poem) => {
      setRestoreBanner(null);
      setSaveNotice("");
      if (selectedPoemId !== poem?.id) {
        setOpenPoemMuted(false);
      }
      await saveCurrentDraft();
      if (selectedPoemId && selectedPoemId !== poem?.id) {
        await flushCheckpoint(selectedPoemId);
      }
      populateEditor(poem);
    },
    [flushCheckpoint, populateEditor, saveCurrentDraft, selectedPoemId]
  );

  const loadPoemsList = useCallback(async () => {
    if (!userId) return;
    setErrorMsg("");
    try {
      const poemList = await api.listPoems(userId, filterStatus, searchQuery, lang);
      setPoems(poemList);
      if (poemList.length > 0) {
        const stillThere = poemList.find((p) => p.id === selectedPoemId);
        populateEditor(stillThere || poemList[0]);
      } else {
        populateEditor(null);
      }
    } catch (err) {
      setErrorMsg(err.message || t("studio.errorConnect"));
    }
  }, [filterStatus, lang, populateEditor, searchQuery, selectedPoemId, t, userId]);

  useEffect(() => {
    setRestoreBanner(null);
    loadPoemsList();
  }, [userId, filterStatus, searchQuery, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadChatsForLocale = useCallback(async () => {
    if (!userId) return;
    try {
      const sessions = await api.listAgentSessions(userId, lang);
      setChatSessions(sessions);
      if (sessions.length > 0) {
        const firstId = sessions[0].id;
        setActiveSessionId(firstId);
        const history = await api.getAgentHistory(userId, firstId, lang);
        setChatMessages(history);
      } else {
        setActiveSessionId(null);
        setChatMessages([]);
      }
    } catch {
      setChatSessions([]);
      setActiveSessionId(null);
      setChatMessages([]);
    }
  }, [lang, userId]);

  useEffect(() => {
    setSelectedPoemIds([]);
    setExtraAttachedPoems([]);
    setOpenPoemMuted(false);
    loadChatsForLocale();
  }, [userId, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // 1.2s debounced autosave
  useEffect(() => {
    if (!userId) return undefined;
    const snap = lastSavedRef.current;
    const isDirty =
      snap.id !== selectedPoemId ||
      snap.title !== title ||
      snap.body !== body ||
      snap.status !== status ||
      snap.tags !== tags;

    if (!isDirty) return undefined;
    if (!selectedPoemId && !title.trim() && body.trim().length < 8) return undefined;

    setSaveState("unsaved");
    const timer = setTimeout(() => {
      saveCurrentDraft();
    }, 1200);
    return () => clearTimeout(timer);
  }, [body, saveCurrentDraft, selectedPoemId, status, tags, title, userId]);

  // 15s idle auto-checkpoint
  useEffect(() => {
    if (!userId || !selectedPoemId || saveState !== "saved" || !needsCheckpointRef.current) {
      return undefined;
    }

    const timer = setTimeout(() => {
      flushCheckpoint(selectedPoemId);
    }, 15000);
    return () => clearTimeout(timer);
  }, [body, flushCheckpoint, saveState, selectedPoemId, status, tags, title, userId]);

  const activePoem = poems.find((p) => p.id === selectedPoemId) || null;

  const handleManualSnapshot = async () => {
    if (!userId) return;
    let targetId = selectedPoemId;
    const saved = await saveCurrentDraft();
    if (saved?.id) targetId = saved.id;
    if (!targetId) return;

    needsCheckpointRef.current = true;
    await flushCheckpoint(targetId);
    setSaveNotice(t("studio.noticeSnapshot"));
  };

  const handleDeletePoem = async () => {
    if (!userId || !selectedPoemId) return;
    setErrorMsg("");
    try {
      await api.deletePoem(selectedPoemId, userId);
      setExtraAttachedPoems((prev) => prev.filter((p) => p.id !== selectedPoemId));
      setSelectedPoemIds((prev) => prev.filter((id) => id !== selectedPoemId));
      const updatedList = await api.listPoems(userId, filterStatus, searchQuery, lang);
      setPoems(updatedList);
      setRestoreBanner(null);
      populateEditor(updatedList[0] || null);
      setSaveNotice(t("studio.noticeDeleted"));
    } catch (err) {
      setErrorMsg(err.message || t("studio.errorDelete"));
    }
  };

  const openRevisions = async () => {
    if (!userId || !selectedPoemId) return;
    await saveCurrentDraft();
    setRevisionsOpen(true);
    setLoadingRevs(true);
    try {
      const list = await api.listRevisions(selectedPoemId, userId);
      setRevisions(list);
    } catch (err) {
      setErrorMsg(err.message || t("studio.errorLoadRevisions"));
    } finally {
      setLoadingRevs(false);
    }
  };

  const handleRestoreRevision = async (rev) => {
    if (!userId || !selectedPoemId) return;
    try {
      const restored = await api.restoreRevision(selectedPoemId, rev.id, userId);
      const [updatedList, updatedRevs] = await Promise.all([
        api.listPoems(userId, filterStatus, searchQuery, lang),
        api.listRevisions(selectedPoemId, userId),
      ]);
      setPoems(updatedList);
      setRevisions(updatedRevs);
      populateEditor(restored);
      setRevisionsOpen(false);
      setRestoreBanner({
        restoredVer: rev.version_num,
        previousRevId: updatedRevs[0]?.id || null,
      });
      setSaveNotice("");
    } catch (err) {
      setErrorMsg(err.message || t("studio.errorRestore"));
    }
  };

  const handleUndoRestore = async () => {
    if (!userId || !selectedPoemId || !restoreBanner?.previousRevId) return;
    try {
      const reverted = await api.restoreRevision(
        selectedPoemId,
        restoreBanner.previousRevId,
        userId
      );
      const updatedList = await api.listPoems(userId, filterStatus, searchQuery, lang);
      setPoems(updatedList);
      populateEditor(reverted);
      setRestoreBanner(null);
      setSaveNotice(t("studio.noticeUndone"));
    } catch (err) {
      setErrorMsg(err.message || t("studio.errorUndo"));
    }
  };

  const handleSelectPoemLink = async (poemId) => {
    if (!userId) return;
    try {
      const found = poems.find((p) => p.id === poemId) || (await api.getPoem(poemId, userId));
      if (found) {
        if (!poems.some((p) => p.id === found.id)) {
          setFilterStatus("all");
          setSearchQuery("");
        }
        await selectPoemSafely(found);
        setSaveNotice(t("studio.noticeOpened", { title: found.title }));
      }
    } catch (err) {
      setErrorMsg(err.message || t("studio.errorOpenPoem"));
    }
  };

  const togglePoemSelection = (poemId) => {
    setSelectedPoemIds((prev) =>
      prev.includes(poemId) ? prev.filter((id) => id !== poemId) : [...prev, poemId]
    );
  };

  const handleAskSelectedPoems = () => {
    const picked = poems.filter((p) => selectedPoemIds.includes(p.id));
    if (picked.length === 0) return;
    setExtraAttachedPoems((prev) => {
      const merged = [...prev];
      for (const item of picked) {
        if (!merged.some((p) => p.id === item.id)) merged.push(item);
      }
      return merged;
    });
    setSelectedPoemIds([]);
    setChatCollapsed(false);
    setTimeout(() => chatInputRef.current?.focus(), 60);
  };

  const handleNewChat = async () => {
    if (!userId) return;
    try {
      const created = await api.createAgentSession({
        user_id: userId,
        locale: lang,
        title: t("studio.untitledChat"),
      });
      setChatSessions((prev) => [created, ...prev]);
      setActiveSessionId(created.id);
      setChatMessages([]);
      chatInputRef.current?.focus();
    } catch (err) {
      setErrorMsg(err.message || t("studio.errorChat"));
    }
  };

  const handleSelectSession = async (session) => {
    if (!userId || !session) return;
    setActiveSessionId(session.id);
    try {
      const history = await api.getAgentHistory(userId, session.id, lang);
      setChatMessages(history);
    } catch (err) {
      setErrorMsg(err.message || t("studio.errorChat"));
    }
  };

  const handleDeleteSession = async (e, sessionId) => {
    e.stopPropagation();
    if (!userId) return;
    try {
      await api.deleteAgentSession(sessionId, userId);
      const remaining = chatSessions.filter((s) => s.id !== sessionId);
      setChatSessions(remaining);
      if (activeSessionId === sessionId) {
        if (remaining.length > 0) {
          setActiveSessionId(remaining[0].id);
          const history = await api.getAgentHistory(userId, remaining[0].id, lang);
          setChatMessages(history);
        } else {
          setActiveSessionId(null);
          setChatMessages([]);
        }
      }
    } catch (err) {
      setErrorMsg(err.message || t("studio.errorChat"));
    }
  };

  const handleSendAgentMessage = async ({ message, mode }) => {
    if (!userId) return;
    const optimistic = {
      id: `tmp-${Date.now()}`,
      role: "user",
      mode,
      content: message,
      links: [],
    };
    setChatMessages((prev) => [...prev, optimistic]);
    setChatSending(true);
    try {
      const focusedSet = new Set();
      if (activePoem && !openPoemMuted) focusedSet.add(activePoem.id);
      for (const item of extraAttachedPoems) focusedSet.add(item.id);

      const res = await api.sendAgentChat({
        user_id: userId,
        message,
        mode,
        locale: lang,
        session_id: activeSessionId,
        focused_poem_ids: Array.from(focusedSet),
        open_poem_id: activePoem?.id ?? null,
      });
      const sid = res.session_id || activeSessionId;
      setActiveSessionId(sid);
      const [history, sessions] = await Promise.all([
        api.getAgentHistory(userId, sid, lang),
        api.listAgentSessions(userId, lang),
      ]);
      setChatMessages(history);
      setChatSessions(sessions);

      if (res.created_poem || res.updated_poem) {
        const targetPoem = res.created_poem || res.updated_poem;
        const updatedList = await api.listPoems(userId, "all", "", lang);
        if (res.created_poem) {
          setFilterStatus("all");
          setSearchQuery("");
        }
        setPoems(updatedList);
        populateEditor(targetPoem);
        setSaveNotice(
          res.created_poem
            ? t("studio.noticeSavedAssistant", { title: targetPoem.title })
            : t("studio.noticeUpdatedAssistant", { title: targetPoem.title })
        );
      }
    } catch (err) {
      setErrorMsg(err.message || t("studio.errorChat"));
    } finally {
      setChatSending(false);
    }
  };

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <Card className="p-8">
          <CardTitle>{t("studio.connectingTitle")}</CardTitle>
          <p className="mt-2 text-sm text-muted-foreground">{t("studio.connectingHint")}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-1 min-h-0 flex-col px-4 py-3 sm:px-6 lg:h-[calc(100vh-4rem)] lg:overflow-hidden">
      {(saveNotice || errorMsg) && (
        <div className="mb-2.5 flex shrink-0 flex-wrap items-center justify-between gap-2">
          {saveNotice ? (
            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/8 px-3 py-1 text-xs font-medium text-primary"
            >
              <CheckCircle2 className="size-3.5" />
              <span>{saveNotice}</span>
            </div>
          ) : (
            <span />
          )}

          {errorMsg && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-1 text-xs text-destructive"
            >
              {errorMsg}
            </div>
          )}
        </div>
      )}

      {/* 3-Panel Studio Layout: Archive (Left) | Poem Editor (Center) | Collapsible Assistant (Right) */}
      <div className="flex flex-1 min-h-0 flex-col gap-4 lg:flex-row">
        {/* Left Panel: Archive */}
        <Card className="flex h-full min-h-0 shrink-0 flex-col lg:w-[290px] xl:w-[310px]">
          <CardHeader className="shrink-0 border-b border-border/80 pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookMarked className="size-4 text-primary" />
                <CardTitle className="text-lg">
                  {t("studio.archiveTitle")} ({poems.length})
                </CardTitle>
              </div>
              <Button size="xs" onClick={() => selectPoemSafely(null)}>
                <Plus className="size-3.5" />
                {t("studio.newPoem")}
              </Button>
            </div>

            <search className="mt-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
                <Input
                  aria-label={t("studio.searchPlaceholder")}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t("studio.searchPlaceholder")}
                  className="h-8 pl-8 text-xs"
                />
              </div>
            </search>

            <div className="mt-2.5 flex items-center gap-3 border-b border-border/60 pb-1">
              {[
                { value: "all", label: t("studio.filterAll") },
                { value: "idea", label: t("studio.filterIdea") },
                { value: "draft", label: t("studio.filterDraft") },
                { value: "finished", label: t("studio.filterFinished") },
              ].map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setFilterStatus(tab.value)}
                  className={`border-b-2 pb-1 text-xs font-medium transition-colors ${
                    filterStatus === tab.value
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent className="flex-1 min-h-0 space-y-2 overflow-y-auto p-3">
            {poems.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                {t("studio.emptyPoems")}
              </p>
            ) : (
              poems.map((p) => {
                const isOpen = p.id === selectedPoemId;
                const isChecked = selectedPoemIds.includes(p.id);
                return (
                  <div
                    key={p.id}
                    className={`flex items-start gap-2.5 rounded-xl border p-2.5 transition-all ${
                      isOpen
                        ? "border-primary bg-primary/8 shadow-xs"
                        : "border-border/80 bg-card hover:bg-secondary/50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => togglePoemSelection(p.id)}
                      aria-label={p.title}
                      className="mt-1 size-3.5 shrink-0 cursor-pointer accent-primary"
                    />

                    <button
                      type="button"
                      onClick={() => selectPoemSafely(p)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-heading text-base font-semibold leading-tight text-foreground">
                          {p.title}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
                          <span
                            className={`inline-block size-1.5 rounded-full ${
                              STATUS_DOT[p.status] || "bg-muted-foreground"
                            }`}
                          />
                          {statusLabel(p.status)}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 font-poetry text-sm text-muted-foreground">
                        {p.body || t("studio.emptyDraft")}
                      </p>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        v{p.revision_count ?? 1}
                        {p.tags ? ` · ${p.tags}` : ""}
                      </p>
                    </button>
                  </div>
                );
              })
            )}
          </CardContent>

          {selectedPoemIds.length > 0 && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border bg-secondary/60 px-3 py-2">
              <span className="text-xs font-medium text-foreground">
                {t("studio.selectedCount", { n: selectedPoemIds.length })}
              </span>
              <div className="flex items-center gap-1.5">
                <Button size="xs" variant="ghost" onClick={() => setSelectedPoemIds([])}>
                  {t("studio.clearSelection")}
                </Button>
                <Button size="xs" onClick={handleAskSelectedPoems}>
                  {t("studio.askAssistant")}
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* Center Panel: Spacious Poem Editor */}
        <Card className="flex flex-1 min-w-0 h-full min-h-0 flex-col">
          <CardHeader className="shrink-0 border-b border-border/80 pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-xl">
                  {selectedPoemId ? t("studio.editorTitle") : t("studio.newDraftTitle")}
                </CardTitle>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{saveStatusText()}</p>
              </div>

              <div className="flex items-center gap-1.5">
                {selectedPoemId && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={openRevisions}
                    >
                      <History className="size-3.5" />
                      {t("studio.historyBtn")} ({activePoem?.revision_count ?? 1})
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={handleManualSnapshot}
                      title={t("studio.snapshotTitle")}
                    >
                      <BookmarkCheck className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      onClick={handleDeletePoem}
                      title={t("studio.deleteTitle")}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="flex flex-1 min-h-0 flex-col gap-3.5 overflow-y-auto pt-4">
            {restoreBanner && (
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary/8 px-3 py-2 text-xs">
                <span className="font-medium text-foreground">
                  {t("studio.restoredVer", { v: restoreBanner.restoredVer })}
                </span>
                <div className="flex items-center gap-1.5">
                  {restoreBanner.previousRevId && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={handleUndoRestore}
                    >
                      <Undo2 className="size-3" />
                      {t("studio.undoRollback")}
                    </Button>
                  )}
                  <Button type="button" size="xs" onClick={() => setRestoreBanner(null)}>
                    {t("studio.keepVersion")}
                  </Button>
                </div>
              </div>
            )}

            <div className="grid shrink-0 gap-3 sm:grid-cols-12">
              <div className="space-y-1 sm:col-span-7">
                <label htmlFor="poem-title" className="text-xs font-medium text-foreground">
                  {t("studio.titleLabel")}
                </label>
                <Input
                  id="poem-title"
                  name="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t("studio.titlePlaceholder")}
                />
              </div>

              <div className="space-y-1 sm:col-span-5">
                <span className="text-xs font-medium text-foreground">
                  {t("studio.statusLabel")}
                </span>
                <div className="flex h-9 gap-1 rounded-lg border border-border bg-secondary/60 p-1">
                  {["idea", "draft", "finished"].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setStatus(val)}
                      className={`flex-1 rounded-md text-xs font-medium transition-colors ${
                        status === val
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {statusLabel(val)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="shrink-0">
              <TagInput
                tagsString={tags}
                onChangeTagsString={setTags}
                onSuggestTags={() => triggerAutoTag(selectedPoemId, title, body, tags, true)}
                suggesting={suggestingTags}
                disabled={!title.trim() && !body.trim()}
              />
            </div>

            <div className="flex shrink-0 flex-col gap-1.5">
              <label htmlFor="poem-body" className="text-xs font-medium text-foreground">
                {t("studio.linesLabel")}
              </label>

              <textarea
                ref={bodyTextareaRef}
                id="poem-body"
                name="body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={t("studio.linesPlaceholder")}
                className="font-poetry w-full min-h-[360px] resize-none overflow-hidden rounded-xl border border-input bg-background/60 p-4 text-lg leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
              />
            </div>

            <p className="shrink-0 text-[11px] text-muted-foreground">{t("studio.autosaveHint")}</p>
          </CardContent>
        </Card>

        {/* Right Panel: Collapsible Voice-First Assistant */}
        <div
          className={`h-full min-h-0 shrink-0 transition-[width] duration-200 ${
            chatCollapsed ? "lg:w-12" : "lg:w-[380px] xl:w-[420px]"
          }`}
        >
          <AssistantChat
            messages={chatMessages}
            sending={chatSending}
            sessions={chatSessions}
            activeSessionId={activeSessionId}
            onSelectSession={handleSelectSession}
            onNewChat={handleNewChat}
            onDeleteSession={handleDeleteSession}
            collapsed={chatCollapsed}
            onToggleCollapse={() => setChatCollapsed((v) => !v)}
            openPoem={activePoem}
            openPoemMuted={openPoemMuted}
            onToggleMuteOpenPoem={() => setOpenPoemMuted((v) => !v)}
            extraAttachedPoems={extraAttachedPoems}
            onDetachExtraPoem={(pid) =>
              setExtraAttachedPoems((prev) => prev.filter((p) => p.id !== pid))
            }
            onSendMessage={handleSendAgentMessage}
            onSelectPoemLink={handleSelectPoemLink}
            inputRef={chatInputRef}
          />
        </div>
      </div>

      {/* Revision History Modal with Line Diff */}
      <Dialog open={revisionsOpen} onOpenChange={setRevisionsOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {t("studio.historyTitle", { title: title || t("studio.historyUntitled") })}
            </DialogTitle>
            <DialogDescription>{t("studio.historyDesc")}</DialogDescription>
          </DialogHeader>

          <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-primary">{t("studio.currentDraft")}</span>
              <span className="text-muted-foreground">{statusLabel(status)}</span>
            </div>
            <pre className="font-poetry whitespace-pre-wrap text-base leading-relaxed text-foreground/90">
              {body || t("studio.emptyBody")}
            </pre>
          </div>

          {loadingRevs ? (
            <p className="py-6 text-sm text-muted-foreground">{t("studio.loadingRevs")}</p>
          ) : revisions.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">{t("studio.noRevs")}</p>
          ) : (
            <div className="space-y-3">
              {revisions.map((rev) => {
                const showFull = Boolean(showFullRevIds[rev.id]);
                const diff = diffLines(rev.body, body);

                return (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-border bg-secondary/35 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-foreground">v{rev.version_num}</span>
                        <span className="text-muted-foreground">· {statusLabel(rev.status)}</span>
                        <span className="text-muted-foreground">· {rev.change_note}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setShowFullRevIds((prev) => ({
                              ...prev,
                              [rev.id]: !prev[rev.id],
                            }))
                          }
                          className="rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          {showFull ? t("studio.showDiff") : t("studio.fullText")}
                        </button>
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => handleRestoreRevision(rev)}
                        >
                          <RotateCcw className="size-3" />
                          {t("studio.restoreThis")}
                        </Button>
                      </div>
                    </div>

                    <p className="font-heading text-base font-semibold">{rev.title}</p>

                    {showFull ? (
                      <pre className="font-poetry whitespace-pre-wrap text-base leading-relaxed text-foreground/85">
                        {rev.body}
                      </pre>
                    ) : (
                      <div className="rounded-lg border border-border/70 bg-card/80 p-2.5 font-poetry text-base leading-relaxed">
                        {diff.map((line, idx) => (
                          <div
                            key={idx}
                            className={`px-2 py-0.5 rounded-xs whitespace-pre-wrap ${
                              line.type === "add"
                                ? "bg-emerald-500/12 text-emerald-900"
                                : line.type === "remove"
                                ? "bg-rose-500/12 text-rose-900 line-through decoration-rose-400/70"
                                : "text-foreground/80"
                            }`}
                          >
                            <span className="mr-2 font-mono text-xs opacity-60">
                              {line.type === "add" ? "+" : line.type === "remove" ? "−" : " "}
                            </span>
                            {line.text || " "}
                          </div>
                        ))}
                      </div>
                    )}

                    <p className="text-[11px] text-muted-foreground">{rev.created_at}</p>
                  </div>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
