import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  ImagePlus,
  RotateCw,
  Save,
  Upload,
} from 'lucide-react';
import { GAME_CATEGORIES, type GameCategory } from '../shared/gameTypes.ts';
import { HTML5_STARTER_TEMPLATE } from '../db/html5SeedGames.ts';
import { apiFetch } from '../lib/firebase.ts';

interface UploadGamePageProps {
  editSlugOrId?: string;
  isSignedIn: boolean;
  onOpenAuth: () => void;
  onNavigate: (path: string) => void;
}

const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_THUMB_BYTES = 400 * 1024;

const THUMBNAIL_PRESETS = [
  {
    label: 'Obsidian Neon',
    url: '/src/assets/images/hero_arcade_featured_1797518109977.jpg',
  },
  {
    label: 'Prism Grid',
    url: '/src/assets/images/game_thumb_prism_shift_1797518108628.jpg',
  },
  {
    label: 'Orbital Blue',
    url: '/src/assets/images/game_thumb_star_courier_1797518109926.jpg',
  },
  {
    label: 'Skyvault',
    url: '/src/assets/images/game_thumb_skyvault_1797518110270.jpg',
  },
  {
    label: 'Citadel Run',
    url: '/src/assets/images/game_thumb_dungeon_dash_1797518110946.jpg',
  },
];

