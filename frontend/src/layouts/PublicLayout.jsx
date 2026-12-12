import { Link, Outlet } from "react-router-dom";
import { Feather, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/i18n";

export default function PublicLayout() {
  const { lang, setLang, t } = useLanguage();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 group">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <Feather className="size-4" />
            </span>
            <div>
              <span className="font-heading text-xl font-bold tracking-tight text-foreground">
                Surgeon&apos;s Verse
              </span>
              <span className="hidden sm:inline-block ml-2 text-xs text-muted-foreground">
                {t("public.subtitle")}
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-3 sm:gap-4">
            <a
              href="#story"
              className="hidden md:inline-block text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              {t("public.story")}
            </a>
            <a
              href="#features"
              className="hidden md:inline-block text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              {t("public.capabilities")}
            </a>
            <a
              href="#waitlist"
              className="hidden sm:inline-block text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              {t("public.waitlist")}
            </a>

            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center rounded-md border border-border bg-secondary/60 p-0.5 text-xs"
            >
              {["en", "ru"].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`rounded-xs px-2 py-0.5 font-semibold uppercase transition-colors ${
                    lang === code
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            <Button asChild size="sm">
              <Link to="/app/dashboard">
                {t("public.openStudio")}
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border bg-secondary/40 py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="font-poetry text-base text-foreground/80">
            {t("public.footerLeft")}
          </p>
          <p className="text-xs">{t("public.footerRight")}</p>
        </div>
      </footer>
    </div>
  );
}
