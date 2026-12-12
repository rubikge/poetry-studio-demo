import { useMemo, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

export function parseTags(tagsString = "") {
  const seen = new Set();
  const out = [];
  for (const part of String(tagsString).split(",")) {
    const clean = part.trim().toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export default function TagInput({
  tagsString = "",
  onChangeTagsString,
  onSuggestTags,
  suggesting = false,
  disabled = false,
}) {
  const { t } = useLanguage();
  const [draft, setDraft] = useState("");
  const tags = useMemo(() => parseTags(tagsString), [tagsString]);

  const commitTags = (nextList) => {
    onChangeTagsString?.(nextList.join(", "));
  };

  const addTag = (raw) => {
    const candidates = String(raw)
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    if (candidates.length === 0) return;
    const next = [...tags];
    for (const item of candidates) {
      if (!next.includes(item)) {
        next.push(item);
      }
    }
    commitTags(next);
    setDraft("");
  };

  const removeTag = (tagToRemove) => {
    commitTags(tags.filter((item) => item !== tagToRemove));
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (draft.trim()) addTag(draft);
    } else if (e.key === "Backspace" && !draft && tags.length > 0) {
      e.preventDefault();
      removeTag(tags[tags.length - 1]);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="poem-tags-input" className="text-xs font-medium text-foreground">
          {t("studio.tagsLabel")}
        </label>
        <button
          type="button"
          onClick={onSuggestTags}
          disabled={disabled || suggesting}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/10 disabled:opacity-50"
        >
          <Sparkles className="size-3" />
          <span>{suggesting ? t("studio.tagging") : t("studio.autoTag")}</span>
        </button>
      </div>

      <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-input bg-background/60 px-2.5 py-1.5 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground"
          >
            <span>{tag}</span>
            <button
              type="button"
              onClick={() => removeTag(tag)}
              aria-label={`${t("studio.removeTag")} ${tag}`}
              className="rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-2.5" />
            </button>
          </span>
        ))}

        <input
          id="poem-tags-input"
          type="text"
          value={draft}
          onChange={(e) => {
            const val = e.target.value;
            if (val.includes(",")) {
              addTag(val);
            } else {
              setDraft(val);
            }
          }}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            if (draft.trim()) addTag(draft);
          }}
          placeholder={
            tags.length === 0 ? t("studio.tagPlaceholderEmpty") : t("studio.tagPlaceholderMore")
          }
          className="min-w-[100px] flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground/70"
        />
      </div>
    </div>
  );
}