const SCORE_SNIPPET = `window.parent.postMessage({ type: 'ARCADEFORGE_SCORE', score: Math.round(score) }, '*');`;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const UploadGamePage: React.FC<UploadGamePageProps> = ({
  editSlugOrId,
  isSignedIn,
  onOpenAuth,
  onNavigate,
}) => {
  const [gameId, setGameId] = useState<number | undefined>(undefined);
  const [savedSlug, setSavedSlug] = useState<string | null>(null);
  const [isPublished, setIsPublished] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GameCategory>('Arcade');
  const [description, setDescription] = useState('');
  const [controlsGuide, setControlsGuide] = useState(
    'Keyboard, mouse, or touch controls inside the game.',
  );
  const [thumbnailUrl, setThumbnailUrl] = useState(THUMBNAIL_PRESETS[1]!.url);
  const [htmlContent, setHtmlContent] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'upload' | 'code' | 'preview'>('upload');
  const [dragging, setDragging] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const [previewScore, setPreviewScore] = useState<number | null>(null);

  const [loadingExisting, setLoadingExisting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const thumbInputRef = useRef<HTMLInputElement>(null);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);

  const byteSize = new TextEncoder().encode(htmlContent).length;

  useEffect(() => {
    if (!editSlugOrId || !isSignedIn) return;
    let active = true;
    setLoadingExisting(true);
    setError(null);
    (async () => {
      try {
        const res = await apiFetch(`/api/games/${encodeURIComponent(editSlugOrId)}`);
        const data = await res.json();
        if (!res.ok || !data.game) {
          throw new Error(data.error || 'Could not load game to edit.');
        }
        if (!active) return;
        const g = data.game;
        setGameId(g.id);
        setSavedSlug(g.slug);
        setIsPublished(Boolean(g.isPublished));
        setTitle(g.title || '');
        setCategory((g.category as GameCategory) || 'Arcade');
        setDescription(g.description || '');
        setControlsGuide(g.controlsGuide || '');
        setThumbnailUrl(g.thumbnailUrl || THUMBNAIL_PRESETS[0]!.url);
        setHtmlContent(g.htmlContent || '');
        setUploadedFileName(`${g.slug}.html`);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load game.');
      } finally {
        if (active) setLoadingExisting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [editSlugOrId, isSignedIn]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== previewIframeRef.current?.contentWindow) return;
      const payload = event.data as { type?: unknown; score?: unknown } | null;
      if (!payload || payload.type !== 'ARCADEFORGE_SCORE') return;
      const num = Number(payload.score);
      if (Number.isFinite(num)) {
        setPreviewScore(Math.max(0, Math.min(999999, Math.round(num))));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const readHtmlFile = useCallback(
    async (file: File) => {
      setError(null);
      setNotice(null);
      const lowerName = file.name.toLowerCase();
      if (!lowerName.endsWith('.html') && !lowerName.endsWith('.htm')) {
        setError('Please select a standalone .html or .htm game file.');
        return;
      }
      if (file.size === 0) {
        setError('The selected HTML file is empty.');
        return;
      }
      if (file.size > MAX_HTML_BYTES) {
        setError('HTML5 game file must be under 2 MB.');
        return;
      }
      const text = await file.text();
      setHtmlContent(text);
      setUploadedFileName(file.name);
      if (!title.trim()) {
        const cleaned = file.name
          .replace(/\.(html|htm)$/i, '')
          .replace(/[-_]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase())
          .slice(0, 60);
        setTitle(cleaned);
      }
      setNotice(`Loaded ${file.name} (${formatBytes(file.size)}). Switch to Live Preview to test it.`);
      setPreviewKey((k) => k + 1);
      setPreviewScore(null);
    },
    [title],
  );

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await readHtmlFile(file);
  };

  const handleThumbUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setError('Cover image must be PNG, JPG, or WEBP.');
      return;
    }
    if (file.size > MAX_THUMB_BYTES) {
      setError('Cover image must be under 400 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setThumbnailUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLoadTemplate = () => {
    setHtmlContent(HTML5_STARTER_TEMPLATE);
    setUploadedFileName('orb-tapper-template.html');
    if (!title.trim()) setTitle('Orb Tapper');
    if (!description.trim()) {
      setDescription('Tap or click glowing orbs as fast as possible before the timer expires.');
    }
    setActiveTab('preview');
    setPreviewKey((k) => k + 1);
    setPreviewScore(null);
    setError(null);
    setNotice('Starter template loaded into editor and preview.');
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([HTML5_STARTER_TEMPLATE], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'arcadeforge-starter-game.html';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopySnippet = async () => {
    await navigator.clipboard.writeText(SCORE_SNIPPET).catch(() => {});
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 1800);
  };

  const handleCopyShareLink = async () => {
    if (!savedSlug) return;
    const shareUrl = `${window.location.origin}/play/${savedSlug}`;
    await navigator.clipboard.writeText(shareUrl).catch(() => {});
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 1800);
  };

  const handleSave = async (publish: boolean) => {
    setError(null);
    setNotice(null);
    if (!title.trim()) {
      setError('Please enter a title for your game.');
      return;
    }
    if (!htmlContent.trim()) {
      setError('Please upload an .html file or paste your HTML5 game code.');
      return;
    }
    if (byteSize > MAX_HTML_BYTES) {
      setError('HTML5 game file must be under 2 MB.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch('/api/games', {
        method: 'POST',
        body: JSON.stringify({
          id: gameId,
          title: title.trim(),
          description: description.trim(),
          category,
          controlsGuide: controlsGuide.trim(),
          thumbnailUrl,
          htmlContent,
          isPublished: publish,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.game) {
        throw new Error(data.error || 'Failed to save HTML5 game.');
      }
      setGameId(data.game.id);
      setSavedSlug(data.game.slug);
      setIsPublished(Boolean(data.game.isPublished));
      setNotice(
        publish
          ? 'Published to the Arcade! Your shareable link is ready below.'
          : 'Saved as a private draft in your Profile.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save game.');
    } finally {
      setSaving(false);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-violet-500/30 bg-violet-600/15 text-violet-300">
          <Upload className="h-6 w-6" />
        </div>
        <h1 className="mt-5 font-display text-3xl font-bold text-white">Upload HTML5 Games</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          Sign in to upload your standalone HTML5 (.html) games, test them inside our sandboxed
          player, and publish shareable arcade links with global high scores.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenAuth}
            className="rounded-lg bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-violet-500"
          >
            Sign In / Register
          </button>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#121625] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            Starter Template (.html)
          </button>
        </div>
      </div>
    );
  }

  if (loadingExisting) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-12">
        <div className="h-[520px] animate-pulse rounded-2xl border border-slate-800 bg-[#121625]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-end">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('/profile')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Profile
          </button>
          <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
            {gameId ? 'Edit HTML5 Upload' : 'Upload HTML5 Game'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Drop a single self-contained <span className="font-mono text-slate-200">.html</span>{' '}
            file (max 2 MB), preview it safely, and publish to the Arcade.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => handleSave(false)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#121625] px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Draft'}
          </button>
          <button
            type="button"
            onClick={() => handleSave(true)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-500 disabled:opacity-50 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            {saving ? 'Publishing...' : isPublished ? 'Update Published' : 'Publish to Arcade'}
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {error && (
        <div className="mt-5 rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {notice && (
        <div className="mt-5 flex flex-col justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200 sm:flex-row sm:items-center">
          <span>{notice}</span>
          {savedSlug && isPublished && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/20 whitespace-nowrap"
              >
                {copiedShare ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedShare ? 'Copied Link' : 'Copy Link'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate(`/play/${savedSlug}`)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Game
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Left: HTML5 Upload / Code / Live Sandbox Preview */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#121625] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'upload'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                Upload File
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('code')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'code'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Paste / Edit HTML
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('preview');
                  setPreviewKey((k) => k + 1);
                  setPreviewScore(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'preview'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Live Preview
              </button>
            </div>

            <div className="text-xs text-slate-400 tabular-nums">
              {htmlContent ? `${uploadedFileName || 'inline.html'} · ${formatBytes(byteSize)}` : 'No file loaded'}
            </div>
          </div>

          {activeTab === 'upload' && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={`flex min-h-[360px] flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
                dragging
                  ? 'border-violet-400 bg-violet-600/10'
                  : 'border-slate-700 bg-[#121625]'
              }`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-700 bg-[#0E111D] text-violet-400">
                <FileCode2 className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-display text-lg font-semibold text-white">
                {htmlContent ? 'Replace HTML5 Game File' : 'Drop your HTML5 game here'}
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
                Accepts a single self-contained <span className="font-mono text-slate-200">.html</span>{' '}
                or <span className="font-mono text-slate-200">.htm</span> file with inline CSS and
                JavaScript (up to 2 MB). Games run inside a strict sandboxed iframe.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".html,.htm,text/html"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void readHtmlFile(file);
                }}
              />

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
                >
                  <Upload className="h-4 w-4" />
                  Browse .html File
                </button>
                <button
                  type="button"
                  onClick={handleLoadTemplate}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0E111D] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800"
                >
                  <Code2 className="h-4 w-4" />
                  Load Starter Template
                </button>
              </div>
            </div>
          )}

          {activeTab === 'code' && (
            <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0E111D]">
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5 text-xs text-slate-400">
                <span>Single-file HTML5 Source</span>
                <span className={byteSize > MAX_HTML_BYTES ? 'text-rose-400' : 'tabular-nums'}>
                  {formatBytes(byteSize)} / 2 MB
                </span>
              </div>
              <textarea
                value={htmlContent}
                onChange={(e) => {
                  setHtmlContent(e.target.value);
                  if (!uploadedFileName) setUploadedFileName('custom-game.html');
                }}
                spellCheck={false}
                placeholder="<!doctype html>&#10;<html>&#10;  <body>&#10;    <!-- Paste your HTML5 game here -->&#10;  </body>&#10;</html>"
                className="h-[420px] w-full resize-y bg-[#0B0D14] p-4 font-mono text-xs leading-relaxed text-slate-100 placeholder-slate-600 focus:outline-none"
              />
            </div>
          )}

          {activeTab === 'preview' && (
            <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0E111D]">
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5 text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <span>Sandboxed Preview</span>
                  {previewScore !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-emerald-400 tabular-nums">
                        Last score event: {previewScore}
                      </span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewKey((k) => k + 1);
                    setPreviewScore(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-white"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  Reload
                </button>
              </div>
              <div className="aspect-video w-full bg-[#090B12]">
                {htmlContent.trim() ? (
                  <iframe
                    ref={previewIframeRef}
                    key={previewKey}
                    title="HTML5 Game Preview"
                    srcDoc={htmlContent}
                    sandbox="allow-scripts"
                    allow="autoplay; fullscreen"
                    referrerPolicy="no-referrer"
                    className="h-full w-full border-0"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-slate-400">
                    Upload an HTML5 file or load the starter template to preview it here.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Leaderboard Integration Helper */}
          <div className="rounded-xl border border-slate-800 bg-[#121625] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-200">
                Optional: Send scores to ArcadeForge leaderboard
              </h3>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1 text-xs font-medium text-violet-400 hover:text-violet-300"
              >
                <Download className="h-3.5 w-3.5" />
                Download Starter .html
              </button>
            </div>
            <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0B0D14] px-3 py-2">
              <code className="flex-1 overflow-x-auto whitespace-nowrap font-mono text-[11px] text-emerald-300">
                {SCORE_SNIPPET}
              </code>
              <button
                type="button"
                onClick={handleCopySnippet}
                aria-label="Copy score snippet"
                className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                {copiedSnippet ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Metadata Form & Cover Image */}
        <div className="lg:col-span-5 space-y-5 rounded-2xl border border-slate-800 bg-[#121625] p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-white">Game Details</h2>

          <div>
            <label className="block text-xs font-medium text-slate-300">Title</label>
            <input
              type="text"
              value={title}
              maxLength={80}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Prism Breakout"
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B0D14] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as GameCategory)}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B0D14] px-3.5 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
            >
              {GAME_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300">Description</label>
            <textarea
              rows={3}
              maxLength={800}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tell players what makes your game fun..."
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B0D14] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300">Controls Guide</label>
            <input
              type="text"
              maxLength={200}
              value={controlsGuide}
              onChange={(e) => setControlsGuide(e.target.value)}
              placeholder="Arrow keys / WASD, Mouse, or Touch"
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#0B0D14] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-300">Cover Thumbnail</label>
              <button
                type="button"
                onClick={() => thumbInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-xs font-medium text-violet-400 hover:text-violet-300"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Upload Image
              </button>
              <input
                ref={thumbInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleThumbUpload}
              />
            </div>

            <div className="mt-2 aspect-video overflow-hidden rounded-xl border border-slate-700 bg-[#0B0D14]">
              <img
                src={thumbnailUrl}
                alt="Selected cover preview"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="mt-3 grid grid-cols-5 gap-2">
              {THUMBNAIL_PRESETS.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => setThumbnailUrl(preset.url)}
                  title={preset.label}
                  className={`aspect-4/3 overflow-hidden rounded-lg border-2 transition-colors ${
                    thumbnailUrl === preset.url
                      ? 'border-violet-500'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img
                    src={preset.url}
                    alt={preset.label}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
