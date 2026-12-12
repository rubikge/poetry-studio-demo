const API_BASE = "";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errData = await res.json();
      if (errData?.detail) detail = errData.detail;
    } catch {
      // ignore non-json error body
    }
    throw new Error(detail);
  }
  return res.json();
}

export const api = {
  health: () => request("/api/health"),
  listDemoUsers: () => request("/api/users/demo"),
  register: (payload) =>
    request("/api/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload) =>
    request("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  getFeaturedPoem: (locale = "en") =>
    request(`/api/poems/featured?locale=${encodeURIComponent(locale)}`),
  listPoems: (userId, status = "all", q = "", locale = "en") => {
    const params = new URLSearchParams({
      user_id: String(userId),
      status,
      q,
      locale,
    });
    return request(`/api/poems?${params.toString()}`);
  },
  getPoem: (poemId, userId) =>
    request(`/api/poems/${poemId}?user_id=${encodeURIComponent(userId)}`),
  createPoem: (payload) =>
    request("/api/poems", { method: "POST", body: JSON.stringify(payload) }),
  updatePoem: (poemId, payload) =>
    request(`/api/poems/${poemId}`, { method: "PUT", body: JSON.stringify(payload) }),
  deletePoem: (poemId, userId) =>
    request(`/api/poems/${poemId}?user_id=${encodeURIComponent(userId)}`, {
      method: "DELETE",
    }),
  listRevisions: (poemId, userId) =>
    request(`/api/poems/${poemId}/revisions?user_id=${encodeURIComponent(userId)}`),
  restoreRevision: (poemId, revId, userId) =>
    request(`/api/poems/${poemId}/restore/${revId}`, {
      method: "POST",
      body: JSON.stringify({ user_id: userId }),
    }),
  checkpointPoem: (poemId, payload) =>
    request(`/api/poems/${poemId}/checkpoint`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  suggestTags: (payload) =>
    request("/api/poems/suggest-tags", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  formatStanza: (payload) =>
    request("/api/voice/format-stanza", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  transcribeAudio: (payload) =>
    request("/api/voice/transcribe", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  createVoiceIdea: (payload) =>
    request("/api/voice/create-idea", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listAgentSessions: (userId, locale = "en") => {
    const params = new URLSearchParams({ user_id: String(userId), locale });
    return request(`/api/agent/sessions?${params.toString()}`);
  },
  createAgentSession: (payload) =>
    request("/api/agent/sessions", { method: "POST", body: JSON.stringify(payload) }),
  deleteAgentSession: (sessionId, userId) =>
    request(`/api/agent/sessions/${sessionId}?user_id=${encodeURIComponent(userId)}`, {
      method: "DELETE",
    }),
  getAgentHistory: (userId, sessionId = null, locale = "en") => {
    const params = new URLSearchParams({ user_id: String(userId), locale });
    if (sessionId != null) params.set("session_id", String(sessionId));
    return request(`/api/agent/history?${params.toString()}`);
  },
  sendAgentChat: (payload) =>
    request("/api/agent/chat", { method: "POST", body: JSON.stringify(payload) }),
  joinWaitlist: (payload) =>
    request("/api/waitlist", { method: "POST", body: JSON.stringify(payload) }),
};
