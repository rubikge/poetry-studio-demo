import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function ComponentsPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="space-y-1">
        <Badge>Design System</Badge>
        <h1 className="font-heading text-3xl font-bold">
          Surgeon&apos;s Verse — Editorial UI Kit
        </h1>
        <p className="text-sm text-muted-foreground">
          Все компоненты в <code>src/components/ui/</code> и тема в <code>src/index.css</code>{' '}
          переоформлены в одном месте, без дублирования стилей.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Кнопки и статусы</CardTitle>
          <CardDescription>Тёплые книжные оттенки и глубокий хирургический изумруд</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button>Primary Action</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="destructive">Delete</Button>
          <Badge>Идея</Badge>
          <Badge variant="accent">Черновик</Badge>
          <Badge variant="secondary">Готово</Badge>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Типографика и поля ввода</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input placeholder="Заголовок стихотворения..." />
          <p className="font-poetry text-xl italic text-foreground/90">
            «Мороз и солнце; день чудесный! Еще ты дремлешь, друг прелестный...»
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
