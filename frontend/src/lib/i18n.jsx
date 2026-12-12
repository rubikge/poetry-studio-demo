import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const LANG_STORAGE_KEY = "surgeons_verse_lang_v1";

const TRANSLATIONS = {
  en: {
    pageTitle: "Surgeon's Verse — Poetry Studio & Archive",
    public: {
      subtitle: "Literary Archive & Poetry Studio",
      story: "Story",
      capabilities: "Capabilities",
      waitlist: "Waitlist",
      openStudio: "Open Studio",
      footerLeft: "Surgeon's Verse · Built for verses written between hospital shifts.",
      footerRight: "Private Literary Workspace",
    },
    landing: {
      eyebrow: "Surgeon · Poet",
      heroTitle: "Between surgeries and stanzas — a quiet home for every line.",
      heroBodyBefore:
        "This studio started with one family request: my father, Dr. Yuri, is a practicing surgeon who has written poetry for years. Lines often arrive after a night shift — jotted on scraps of paper or recorded by voice — and early drafts disappear when a stanza gets rewritten. ",
      heroBodyBrand: "Surgeon's Verse",
      heroBodyAfter:
        " preserves every idea, tracks every edit automatically, and keeps the writing 100% human.",
      openStudio: "Open Poetry Studio",
      readSample: "Read a sample verse",
      stat1Title: "3 stages",
      stat1Sub: "Idea → Draft → Finished",
      stat2Title: "Every edit",
      stat2Sub: "Auto-saved with line diffs",
      stat3Title: "Voice + Search",
      stat3Sub: "Live dictation & archive links",
      portraitAlt: "Portrait of a surgeon and poet in his study",
      portraitQuote: "“So not a single line gets lost between hospital shifts and notebooks.”",
      portraitCaption: "Dr. Yuri's demo archive (Lewis Carroll sample verses ready for personal manuscripts)",
      deskAlt: "Poet's wooden desk with handwritten notebook",
      featuredEyebrow: "From the Live Archive",
      archivedBy: "Archived by",
      samplePoetNote: "Sample English verse (Lewis Carroll · Through the Looking-Glass)",
      capEyebrow: "Capabilities",
      capTitle: "Quiet tools that protect the poet's own voice",
      cap1Title: "Live Stanza Dictation",
      cap1Desc:
        "Speak a stanza aloud and watch words appear live as you dictate, cleanly broken into lines without altering a single word you chose.",
      cap2Title: "Automatic Version History",
      cap2Desc:
        "Edits save automatically with periodic checkpoints and clear line-by-line diffs. Roll back to any earlier draft or undo a rollback in one click.",
      cap3Title: "Archive Navigator & Optional Advisor",
      cap3Desc:
        "Search manuscripts, attach one or several poems to a chat, and auto-tag themes. Creative advice stays turned off unless you switch it on.",
      waitlistEyebrow: "Private Author Access",
      waitlistTitle: "Join the next Surgeon's Verse release",
      waitlistDesc:
        "Request your own private archive, or step straight into the studio to explore Dr. Yuri's workspace.",
      nameLabel: "Your name",
      namePlaceholder: "e.g. Dr. Yuri",
      emailLabel: "Email",
      emailPlaceholder: "poet@example.com",
      noteLabel: "What do you write or want to preserve?",
      notePlaceholder: "Poems, late-night notes, voice drafts...",
      waitlistSending: "Sending...",
      waitlistSubmit: "Join waitlist",
      waitlistSuccess: "You have been added to the Surgeon's Verse waitlist.",
      waitlistError: "Unable to submit request.",
      waitlistOrOpen: "Or open the demo studio →",
      fallbackTitle: "Jabberwocky",
      fallbackBody:
        "'Twas brillig, and the slithy toves\nDid gyre and gimble in the wabe:\nAll mimsy were the borogoves,\nAnd the mome raths outgrabe.",
      fallbackAuthor: "Dr. Yuri (Dad)",
    },
    app: {
      overview: "Overview",
      signIn: "Sign in",
      authLoginTitle: "Sign in to private archive",
      authRegisterTitle: "Create author account",
      authDesc: "Each author has an isolated workspace for poems, revision history, and chats.",
      tabLogin: "Sign in",
      tabRegister: "Create account",
      username: "Username",
      usernamePlaceholder: "e.g. dad",
      displayName: "Display name",
      displayNamePlaceholder: "Dr. Yuri",
      password: "Password",
      passwordPlaceholder: "demo password: poetry",
      connecting: "Connecting...",
      loginSubmit: "Open my archive",
      registerSubmit: "Create studio account",
      authFailed: "Authentication failed",
    },
    studio: {
      connectingTitle: "Connecting to your archive...",
      connectingHint: "Make sure the FastAPI backend is running on http://localhost:8000, or click Sign in in the top bar.",
      archiveTitle: "Archive",
      tabPoems: "Poems",
      tabChats: "Chats",
      newPoem: "New",
      newChat: "New chat",
      chatsBtn: "Chats",
      backToChat: "Back to chat",
      collapseAssistant: "Collapse assistant",
      expandAssistant: "Expand assistant",
      assistantLabel: "Assistant",
      searchPlaceholder: "Search title, line, or tag...",
      filterAll: "All",
      filterIdea: "Ideas",
      filterDraft: "Drafts",
      filterFinished: "Finished",
      statusIdea: "Idea",
      statusDraft: "Draft",
      statusFinished: "Finished",
      emptyPoems: "No entries yet. Click New or ask the assistant to save a note.",
      emptyDraft: "Empty draft...",
      selectedCount: "{n} selected",
      askAssistant: "Ask assistant",
      clearSelection: "Clear",
      emptyChats: "No saved chats yet. Start a conversation in the middle panel or click New chat.",
      untitledChat: "New chat",
      messagesCount: "{n} msg",
      deleteChatTitle: "Delete chat",
      editorTitle: "Poem Editor",
      newDraftTitle: "New Draft",
      saveSaved: "Saved",
      saveSaving: "Saving...",
      saveCheckpoint: "Checkpoint saved",
      saveUnsaved: "Unsaved changes",
      listeningLive: "Listening live...",
      formattingStanza: "Formatting stanza...",
      historyBtn: "History",
      snapshotTitle: "Save a version checkpoint now",
      deleteTitle: "Delete poem",
      restoredVer: "Restored v{v}",
      undoRollback: "Undo rollback",
      keepVersion: "Keep this version",
      titleLabel: "Title",
      titlePlaceholder: "Poem or idea title...",
      statusLabel: "Status",
      tagsLabel: "Tags",
      autoTag: "Auto-tag",
      tagging: "Tagging...",
      tagPlaceholderEmpty: "Add tag and press Enter...",
      tagPlaceholderMore: "Add tag...",
      removeTag: "Remove tag",
      linesLabel: "Lines & Stanzas",
      dictateStanza: "Dictate stanza",
      stopDictation: "Stop",
      linesPlaceholder: "Start writing or click Dictate stanza...",
      listeningEditorHint: "Listening — words appear live as you speak...",
      formattingEditorHint: "Formatting dictated stanza verbatim...",
      autosaveHint: "Edits autosave continuously and create idle checkpoints every 15s.",
      noticeDictated: "Dictated stanza added.",
      noticeSnapshot: "Version snapshot saved.",
      noticeDeleted: "Poem removed from archive.",
      noticeUndone: "Returned to your previous text.",
      noticeOpened: "Opened from assistant: «{title}»",
      noticeSavedAssistant: "Saved via assistant: «{title}»",
      noticeUpdatedAssistant: "Updated «{title}» (previous version archived)",
      noticeVoiceIdea: "New voice idea saved: «{title}»",
      errorConnect: "Unable to connect to the backend API.",
      errorAutosave: "Autosave failed.",
      errorDelete: "Failed to delete poem.",
      errorLoadRevisions: "Failed to load revision history.",
      errorRestore: "Failed to restore revision.",
      errorUndo: "Failed to undo rollback.",
      errorOpenPoem: "Unable to open poem.",
      errorChat: "Assistant request failed.",
      historyTitle: "Revision History: «{title}»",
      historyUntitled: "Untitled",
      historyDesc: "Compare any saved checkpoint against your current draft. Restoring snapshots your current text first so nothing is ever lost.",
      currentDraft: "Current draft",
      emptyBody: "(empty)",
      loadingRevs: "Loading revisions...",
      noRevs: "Only the initial version exists so far.",
      showDiff: "Show diff",
      fullText: "Full text",
      restoreThis: "Restore this version",
    },
    chat: {
      defaultTitle: "Assistant",
      advisorOnHint: "On — meter, rhymes & verse ideas",
      advisorOffHint: "Off — 100% human authorship",
      creativeAdvisor: "Creative advisor",
      advisorOn: "On",
      advisorOff: "Off",
      emptyFeed: "Speak to your open poem, search the archive, or record a new voice idea below.",
      thinking: "Assistant is checking your archive...",
      openPoem: "Open: «{title}»",
      openContextPrefix: "Open",
      reattachOpen: "Use open poem",
      muteOpenPoem: "Detach open poem from this chat turn",
      attachPrefix: "Attach",
      attachBtnTitle: "Attach the poem currently open in the editor to chat context",
      detachPoem: "Remove from chat context",
      placeholderAdvisor: "Speak or type about the open poem, meter, rhymes, or archive...",
      placeholderArchive: "Speak or type: save dictated lines, search archive, or compare drafts...",
      send: "Send",
      speakToChat: "Speak",
      stopSpeaking: "Stop",
      speakHint: "Just press to dictate a new poem or ask me to organize your archive",
      voiceListeningLabel: "Listening — speak now...",
      voiceConfirmTitle: "Voice note ready to send",
      confirmSend: "Confirm & Send",
      cancelVoice: "Cancel",
      micTitle: "Voice dictation to chat",
      listeningChat: "Listening — speaking live into message...",
      voiceUnsupported: "Voice input is supported in Chrome, Safari, or Edge.",
      voiceDenied: "Microphone access was denied.",
      voiceMicError: "Microphone error",
      voiceMicAccess: "Could not access microphone.",
      voiceTranscribeFail: "Failed to transcribe audio.",
    },
  },
  ru: {
    pageTitle: "Surgeon's Verse — Кабинет стихов и архив",
    public: {
      subtitle: "Литературный архив и кабинет стихов",
      story: "История",
      capabilities: "Возможности",
      waitlist: "Лист ожидания",
      openStudio: "Открыть кабинет",
      footerLeft: "Surgeon's Verse · Создано для стихов, рождающихся между дежурствами.",
      footerRight: "Личное литературное пространство",
    },
    landing: {
      eyebrow: "Хирург · Поэт",
      heroTitle: "Между операциями и строфами — тихий дом для каждого стихотворения.",
      heroBodyBefore:
        "Этот сервис начался с одной семейной просьбы: мой отец, доктор Юрий, — практикующий хирург, который много лет пишет стихи. Строки часто рождаются после ночного дежурства — на обрывках бумаги или в голосовых заметках — а при переписывании удачные ранние черновики бесследно исчезают. ",
      heroBodyBrand: "Surgeon's Verse",
      heroBodyAfter:
        " бережёт каждую идею, автоматически сохраняет каждую правку и оставляет всё творчество на 100% за человеком.",
      openStudio: "Открыть кабинет стихов",
      readSample: "Почитать пример стиха",
      stat1Title: "3 этапа",
      stat1Sub: "Идея → Черновик → Готово",
      stat2Title: "Каждая правка",
      stat2Sub: "Автосохранение и сравнение строк",
      stat3Title: "Голос + Поиск",
      stat3Sub: "Живая диктовка и поиск по архиву",
      portraitAlt: "Портрет хирурга и поэта в рабочем кабинете",
      portraitQuote: "«Чтобы ни одна строка не потерялась между сменами и блокнотами».",
      portraitCaption: "Демо-архив доктора Юрия (стихи А. С. Пушкина для примера, готовы к замене)",
      deskAlt: "Рабочий стол поэта с рукописным блокнотом",
      featuredEyebrow: "Строки из живого архива",
      archivedBy: "Автор в архиве:",
      samplePoetNote: "Пример русской классики (А. С. Пушкин)",
      capEyebrow: "Возможности",
      capTitle: "Тихие инструменты, которые берегут авторский голос",
      cap1Title: "Живая диктовка строф",
      cap1Desc:
        "Надиктуйте строфу вслух — слова сразу появляются в тексте по мере речи и аккуратно разбиваются на строки, не меняя ни одного вашего слова.",
      cap2Title: "Автоматическая история версий",
      cap2Desc:
        "Правки сохраняются автоматически с периодическими точками и наглядным построчным сравнением. К любому варианту можно вернуться или отменить откат в 1 клик.",
      cap3Title: "Навигация и опциональный советчик",
      cap3Desc:
        "Ищите стихи, прикрепляйте один или несколько текстов к чату и автоматически подбирайте теги. Творческие советы выключены, пока вы сами их не включите.",
      waitlistEyebrow: "Личный доступ для авторов",
      waitlistTitle: "Присоединиться к следующему выпуску Surgeon's Verse",
      waitlistDesc:
        "Оставьте заявку на личный архив или сразу откройте кабинет, чтобы посмотреть рабочее пространство доктора Юрия.",
      nameLabel: "Ваше имя",
      namePlaceholder: "Например: Юрий",
      emailLabel: "Email",
      emailPlaceholder: "poet@example.com",
      noteLabel: "О чём вы пишете или что хотите сохранять?",
      notePlaceholder: "Стихи, ночные заметки, голосовые наброски...",
      waitlistSending: "Отправка...",
      waitlistSubmit: "Записаться в лист ожидания",
      waitlistSuccess: "Вы добавлены в лист ожидания Surgeon's Verse.",
      waitlistError: "Не удалось отправить форму.",
      waitlistOrOpen: "Или сразу открыть демо-кабинет →",
      fallbackTitle: "Я вас любил...",
      fallbackBody:
        "Я вас любил: любовь еще, быть может,\nВ душе моей угасла не совсем;\nНо пусть она вас больше не тревожит;\nЯ не хочу печалить вас ничем.",
      fallbackAuthor: "Д-р Юрий (Папа)",
    },
    app: {
      overview: "На главную",
      signIn: "Войти",
      authLoginTitle: "Вход в личный архив",
      authRegisterTitle: "Создать аккаунт автора",
      authDesc: "У каждого автора свой изолированный архив стихов, история версий и чаты.",
      tabLogin: "Войти",
      tabRegister: "Регистрация",
      username: "Логин",
      usernamePlaceholder: "например: dad",
      displayName: "Имя автора",
      displayNamePlaceholder: "Д-р Юрий",
      password: "Пароль",
      passwordPlaceholder: "пароль для демо: poetry",
      connecting: "Подключение...",
      loginSubmit: "Открыть мой архив",
      registerSubmit: "Создать кабинет",
      authFailed: "Ошибка авторизации",
    },
    studio: {
      connectingTitle: "Подключение к личному архиву...",
      connectingHint: "Убедитесь, что FastAPI запущен на http://localhost:8000, или нажмите «Войти» в шапке.",
      archiveTitle: "Архив",
      tabPoems: "Стихи",
      tabChats: "Чаты",
      newPoem: "Новый",
      newChat: "Новый чат",
      chatsBtn: "Чаты",
      backToChat: "К диалогу",
      collapseAssistant: "Свернуть ассистента",
      expandAssistant: "Развернуть ассистента",
      assistantLabel: "Ассистент",
      searchPlaceholder: "Поиск по названию, строке, тегу...",
      filterAll: "Все",
      filterIdea: "Идеи",
      filterDraft: "Черновики",
      filterFinished: "Готово",
      statusIdea: "Идея",
      statusDraft: "Черновик",
      statusFinished: "Готово",
      emptyPoems: "Записей пока нет. Нажмите «Новый» или попросите ассистента сохранить заметку.",
      emptyDraft: "Пустой набросок...",
      selectedCount: "Выбрано: {n}",
      askAssistant: "Спросить ассистента",
      clearSelection: "Сбросить",
      emptyChats: "Сохранённых чатов пока нет. Начните диалог в центре или нажмите «Новый чат».",
      untitledChat: "Новый чат",
      messagesCount: "{n} сообщ.",
      deleteChatTitle: "Удалить чат",
      editorTitle: "Редактор",
      newDraftTitle: "Новая запись",
      saveSaved: "Сохранено",
      saveSaving: "Сохранение...",
      saveCheckpoint: "Версия зафиксирована",
      saveUnsaved: "Есть несохранённые правки",
      listeningLive: "Идёт диктовка...",
      formattingStanza: "Оформление строфы...",
      historyBtn: "История",
      snapshotTitle: "Зафиксировать версию сейчас",
      deleteTitle: "Удалить стихотворение",
      restoredVer: "Восстановлена v{v}",
      undoRollback: "Отменить откат",
      keepVersion: "Остаться в этой версии",
      titleLabel: "Название",
      titlePlaceholder: "Название стихотворения или идеи...",
      statusLabel: "Статус",
      tagsLabel: "Теги",
      autoTag: "Подобрать",
      tagging: "Подбор...",
      tagPlaceholderEmpty: "Введите тег и нажмите Enter...",
      tagPlaceholderMore: "Добавить тег...",
      removeTag: "Удалить тег",
      linesLabel: "Текст и строфы",
      dictateStanza: "Надиктовать строфу",
      stopDictation: "Стоп",
      linesPlaceholder: "Начните писать или нажмите «Надиктовать строфу»...",
      listeningEditorHint: "Слушаю — слова появляются сразу во время речи...",
      formattingEditorHint: "Расставляю строки без изменения слов...",
      autosaveHint: "Правки сохраняются автоматически и фиксируются в истории каждые 15 с.",
      noticeDictated: "Надиктованная строфа добавлена.",
      noticeSnapshot: "Снимок версии сохранён.",
      noticeDeleted: "Стихотворение удалено из архива.",
      noticeUndone: "Возвращён предыдущий текст.",
      noticeOpened: "Открыто из чата: «{title}»",
      noticeSavedAssistant: "Сохранено через ассистента: «{title}»",
      noticeUpdatedAssistant: "Обновлено «{title}» (предыдущая версия в истории)",
      noticeVoiceIdea: "Голосовая идея сохранена: «{title}»",
      errorConnect: "Не удалось подключиться к серверу.",
      errorAutosave: "Ошибка автосохранения.",
      errorDelete: "Не удалось удалить запись.",
      errorLoadRevisions: "Не удалось загрузить историю версий.",
      errorRestore: "Не удалось восстановить версию.",
      errorUndo: "Не удалось отменить откат.",
      errorOpenPoem: "Не удалось открыть стихотворение.",
      errorChat: "Ошибка при обращении к ассистенту.",
      historyTitle: "История версий: «{title}»",
      historyUntitled: "Без названия",
      historyDesc: "Сравните любую сохранённую точку с текущим текстом. При откате текущая версия сначала сохраняется в историю.",
      currentDraft: "Текущий черновик",
      emptyBody: "(пусто)",
      loadingRevs: "Загрузка версий...",
      noRevs: "Пока сохранена только начальная версия.",
      showDiff: "Показать отличия",
      fullText: "Весь текст",
      restoreThis: "Вернуть эту версию",
    },
    chat: {
      defaultTitle: "Ассистент",
      advisorOnHint: "Вкл — ритм, рифмы и идеи строк",
      advisorOffHint: "Выкл — 100% авторский текст",
      creativeAdvisor: "Советчик по рифме",
      advisorOn: "Вкл",
      advisorOff: "Выкл",
      emptyFeed: "Диктуйте по открытому стиху, ищите в архиве или запишите новую идею голосом ниже.",
      thinking: "Ассистент работает с архивом...",
      openPoem: "Открыть: «{title}»",
      openContextPrefix: "Открыт",
      reattachOpen: "Привязать открытый",
      muteOpenPoem: "Убрать открытый стих из контекста",
      attachPrefix: "Прикрепить",
      attachBtnTitle: "Прикрепить открытое в редакторе стихотворение к контексту чата",
      detachPoem: "Убрать из контекста чата",
      placeholderAdvisor: "Говорите или пишите по открытому стиху, ритму, рифмам или архиву...",
      placeholderArchive: "Говорите или пишите: сохранить строки, найти в архиве, сравнить версии...",
      send: "Отправить",
      speakToChat: "Говорить",
      stopSpeaking: "Остановить",
      speakHint: "Просто нажми, чтобы создать новое стихотворение, или попроси меня навести порядок",
      voiceListeningLabel: "Слушаю — говорите...",
      voiceConfirmTitle: "Голосовое сообщение готово",
      confirmSend: "Отправить",
      cancelVoice: "Отмена",
      micTitle: "Голосовой ввод в чат",
      listeningChat: "Слушаю — текст сразу появляется в поле ввода...",
      voiceUnsupported: "Голосовой ввод поддерживается в Chrome, Safari и Edge.",
      voiceDenied: "Доступ к микрофону запрещён.",
      voiceMicError: "Ошибка микрофона",
      voiceMicAccess: "Не удалось получить доступ к микрофону.",
      voiceTranscribeFail: "Не удалось распознать аудиозапись.",
    },
  },
};

const LanguageContext = createContext(null);

export function formatUserDisplay(user, lang = "en") {
  if (!user) return "";
  if (user.username === "dad") {
    return lang === "ru" ? "Д-р Юрий (Папа)" : "Dr. Yuri (Dad)";
  }
  return user.display_name || user.username;
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === "ru" ? "ru" : "en";
    } catch {
      return "en";
    }
  });

  const setLang = useCallback((nextLang) => {
    const normalized = nextLang === "ru" ? "ru" : "en";
    setLangState(normalized);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, normalized);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = TRANSLATIONS[lang].pageTitle;
  }, [lang]);

  const t = useCallback(
    (path, vars) => {
      const parts = path.split(".");
      let val = TRANSLATIONS[lang];
      for (const p of parts) {
        val = val?.[p];
      }
      if (typeof val !== "string") return path;
      if (!vars) return val;
      return Object.entries(vars).reduce(
        (acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)),
        val
      );
    },
    [lang]
  );

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t,
      speechLang: lang === "ru" ? "ru-RU" : "en-US",
    }),
    [lang, setLang, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within LanguageProvider");
  }
  return ctx;
}
