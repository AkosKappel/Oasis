import { ProviderSettings } from '@/features/content/provider-settings';
import { CaptureFolderSettings } from '@/features/capture/capture-folder-settings';
import { TrashPanel } from './trash-panel';
import { OnDeviceAiSettings } from '@/features/ai/on-device-ai-settings';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Appearance } from '@/database/appearance';
import { AppearanceSettings } from '@/features/appearance/appearance-settings';
import { LayoutManager } from '@/features/home/layout-manager';
import { AlbumManager } from '@/features/albums/album-manager';
import { QuoteManager } from '@/features/quotes/quote-manager';
import { WidgetManager } from '@/features/widgets/widget-manager';
import { ContentPreferences } from '@/features/content/content-preferences';
import { BackupManager } from '@/features/backup/backup-manager';
import { useLibraryPreferences } from '@/features/bookmarks/use-library-preferences';
import { useSpaceRepositories } from '@/features/spaces/space-context';
import { reportStorageError } from '@/database/storage-health';
import {
  ArchiveRestore,
  Blocks,
  Images,
  LayoutDashboard,
  Palette,
  Quote,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  ThumbsUp,
  X,
} from 'lucide-react';
const pages = {
  general: 'General',
  appearance: 'Appearance',
  layout: 'Home layout',
  albums: 'Image albums',
  quotes: 'Quote collections',
  feedback: 'Content preferences',
  widgets: 'Widgets',
  privacy: 'Privacy',
  ai: 'On-device AI',
  data: 'Backup and restore',
};
const icons = {
  general: SlidersHorizontal,
  appearance: Palette,
  layout: LayoutDashboard,
  albums: Images,
  quotes: Quote,
  feedback: ThumbsUp,
  widgets: Blocks,
  privacy: ShieldCheck,
  ai: Sparkles,
  data: ArchiveRestore,
} satisfies Record<keyof typeof pages, unknown>;
export type SettingsPage = keyof typeof pages;
export function Settings({
  initialPage = 'general',
  appearance,
  onPreview,
  onSave,
  onClose,
}: {
  initialPage?: SettingsPage;
  appearance: Appearance;
  onPreview: (value: Appearance | undefined) => void;
  onSave: (value: Appearance) => Promise<void>;
  onClose: () => void;
}) {
  const [taskPanel, setTaskPanel] = useState<{
    title: string;
    back: () => void;
  }>();
  const [page, setPage] = useState(initialPage);
  const ref = useRef<HTMLDialogElement>(null);
  const previous = useRef(document.activeElement);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const focused = previous.current;
    const dialog = ref.current!;
    dialog.showModal();
    const observer = new MutationObserver(() =>
      setBusy(!!dialog.querySelector('[aria-busy="true"]')),
    );
    observer.observe(dialog, {
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-busy'],
    });
    return () => {
      observer.disconnect();
      if (focused instanceof HTMLElement && focused.isConnected)
        requestAnimationFrame(() => {
          if (focused.isConnected && document.activeElement === document.body)
            focused.focus();
        });
    };
  }, []);
  function navigate(value: SettingsPage) {
    if (busy) return;
    onPreview(undefined);
    setTaskPanel(undefined);
    setPage(value);
  }
  function close() {
    if (!ref.current?.querySelector('[aria-busy="true"]')) onClose();
  }
  return (
    <dialog
      ref={ref}
      // A fixed height keeps the dialog from jumping as sections of different length load.
      className="editor !max-w-5xl md:h-[90dvh]"
      aria-label={taskPanel?.title ?? pages[page]}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        if (ref.current?.querySelector('[aria-busy="true"]')) return;
        if (taskPanel) taskPanel.back();
        else close();
      }}
    >
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Settings</h1>
        <Button variant="outline" disabled={busy} onClick={close}>
          <X className="size-4" aria-hidden="true" />
          Close settings
        </Button>
      </div>
      <label className="field mb-5 md:hidden">
        Settings section
        <select
          disabled={busy}
          value={page}
          onChange={(event) => navigate(event.target.value as SettingsPage)}
        >
          {Object.entries(pages).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-6 md:grid-cols-[13rem_minmax(0,1fr)]">
        <nav
          aria-label="Settings sections"
          className="hidden flex-col gap-1 self-start md:sticky md:top-0 md:flex"
        >
          {Object.entries(pages).map(([key, label]) => {
            const Icon = icons[key as SettingsPage];
            return (
              <Button
                key={key}
                variant={page === key ? 'default' : 'ghost'}
                disabled={busy}
                aria-current={page === key ? 'page' : undefined}
                className="h-auto min-h-10 justify-start text-left"
                onClick={() => navigate(key as SettingsPage)}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {label}
              </Button>
            );
          })}
        </nav>
        <div key={page} className="min-w-0">
          {(page === 'general' || page === 'appearance') && (
            <AppearanceSettings
              general={page === 'general'}
              appearance={appearance}
              onPreview={onPreview}
              onSave={onSave}
              onClose={onClose}
            />
          )}
          {page === 'general' && <CaptureFolderSettings />}
          {page === 'layout' && <LayoutManager onClose={onClose} />}
          {page === 'albums' && (
            <>
              <AlbumManager onClose={onClose} />
              <ProviderSettings kind="picture" />
            </>
          )}
          {page === 'quotes' && (
            <>
              <QuoteManager onClose={onClose} />
              <ProviderSettings kind="quote" />
            </>
          )}
          {page === 'feedback' && <ContentPreferences onClose={onClose} />}
          {page === 'widgets' && (
            <WidgetManager onTaskPanelChange={setTaskPanel} onClose={onClose} />
          )}
          {page === 'privacy' && <Privacy />}
          {page === 'ai' && <OnDeviceAiSettings />}
          {page === 'data' && (
            <>
              <BackupManager onClose={onClose} />
              <TrashPanel />
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
function Privacy() {
  const {
    preferences,
    setPreferences,
    error: loadError,
  } = useLibraryPreferences();
  const { personalLibraryPreferences, openHistory } = useSpaceRepositories();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string>(),
    [message, setMessage] = useState<string>();
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (cause) {
      reportStorageError(cause);
      setError('Privacy settings could not be saved. Try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-busy={busy}>
      <h2 className="text-2xl font-semibold">Privacy</h2>
      <p className="my-4 text-sm">
        Oasis keeps your data in this browser. Web searches and enabled weather
        requests contact the provider you choose.
      </p>
      <fieldset disabled={busy} className="flex flex-col gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={preferences.trackOpens ?? false}
            onChange={(event) => {
              const previous = preferences,
                next = { ...preferences, trackOpens: event.target.checked };
              setPreferences(next);
              void run(async () => {
                try {
                  await personalLibraryPreferences.save(next);
                } catch (cause) {
                  setPreferences(previous);
                  throw cause;
                }
              });
            }}
          />
          Count bookmark opens in Oasis
        </label>
        <p className="text-xs text-muted-foreground">
          Off by default. Counts only opens made from Oasis. Turning it off
          keeps existing counts until you clear them.
        </p>
        <Button
          variant="outline"
          onClick={() => {
            if (
              confirm('Clear open counts and last-opened times in this space?')
            )
              void run(async () => {
                await openHistory.clear();
                setMessage('Open history cleared.');
              });
          }}
        >
          Clear open history
        </Button>
      </fieldset>
      {(error || loadError) && <p role="alert">{error || loadError}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
