import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  ACTIVITY_COVER_PRESETS,
  suggestImageForActivity,
} from "@/lib/mockData"
import { Check, Image as ImageIcon, Sparkles, Wand2, X } from "lucide-react"

function ActivityImageEditor({ activity, onSaveImage, onClose }) {
  const [selectedUrl, setSelectedUrl] = useState(activity.image || "")
  const [customUrl, setCustomUrl] = useState(
    activity.image && !activity.image.startsWith("/images/activities/")
      ? activity.image
      : ""
  )

  const suggestedUrl = suggestImageForActivity(
    activity.title,
    activity.category
  )
  const suggestedPreset =
    ACTIVITY_COVER_PRESETS.find((p) => p.url === suggestedUrl) || null

  const handleApplySuggestion = () => {
    setSelectedUrl(suggestedUrl)
    setCustomUrl("")
  }

  const handleSelectPreset = (url) => {
    setSelectedUrl(url)
    setCustomUrl("")
  }

  const handleCustomUrlChange = (val) => {
    setCustomUrl(val)
    setSelectedUrl(val)
  }

  const handleClearImage = () => {
    setSelectedUrl("")
    setCustomUrl("")
  }

  const handleSave = () => {
    if (onSaveImage) {
      onSaveImage(activity.id, selectedUrl.trim())
    }
    onClose()
  }

  return (
    <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="font-pixel text-[10px]">
            COVER ART
          </Badge>
          <DialogTitle className="text-base font-bold">
            Activity Cover Image
          </DialogTitle>
        </div>
        <DialogDescription className="text-xs">
          Personalize <strong>&quot;{activity.title}&quot;</strong> with a dormitory cover illustration to attract mates before curfew.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4 py-2">
        {/* Live Preview Area */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>Cover Preview</span>
            {selectedUrl ? (
              <button
                type="button"
                onClick={handleClearImage}
                className="text-[11px] text-destructive hover:underline flex items-center gap-1 cursor-pointer"
              >
                <X className="h-3 w-3" />
                <span>Remove (Test 🤔 placeholder)</span>
              </button>
            ) : (
              <span className="text-[11px] text-muted-foreground font-pixel">
                NO COVER CHOSEN
              </span>
            )}
          </div>

          <div className="h-44 w-full rounded-none border-2 border-border overflow-hidden bg-muted relative flex items-center justify-center shadow-[2px_2px_0px_0px_var(--color-border)]">
            {selectedUrl ? (
              <img
                src={selectedUrl}
                alt="Activity Preview"
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.src = "/images/activities/catan-cocoa.svg"
                }}
              />
            ) : (
              <div className="flex flex-col items-center justify-center p-4 text-center space-y-1.5">
                <span className="text-3xl animate-pulse">🤔</span>
                <p className="text-xs font-bold font-pixel">No Image Attached</p>
                <p className="text-[11px] text-muted-foreground max-w-xs">
                  Activities without cover images take longer to reach quorum. Click &quot;Suggest Image&quot; below!
                </p>
              </div>
            )}
          </div>
        </div>

        {/* AI / Prefect Smart Suggestion Button */}
        <div className="p-3 bg-muted/70 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[1px_1px_0px_0px_var(--color-border)]">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span>Smart Dorm Match (🤔 Suggestion)</span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Matches image to &quot;{activity.category}&quot; &amp; keywords in the title.
              {suggestedPreset && (
                <span className="block text-foreground font-medium mt-0.5">
                  Recommended: {suggestedPreset.name}
                </span>
              )}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={handleApplySuggestion}
            className="gap-1.5 shrink-0"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>🤔 Suggest Image</span>
          </Button>
        </div>

        {/* Curated Dormitory Presets Gallery */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>Curated Campus Presets</span>
            <span className="text-[11px] text-muted-foreground">
              {ACTIVITY_COVER_PRESETS.length} available
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {ACTIVITY_COVER_PRESETS.map((preset) => {
              const isSelected = selectedUrl === preset.url
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset.url)}
                  className={`group text-left p-1.5 border-2 transition-all cursor-pointer relative bg-card ${
                    isSelected
                      ? "border-primary shadow-[3px_3px_0px_0px_var(--color-primary)] ring-1 ring-primary"
                      : "border-border hover:border-primary/60 shadow-[2px_2px_0px_0px_var(--color-border)]"
                  }`}
                >
                  <div className="h-20 w-full overflow-hidden border border-border bg-muted mb-1.5 relative">
                    <img
                      src={preset.url}
                      alt={preset.name}
                      className="w-full h-full object-cover transition-transform group-hover:scale-105"
                    />
                    {isSelected && (
                      <div className="absolute top-1 right-1 bg-primary text-primary-foreground p-0.5 shadow-[1px_1px_0px_0px_var(--color-border)]">
                        <Check className="h-3 w-3" />
                      </div>
                    )}
                  </div>
                  <p className="text-[11px] font-bold truncate leading-tight">
                    {preset.name}
                  </p>
                  <p className="text-[10px] text-muted-foreground font-mono">
                    {preset.category}
                  </p>
                </button>
              )
            })}
          </div>
        </div>

        {/* Custom Image URL Option */}
        <div className="space-y-1.5 pt-1">
          <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
            <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Or Paste External Image URL</span>
          </label>
          <Input
            placeholder="https://images.unsplash.com/... or /images/..."
            value={customUrl}
            onChange={(e) => handleCustomUrlChange(e.target.value)}
            className="text-xs font-mono"
          />
        </div>
      </div>

      <DialogFooter className="pt-2 gap-2 sm:gap-0">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button type="submit" onClick={handleSave}>
          Apply Cover Art
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

/**
 * ActivityImageDialog
 * Allows boarders to view, auto-suggest (🤔), select presets, or enter a custom URL
 * for an evening activity's cover image.
 */
export default function ActivityImageDialog({
  isOpen,
  onOpenChange,
  activity,
  onSaveImage,
}) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      {isOpen && activity && (
        <ActivityImageEditor
          key={`${activity.id}-${activity.image || "empty"}`}
          activity={activity}
          onSaveImage={onSaveImage}
          onClose={() => onOpenChange(false)}
        />
      )}
    </Dialog>
  )
}
