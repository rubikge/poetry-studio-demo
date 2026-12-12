import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  History,
  Mic,
  Sparkles,
  CheckCircle2,
  Stethoscope,
  Feather,
} from "lucide-react";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function LandingPage() {
  const { lang, t } = useLanguage();
  const [featured, setFeatured] = useState(() => ({
    title: t("landing.fallbackTitle"),
    body: t("landing.fallbackBody"),
    author_name: t("landing.fallbackAuthor"),
  }));

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [waitlistStatus, setWaitlistStatus] = useState("");
  const [waitlistError, setWaitlistError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setFeatured({
      title: t("landing.fallbackTitle"),
      body: t("landing.fallbackBody"),
      author_name: t("landing.fallbackAuthor"),
    });
    api
      .getFeaturedPoem(lang)
      .then((data) => {
        if (data?.title) setFeatured(data);
      })
      .catch(() => {
        // graceful fallback if backend is starting
      });
  }, [lang, t]);

  const handleWaitlist = async (e) => {
    e.preventDefault();
    setWaitlistError("");
    setWaitlistStatus("");
    setSubmitting(true);
    try {
      await api.joinWaitlist({ name, email, note });
      setWaitlistStatus(t("landing.waitlistSuccess"));
      setName("");
      setEmail("");
      setNote("");
    } catch (err) {
      setWaitlistError(err.message || t("landing.waitlistError"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pb-16">
      {/* 1. Hero — Human Story First */}
      <section id="story" className="mx-auto max-w-6xl px-4 pt-10 pb-14 sm:px-6 lg:pt-16">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              <Stethoscope className="size-3.5" />
              <span>{t("landing.eyebrow")}</span>
            </div>

            <h1 className="font-heading text-4xl font-bold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
              {t("landing.heroTitle")}
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              {t("landing.heroBodyBefore")}
              <strong>{t("landing.heroBodyBrand")}</strong>
              {t("landing.heroBodyAfter")}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button size="lg" asChild>
                <Link to="/app/dashboard">
                  {t("landing.openStudio")}
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <a href="#featured-verse">{t("landing.readSample")}</a>
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-border pt-6 text-sm">
              <div>
                <p className="font-heading text-2xl font-bold text-primary">
                  {t("landing.stat1Title")}
                </p>
                <p className="text-xs text-muted-foreground">{t("landing.stat1Sub")}</p>
              </div>
              <div>
                <p className="font-heading text-2xl font-bold text-accent">
                  {t("landing.stat2Title")}
                </p>
                <p className="text-xs text-muted-foreground">{t("landing.stat2Sub")}</p>
              </div>
              <div>
                <p className="font-heading text-2xl font-bold text-foreground">
                  {t("landing.stat3Title")}
                </p>
                <p className="text-xs text-muted-foreground">{t("landing.stat3Sub")}</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <Card className="overflow-hidden border-border/90 bg-card p-3">
              <div className="relative aspect-3/4 overflow-hidden rounded-lg bg-secondary">
                <img
                  src={lang === "ru" ? "/images/father-portrait.jpg" : "/images/carroll-portrait.jpg"}
                  alt={t("landing.portraitAlt")}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-5 text-white">
                  <p className="font-poetry text-lg italic leading-snug">
                    {t("landing.portraitQuote")}
                  </p>
                  <p className="mt-1 text-xs text-white/80">{t("landing.portraitCaption")}</p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* 2. Featured Poem & Editorial Desk */}
      <section id="featured-verse" className="border-y border-border bg-secondary/45 py-14">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <Card className="overflow-hidden p-2.5">
              <img
                src="/images/notebook-desk.jpg"
                alt={t("landing.deskAlt")}
                className="aspect-16/10 w-full rounded-lg object-cover"
              />
            </Card>
          </div>

          <div className="space-y-4 lg:col-span-6">
            <div className="flex items-center gap-2">
              <Feather className="size-4 text-accent" />
              <span className="text-xs font-semibold uppercase tracking-widest text-accent">
                {t("landing.featuredEyebrow")}
              </span>
            </div>
            <h2 className="font-heading text-3xl font-bold text-foreground">
              {featured.title}
            </h2>
            <blockquote className="rounded-xl border border-border bg-card p-6 font-poetry text-xl leading-relaxed whitespace-pre-line text-foreground/90 shadow-xs">
              {featured.body}
            </blockquote>
            <p className="text-xs text-muted-foreground">
              {t("landing.archivedBy")}{" "}
              <strong className="text-foreground">{t("landing.fallbackAuthor")}</strong> ·{" "}
              {t("landing.samplePoetNote")}
            </p>
          </div>
        </div>
      </section>

      {/* 3. Three Core Capabilities */}
      <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mb-10 max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            {t("landing.capEyebrow")}
          </p>
          <h2 className="font-heading text-3xl font-bold sm:text-4xl">
            {t("landing.capTitle")}
          </h2>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          <Card>
            <CardHeader>
              <span className="mb-2 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Mic className="size-5" />
              </span>
              <CardTitle>{t("landing.cap1Title")}</CardTitle>
              <CardDescription>{t("landing.cap1Desc")}</CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <span className="mb-2 flex size-10 items-center justify-center rounded-lg bg-accent/10 text-accent">
                <History className="size-5" />
              </span>
              <CardTitle>{t("landing.cap2Title")}</CardTitle>
              <CardDescription>{t("landing.cap2Desc")}</CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <span className="mb-2 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Sparkles className="size-5" />
              </span>
              <CardTitle>{t("landing.cap3Title")}</CardTitle>
              <CardDescription>{t("landing.cap3Desc")}</CardDescription>
            </CardHeader>
          </Card>
        </div>
      </section>

      {/* 4. Multi-User Waitlist Bridge */}
      <section id="waitlist" className="mx-auto max-w-3xl px-4 sm:px-6">
        <Card className="border-primary/25 bg-card p-2 sm:p-4">
          <CardHeader>
            <div className="flex items-center gap-2 text-primary">
              <BookOpen className="size-4" />
              <span className="text-xs font-semibold uppercase tracking-wider">
                {t("landing.waitlistEyebrow")}
              </span>
            </div>
            <CardTitle className="text-2xl sm:text-3xl">{t("landing.waitlistTitle")}</CardTitle>
            <CardDescription>{t("landing.waitlistDesc")}</CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleWaitlist} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="waitlist-name" className="text-xs font-medium text-foreground">
                    {t("landing.nameLabel")}
                  </label>
                  <Input
                    id="waitlist-name"
                    name="name"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t("landing.namePlaceholder")}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="waitlist-email" className="text-xs font-medium text-foreground">
                    {t("landing.emailLabel")}
                  </label>
                  <Input
                    id="waitlist-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t("landing.emailPlaceholder")}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="waitlist-note" className="text-xs font-medium text-foreground">
                  {t("landing.noteLabel")}
                </label>
                <Input
                  id="waitlist-note"
                  name="note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t("landing.notePlaceholder")}
                />
              </div>

              {waitlistStatus && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3.5 py-2.5 text-sm text-primary"
                >
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span>{waitlistStatus}</span>
                </div>
              )}

              {waitlistError && (
                <p role="status" aria-live="polite" className="text-sm text-destructive">
                  {waitlistError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <Button type="submit" disabled={submitting}>
                  {submitting ? t("landing.waitlistSending") : t("landing.waitlistSubmit")}
                </Button>
                <Button variant="link" asChild>
                  <Link to="/app/dashboard">{t("landing.waitlistOrOpen")}</Link>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
