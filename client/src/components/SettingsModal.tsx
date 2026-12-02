import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";
import { useAppVersion } from "../hooks/useAppVersion";
import { api, ApiError } from "../api/client";
import type { AppSettings, Link, Tag, User } from "../types";
import { DEFAULT_CUSTOMER_STAGES, DEFAULT_TASK_STAGES, TAG_COLORS } from "../types";
import { StagesEditor } from "./StagesEditor";
import { MilestonesEditor } from "./MilestonesEditor";
import { useStages } from "../utils/stages";
import { Avatar } from "./Avatar";
import { TagChip } from "./TagChip";
import { PasswordInput } from "./PasswordInput";
import { UsersManagement } from "./UsersManagement";
import { ConfirmDialog } from "./ConfirmDialog";
import { IconPicker, LinkIcon, SettingsIcon, type SettingsIconName } from "./icons";
import { useClickOutside } from "../hooks/useClickOutside";
import { useEscapeToClose } from "../hooks/useEscapeToClose";

const AVATAR_SIZE = 160;

function resizeToJpegDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read_failed"));
    reader.onload = () => {
      img.onerror = () => reject(new Error("decode_failed"));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = AVATAR_SIZE;
        canvas.height = AVATAR_SIZE;
        const ctx = canvas.getContext("2d")!;
        const scale = Math.max(AVATAR_SIZE / img.width, AVATAR_SIZE / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (AVATAR_SIZE - w) / 2, (AVATAR_SIZE - h) / 2, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function SettingsCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-ink-100 bg-surface p-4 shadow-card sm:p-6">
      <h2 className="mb-4 font-display text-lg font-medium text-ink-950">{title}</h2>
      {children}
    </div>
  );
}

function ProfileTab({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { user, setUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const version = useAppVersion();
  const [nickname, setNickname] = useState(user?.nickname || "");
  const [avatar, setAvatar] = useState<string | null>(user?.avatar || null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [changelogLoading, setChangelogLoading] = useState(false);
  const [changelogLines, setChangelogLines] = useState<string[]>([]);

  async function toggleChangelog() {
    if (!changelogOpen && changelogLines.length === 0) {
      setChangelogLoading(true);
      try {
        const data = await api<{ content: string }>("/api/changelog");
        const lines = data.content
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => l.startsWith("- ") || (l.startsWith("## ") && l !== "## Unreleased"))
          .map((l) => (l.startsWith("## ") ? l : l.slice(2)));
        setChangelogLines(lines);
      } finally {
        setChangelogLoading(false);
      }
    }
    setChangelogOpen((v) => !v);
  }

  useEffect(() => {
    onDirtyChange(nickname !== (user?.nickname || "") || avatar !== (user?.avatar || null));
    return () => onDirtyChange(false);
  }, [nickname, avatar, user?.nickname, user?.avatar, onDirtyChange]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeToJpegDataUrl(file);
      setAvatar(dataUrl);
    } catch {
      setError("Nem sikerült beolvasni a képet.");
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!nickname.trim()) {
      setError("A becenév megadása kötelező.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const data = await api<{ user: User }>("/api/auth/profile", {
        method: "PATCH",
        body: { nickname: nickname.trim(), avatar },
      });
      setUser(data.user);
      setSavedAt(Date.now());
    } catch {
      setError("Nem sikerült menteni.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <SettingsCard title="Profil">
        <form onSubmit={handleSubmit}>
          <div className="mb-5 flex items-center gap-4">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="group relative shrink-0"
              aria-label="Profilkép módosítása"
            >
              <Avatar avatar={avatar} name={nickname} size={64} />
              <div className="absolute inset-0 flex items-center justify-center rounded-full bg-night/0 text-[10px] font-semibold text-white opacity-0 transition group-hover:bg-night/40 group-hover:opacity-100">
                Csere
              </div>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
            <div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg border border-ink-100 px-3 py-1.5 text-xs font-medium text-ink-700 transition hover:border-ink-300"
              >
                Kép feltöltése
              </button>
              {avatar && (
                <button
                  type="button"
                  onClick={() => setAvatar(null)}
                  className="ml-2 text-xs text-ink-500 transition hover:text-scale-1"
                >
                  Eltávolítás
                </button>
              )}
            </div>
          </div>

          <div className="mb-5">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
              Becenév
            </label>
            <input
              required
              maxLength={40}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="w-full max-w-xs rounded-lg border border-ink-100 bg-ink-50/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:bg-surface focus:ring-2 focus:ring-brand-100"
            />
          </div>

          {error && (
            <div className="mb-4 rounded-lg bg-scale-1/10 px-3 py-2 text-sm text-scale-1">
              {error}
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-night px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600 disabled:opacity-60"
            >
              {submitting ? "Mentés…" : "Mentés"}
            </button>
            {savedAt && !error && <span className="text-xs text-ink-500">Elmentve</span>}
          </div>
        </form>
      </SettingsCard>

      <SettingsCard title="Megjelenés">
        <div className="grid max-w-xs grid-cols-2 gap-2">
          {(["light", "dark"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTheme(t)}
              className="rounded-lg border px-3 py-2.5 text-sm font-medium transition"
              style={{
                borderColor: theme === t ? "#3a8a74" : "rgb(var(--ink-100))",
                backgroundColor: theme === t ? "rgb(var(--brand-100))" : "rgb(var(--ink-50))",
                color: theme === t ? "#2f6f5e" : "rgb(var(--ink-700))",
              }}
            >
              {t === "light" ? "Világos" : "Sötét"}
            </button>
          ))}
        </div>
      </SettingsCard>

      {version && (
        <div className="text-center">
          <p className="text-[11px] text-ink-300">Pálya v{version}</p>
          <button
            type="button"
            onClick={toggleChangelog}
            className="mt-1 text-[11px] text-ink-300 underline-offset-2 transition hover:text-ink-500 hover:underline"
          >
            {changelogOpen ? "Változásnapló elrejtése" : "Változásnapló"}
          </button>
          {changelogOpen && (
            <div className="mx-auto mt-3 max-h-48 max-w-sm overflow-y-auto rounded-lg border border-ink-100 bg-ink-50/60 p-3 text-left">
              {changelogLoading ? (
                <p className="text-xs text-ink-500">Betöltés…</p>
              ) : changelogLines.length === 0 ? (
                <p className="text-xs text-ink-500">Nincs elérhető változásnapló.</p>
              ) : (
                <ul className="space-y-1">
                  {changelogLines.map((line, i) => {
                    const isRelease = line.startsWith("## ");
                    return (
                      <li
                        key={i}
                        className={
                          isRelease
                            ? "mt-2 text-[11px] font-semibold text-ink-700 first:mt-0"
                            : "text-xs text-ink-500"
                        }
                      >
                        {isRelease ? line.slice(3) : line}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PasswordTab({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    onDirtyChange(!!(currentPassword || newPassword || newPasswordConfirm));
    return () => onDirtyChange(false);
  }, [currentPassword, newPassword, newPasswordConfirm, onDirtyChange]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    if (newPassword.length < 10) {
      setError("Az új jelszónak legalább 10 karakter hosszúnak kell lennie.");
      return;
    }
    if (newPassword !== newPasswordConfirm) {
      setError("A két új jelszó nem egyezik.");
      return;
    }
    setSubmitting(true);
    try {
      await api("/api/auth/password", {
        method: "PATCH",
        body: { currentPassword, newPassword, newPasswordConfirm },
      });
      setCurrentPassword("");
      setNewPassword("");
      setNewPasswordConfirm("");
      setSuccess(true);
    } catch (err) {
      if (err instanceof ApiError && err.body?.error === "invalid_current_password") {
        setError("A jelenlegi jelszó nem megfelelő.");
      } else {
        setError("Nem sikerült megváltoztatni a jelszót.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SettingsCard title="Jelszó megváltoztatása">
      <form onSubmit={handleSubmit} className="max-w-xs space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
            Jelenlegi jelszó
          </label>
          <PasswordInput
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
            Új jelszó
          </label>
          <PasswordInput
            required
            minLength={10}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Min. 10 karakter"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
            Új jelszó megerősítése
          </label>
          <PasswordInput
            required
            minLength={10}
            value={newPasswordConfirm}
            onChange={(e) => setNewPasswordConfirm(e.target.value)}
          />
        </div>

        {error && (
          <div className="rounded-lg bg-scale-1/10 px-3 py-2 text-sm text-scale-1">{error}</div>
        )}
        {success && (
          <div className="rounded-lg bg-scale-5/10 px-3 py-2 text-sm text-scale-5">
            A jelszó megváltozott.
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-night px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600 disabled:opacity-60"
        >
          {submitting ? "Mentés…" : "Jelszó megváltoztatása"}
        </button>
      </form>
    </SettingsCard>
  );
}

function TagsTab({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const [tags, setTags] = useState<Tag[]>([]);
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(TAG_COLORS[0]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function load() {
    api<{ tags: Tag[] }>("/api/tags").then((d) => setTags(d.tags));
  }

  useEffect(load, []);

  useEffect(() => {
    onDirtyChange(!!name.trim());
    return () => onDirtyChange(false);
  }, [name, onDirtyChange]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await api("/api/tags", { method: "POST", body: { name: name.trim(), color } });
      setName("");
      load();
    } catch (err) {
      if (err instanceof ApiError && err.body?.error === "name_taken") {
        setError("Ilyen nevű címke már létezik.");
      } else {
        setError("Nem sikerült létrehozni a címkét.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm("Biztosan törlöd ezt a címkét? Minden taskról eltűnik.")) return;
    await api(`/api/tags/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <SettingsCard title="Címkék">
      <form onSubmit={handleSubmit} className="mb-6 max-w-sm space-y-3">
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
            Új címke neve
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={30}
            placeholder="pl. Fejlesztési feladat"
            className="w-full rounded-lg border border-ink-100 bg-ink-50/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:bg-surface focus:ring-2 focus:ring-brand-100"
          />
        </div>
        <div className="flex gap-1.5">
          {TAG_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={c}
              className="h-7 w-7 rounded-full border-2 transition"
              style={{
                backgroundColor: c,
                borderColor: color === c ? "rgb(var(--ink-700))" : "transparent",
              }}
            />
          ))}
        </div>
        {error && <p className="text-sm text-scale-1">{error}</p>}
        <button
          type="submit"
          disabled={submitting || !name.trim()}
          className="rounded-lg bg-night px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600 disabled:opacity-60"
        >
          + Új címke
        </button>
      </form>

      <div className="flex flex-wrap gap-2">
        {tags.length === 0 && <p className="text-sm text-ink-500">Még nincs egy címke sem.</p>}
        {tags.map((t) => (
          <div key={t.id} className="group relative">
            <TagChip tag={t} />
            <button
              onClick={() => handleDelete(t.id)}
              aria-label={`${t.name} törlése`}
              className="absolute -right-1.5 -top-1.5 hidden h-4 w-4 items-center justify-center rounded-full bg-night text-[9px] text-white group-hover:flex"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </SettingsCard>
  );
}

function LinksTab({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { showToast } = useToast();
  const [links, setLinks] = useState<Link[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    linksEnabled: true,
    autoCloseDays: 30,
    customerPrimaryField: "name",
    expenseSplitEnabled: false,
    customerAssigneeEnabled: false,
    customerMilestones: {},
    customerStages: DEFAULT_CUSTOMER_STAGES,
    taskStages: DEFAULT_TASK_STAGES,
  });
  const [loading, setLoading] = useState(true);
  const [togglingVisibility, setTogglingVisibility] = useState(false);

  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [icon, setIcon] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editUrl, setEditUrl] = useState("");
  const [editIcon, setEditIcon] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  const [pendingSave, setPendingSave] = useState<Link | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Link | null>(null);

  useEffect(() => {
    onDirtyChange(!!label.trim() || !!url.trim() || editingId !== null);
    return () => onDirtyChange(false);
  }, [label, url, editingId, onDirtyChange]);

  function load() {
    Promise.all([
      api<{ links: Link[] }>("/api/links"),
      api<AppSettings>("/api/settings"),
    ]).then(([linkData, settingsData]) => {
      setLinks(linkData.links);
      setSettings(settingsData);
      setLoading(false);
    });
  }

  useEffect(load, []);

  async function handleToggleVisibility() {
    setTogglingVisibility(true);
    try {
      const next = await api<AppSettings>("/api/settings", {
        method: "PATCH",
        body: { linksEnabled: !settings.linksEnabled },
      });
      setSettings(next);
      showToast(next.linksEnabled ? "Linkek megjelenítése bekapcsolva" : "Linkek elrejtve a kezdőlapon");
    } catch {
      showToast("Nem sikerült módosítani a beállítást.", "error");
    } finally {
      setTogglingVisibility(false);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!label.trim() || !url.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const data = await api<{ link: Link }>("/api/links", {
        method: "POST",
        body: { label: label.trim(), url: url.trim(), icon: icon.trim() || null },
      });
      setLinks((prev) => [...prev, data.link]);
      setLabel("");
      setUrl("");
      setIcon("");
      showToast("Link hozzáadva");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.body?.details?.fieldErrors?.url?.[0] || "Nem sikerült menteni a linket.");
      } else {
        setError("Nem sikerült menteni a linket.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(l: Link) {
    setEditingId(l.id);
    setEditLabel(l.label);
    setEditUrl(l.url);
    setEditIcon(l.icon || "");
    setEditError(null);
  }

  function requestSaveEdit(l: Link) {
    if (!editLabel.trim() || !editUrl.trim()) return;
    setPendingSave(l);
  }

  async function confirmSaveEdit() {
    if (!pendingSave) return;
    try {
      const data = await api<{ link: Link }>(`/api/links/${pendingSave.id}`, {
        method: "PATCH",
        body: {
          label: editLabel.trim(),
          url: editUrl.trim(),
          icon: editIcon.trim() || null,
        },
      });
      setLinks((prev) => prev.map((l) => (l.id === data.link.id ? data.link : l)));
      setEditingId(null);
      showToast("Link módosítva");
    } catch {
      setEditError("Nem sikerült menteni a módosítást.");
      showToast("Nem sikerült menteni a módosítást.", "error");
    } finally {
      setPendingSave(null);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    try {
      await api(`/api/links/${pendingDelete.id}`, { method: "DELETE" });
      setLinks((prev) => prev.filter((l) => l.id !== pendingDelete.id));
      showToast("Link törölve");
    } catch {
      showToast("Nem sikerült törölni a linket.", "error");
    } finally {
      setPendingDelete(null);
    }
  }

  return (
    <div className="space-y-5">
      <SettingsCard title="Linkek megjelenítése">
        <div className="flex items-center justify-between gap-4">
          <p className="max-w-sm text-sm text-ink-500">
            Ha ki van kapcsolva, a linkek nem jelennek meg a kezdőlapon senkinek - de a lista
            itt megmarad.
          </p>
          <button
            type="button"
            onClick={handleToggleVisibility}
            disabled={togglingVisibility || loading}
            aria-pressed={settings.linksEnabled}
            className="relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-60"
            style={{
              backgroundColor: settings.linksEnabled
                ? "rgb(var(--night))"
                : "rgb(var(--ink-100))",
            }}
          >
            <span
              className="absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all"
              style={{ left: settings.linksEnabled ? "26px" : "4px" }}
            />
          </button>
        </div>
      </SettingsCard>

      <SettingsCard title="Linkek">
        <form onSubmit={handleCreate} className="mb-6 flex flex-wrap items-end gap-2">
          <div className="w-16">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
              Ikon
            </label>
            <IconPicker value={icon || null} onChange={setIcon} />
          </div>
          <div className="min-w-[140px] flex-1">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
              Név
            </label>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={60}
              placeholder="pl. Fotók"
              className="w-full rounded-lg border border-ink-100 bg-ink-50/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:bg-surface focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <div className="min-w-[200px] flex-[2]">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
              Link
            </label>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://…"
              className="w-full rounded-lg border border-ink-100 bg-ink-50/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:bg-surface focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || !label.trim() || !url.trim()}
            className="rounded-lg bg-night px-4 py-2.5 text-sm font-medium text-white transition hover:bg-brand-600 disabled:opacity-60"
          >
            + Új link
          </button>
        </form>
        {error && <p className="mb-4 text-sm text-scale-1">{error}</p>}

        <div className="space-y-2">
          {loading && <p className="text-sm text-ink-500">Betöltés…</p>}
          {!loading && links.length === 0 && (
            <p className="text-sm text-ink-500">Még nincs egy link sem.</p>
          )}
          {links.map((l) =>
            editingId === l.id ? (
              <div
                key={l.id}
                className="flex flex-wrap items-end gap-2 rounded-lg border border-brand-400 bg-brand-100/30 p-2.5"
              >
                <div className="w-14">
                  <IconPicker value={editIcon || null} onChange={setEditIcon} />
                </div>
                <input
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                  maxLength={60}
                  className="min-w-[120px] flex-1 rounded-lg border border-ink-100 bg-surface px-3 py-2 text-sm outline-none focus:border-brand-400"
                />
                <input
                  value={editUrl}
                  onChange={(e) => setEditUrl(e.target.value)}
                  className="min-w-[180px] flex-[2] rounded-lg border border-ink-100 bg-surface px-3 py-2 text-sm outline-none focus:border-brand-400"
                />
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="rounded-lg px-3 py-2 text-xs font-medium text-ink-500 transition hover:text-ink-900"
                >
                  Mégse
                </button>
                <button
                  type="button"
                  onClick={() => requestSaveEdit(l)}
                  disabled={!editLabel.trim() || !editUrl.trim()}
                  className="rounded-lg bg-night px-3.5 py-2 text-xs font-medium text-white transition hover:bg-brand-600 disabled:opacity-60"
                >
                  Mentés
                </button>
                {editError && <p className="w-full text-xs text-scale-1">{editError}</p>}
              </div>
            ) : (
              <div
                key={l.id}
                className="flex items-center gap-3 rounded-lg border border-ink-100 bg-surface px-3.5 py-2.5"
              >
                <LinkIcon name={l.icon} className="shrink-0 text-ink-500" size={18} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink-900">{l.label}</p>
                  <p className="truncate text-xs text-ink-500">{l.url}</p>
                </div>
                <button
                  onClick={() => startEdit(l)}
                  className="shrink-0 text-xs font-medium text-ink-500 transition hover:text-ink-900"
                >
                  Szerkesztés
                </button>
                <button
                  onClick={() => setPendingDelete(l)}
                  className="shrink-0 text-xs font-medium text-ink-500 transition hover:text-scale-1"
                >
                  Törlés
                </button>
              </div>
            )
          )}
        </div>
      </SettingsCard>

      {pendingSave && (
        <ConfirmDialog
          title="Link módosítása"
          message={`Biztosan elmented a(z) "${pendingSave.label}" link módosításait?`}
          confirmLabel="Mentés"
          onConfirm={confirmSaveEdit}
          onCancel={() => setPendingSave(null)}
        />
      )}
      {pendingDelete && (
        <ConfirmDialog
          title="Link törlése"
          message={`Biztosan törlöd a(z) "${pendingDelete.label}" linket? Ez nem vonható vissza.`}
          confirmLabel="Törlés"
          danger
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}

function CustomersSettingsTab({
  onStagesDirtyChange,
  onMilestonesDirtyChange,
}: {
  onStagesDirtyChange: (dirty: boolean) => void;
  onMilestonesDirtyChange: (dirty: boolean) => void;
}) {
  const { showToast } = useToast();
  const [primaryField, setPrimaryField] = useState<AppSettings["customerPrimaryField"]>("name");
  const [assigneeEnabled, setAssigneeEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<AppSettings>("/api/settings").then((d) => {
      setPrimaryField(d.customerPrimaryField);
      setAssigneeEnabled(d.customerAssigneeEnabled);
      setLoading(false);
    });
  }, []);

  async function handleAssigneeToggle() {
    setSaving(true);
    try {
      const next = await api<AppSettings>("/api/settings", {
        method: "PATCH",
        body: { customerAssigneeEnabled: !assigneeEnabled },
      });
      setAssigneeEnabled(next.customerAssigneeEnabled);
      showToast(
        next.customerAssigneeEnabled ? "Ügyfél felelős bekapcsolva" : "Ügyfél felelős kikapcsolva"
      );
    } catch {
      showToast("Nem sikerült módosítani a beállítást.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleSelect(field: AppSettings["customerPrimaryField"]) {
    if (field === primaryField) return;
    setSaving(true);
    try {
      const next = await api<AppSettings>("/api/settings", {
        method: "PATCH",
        body: { customerPrimaryField: field },
      });
      setPrimaryField(next.customerPrimaryField);
      showToast("Beállítás elmentve");
    } catch {
      showToast("Nem sikerült menteni a beállítást.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <SettingsCard title="Ügyfelek megjelenítése">
        <p className="mb-4 max-w-sm text-sm text-ink-500">
          Mi jelenjen meg elöl, kiemelve az ügyfélkártyákon és a részletező panelen: a
          név vagy az üzlet neve.
        </p>
        <div className="grid max-w-xs grid-cols-2 gap-2">
          {(["name", "business"] as const).map((f) => (
            <button
              key={f}
              type="button"
              disabled={loading || saving}
              onClick={() => handleSelect(f)}
              className="rounded-lg border px-3 py-2.5 text-sm font-medium transition disabled:opacity-60"
              style={{
                borderColor: primaryField === f ? "#3a8a74" : "rgb(var(--ink-100))",
                backgroundColor:
                  primaryField === f ? "rgb(var(--brand-100))" : "rgb(var(--ink-50))",
                color: primaryField === f ? "#2f6f5e" : "rgb(var(--ink-700))",
              }}
            >
              {f === "name" ? "Név" : "Üzlet neve"}
            </button>
          ))}
        </div>
      </SettingsCard>
      <SettingsCard title="Felelős">
        <div className="flex items-center justify-between gap-4">
          <p className="max-w-sm text-sm text-ink-500">
            Az ügyfelekhez felelős rendelhető, aki a kártyán is látszik, a táblán pedig
            ember szerint szűrhetsz, ki kivel foglalkozik. Kikapcsolva a már beállított
            felelősök megmaradnak, csak nem látszanak.
          </p>
          <button
            type="button"
            onClick={handleAssigneeToggle}
            disabled={saving || loading}
            aria-pressed={assigneeEnabled}
            aria-label="Ügyfél felelős"
            className="relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-60"
            style={{
              backgroundColor: assigneeEnabled ? "rgb(var(--night))" : "rgb(var(--ink-100))",
            }}
          >
            <span
              className="absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all"
              style={{ left: assigneeEnabled ? "26px" : "4px" }}
            />
          </button>
        </div>
      </SettingsCard>
      <SettingsCard title="Fázisok">
        <p className="mb-4 max-w-md text-sm text-ink-500">
          Az ügyféltábla oszlopai, balról jobbra. A sorrendet a fogantyúval húzva
          módosíthatod. Új ügyfél alapból az első fázisba kerül.
        </p>
        <StagesEditor
          field="customerStages"
          defaults={DEFAULT_CUSTOMER_STAGES}
          notes={{
            potential: "Ebben a fázisban adható meg a Priorizálás pontszám.",
            discussion: "Ebben a fázisban adható meg a Motiváció pontszám.",
          }}
          onDirtyChange={onStagesDirtyChange}
        />
      </SettingsCard>
      <SettingsCard title="Lépések">
        <p className="mb-4 max-w-md text-sm text-ink-500">
          Fázisonkénti teendők, például Kártyák kiadva vagy Designok megvannak. Az ügyfél
          panelén kipipálhatók, a kártyán haladásjelzőként látszanak, a következő lépéssel
          együtt. Üresen hagyva a fázis kártyái változatlanok.
        </p>
        <MilestonesEditor onDirtyChange={onMilestonesDirtyChange} />
      </SettingsCard>
    </div>
  );
}

function ExpensesSettingsTab() {
  const { showToast } = useToast();
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<AppSettings>("/api/settings").then((d) => {
      setEnabled(d.expenseSplitEnabled);
      setLoading(false);
    });
  }, []);

  async function handleToggle() {
    setSaving(true);
    try {
      const next = await api<AppSettings>("/api/settings", {
        method: "PATCH",
        body: { expenseSplitEnabled: !enabled },
      });
      setEnabled(next.expenseSplitEnabled);
      showToast(
        next.expenseSplitEnabled ? "Költségmegosztás bekapcsolva" : "Költségmegosztás kikapcsolva"
      );
    } catch {
      showToast("Nem sikerült módosítani a beállítást.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsCard title="Költségmegosztás">
      <div className="flex items-center justify-between gap-4">
        <p className="max-w-sm text-sm text-ink-500">
          Az elszámolatlan tételeket szétosztja a résztvevők között (alapból mindenki között
          egyenlően, tételenként módosítható), levonja, amit ki-ki már kifizetett, és a
          Költségek oldalon kiírja, ki kinek mennyivel tartozik.
        </p>
        <button
          type="button"
          onClick={handleToggle}
          disabled={saving || loading}
          aria-pressed={enabled}
          aria-label="Költségmegosztás"
          className="relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-60"
          style={{
            backgroundColor: enabled ? "rgb(var(--night))" : "rgb(var(--ink-100))",
          }}
        >
          <span
            className="absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all"
            style={{ left: enabled ? "26px" : "4px" }}
          />
        </button>
      </div>
    </SettingsCard>
  );
}

function TasksSettingsTab({
  onDirtyChange,
  onStagesDirtyChange,
}: {
  onDirtyChange: (dirty: boolean) => void;
  onStagesDirtyChange: (dirty: boolean) => void;
}) {
  const { showToast } = useToast();
  const [autoCloseDays, setAutoCloseDays] = useState<string>("30");
  const [savedDays, setSavedDays] = useState<string>("30");
  const { taskStages } = useStages();
  const doneLabel = taskStages.find((s) => s.key === "done")?.label ?? "Done";
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<AppSettings>("/api/settings").then((d) => {
      setAutoCloseDays(String(d.autoCloseDays));
      setSavedDays(String(d.autoCloseDays));
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    onDirtyChange(!loading && autoCloseDays !== savedDays);
    return () => onDirtyChange(false);
  }, [autoCloseDays, savedDays, loading, onDirtyChange]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const days = Number(autoCloseDays);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      showToast("A napok száma 1 és 365 között lehet.", "error");
      return;
    }
    setSaving(true);
    try {
      const next = await api<AppSettings>("/api/settings", {
        method: "PATCH",
        body: { autoCloseDays: days },
      });
      setAutoCloseDays(String(next.autoCloseDays));
      setSavedDays(String(next.autoCloseDays));
      showToast("Beállítás elmentve");
    } catch {
      showToast("Nem sikerült menteni a beállítást.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <SettingsCard title="Feladatok automatikus lezárása">
        <p className="mb-4 max-w-sm text-sm text-ink-500">
          A(z) "{doneLabel}" fázisban ennyi napig veszteglő feladat automatikusan átkerül a
          Lezárva közé. Onnan bármikor visszahozható.
        </p>
        <form onSubmit={handleSubmit} className="flex items-end gap-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-500">
              Napok száma
            </label>
            <input
              type="number"
              min={1}
              max={365}
              disabled={loading}
              value={autoCloseDays}
              onChange={(e) => setAutoCloseDays(e.target.value)}
              className="w-24 rounded-lg border border-ink-100 bg-ink-50/60 px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:bg-surface focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <button
            type="submit"
            disabled={saving || loading}
            className="rounded-lg bg-night px-4 py-2.5 text-sm font-medium text-white transition hover:bg-brand-600 disabled:opacity-60"
          >
            {saving ? "Mentés…" : "Mentés"}
          </button>
        </form>
      </SettingsCard>
      <SettingsCard title="Fázisok">
        <p className="mb-4 max-w-md text-sm text-ink-500">
          A feladattábla oszlopai, balról jobbra. A sorrendet a fogantyúval húzva
          módosíthatod. A Backlog és a Lezárva külön fül, ezek nem szerkeszthetők.
        </p>
        <StagesEditor
          field="taskStages"
          defaults={DEFAULT_TASK_STAGES}
          lockedKeys={["done"]}
          notes={{ done: "Az automatikus lezárás ezt a fázist figyeli, ezért nem törölhető." }}
          onDirtyChange={onStagesDirtyChange}
        />
      </SettingsCard>
    </div>
  );
}

type Tab =
  | "profil"
  | "jelszo"
  | "cimkek"
  | "linkek"
  | "ugyfelek"
  | "feladatok"
  | "koltsegek"
  | "felhasznalok"
  // dirty-tracking keys only (no sidebar entry)
  | "ugyfel-allapotok"
  | "ugyfel-lepesek"
  | "feladat-allapotok";

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("profil");
  const [confirmClose, setConfirmClose] = useState(false);
  const dirtyTabsRef = useRef<Set<Tab>>(new Set());
  const isSuperAdmin = user?.role === "superadmin";

  const setTabDirty = useCallback((key: Tab, dirty: boolean) => {
    if (dirty) dirtyTabsRef.current.add(key);
    else dirtyTabsRef.current.delete(key);
  }, []);

  const requestClose = useCallback(() => {
    if (dirtyTabsRef.current.size > 0) {
      setConfirmClose(true);
    } else {
      onClose();
    }
  }, [onClose]);

  useEscapeToClose(requestClose);
  const cardRef = useRef<HTMLDivElement>(null);
  useClickOutside(cardRef, requestClose);

  const tabs: { key: Tab; label: string; icon: SettingsIconName }[] = [
    { key: "profil", label: "Profil", icon: "user" },
    { key: "jelszo", label: "Jelszó", icon: "lock" },
    { key: "cimkek", label: "Címkék", icon: "tag" },
    { key: "linkek", label: "Linkek", icon: "link-2" },
    { key: "ugyfelek", label: "Ügyfelek", icon: "briefcase" },
    { key: "feladatok", label: "Feladatok", icon: "check-square" },
    { key: "koltsegek", label: "Költségek", icon: "credit-card" },
    ...(isSuperAdmin
      ? [{ key: "felhasznalok" as Tab, label: "Felhasználók", icon: "users" as const }]
      : []),
  ];

  return (
    <>
      <div className="fixed inset-0 z-40 bg-night/25 animate-fade-in" />
      <div className="fixed inset-0 z-50 flex items-center justify-center px-3 py-6 sm:px-6">
        <div
          ref={cardRef}
          className="flex h-full w-full max-w-5xl animate-rise-in flex-col overflow-hidden rounded-2xl border border-ink-100 bg-ink-50 shadow-panel"
        >
          <div className="flex items-center justify-between border-b border-ink-100 bg-surface px-5 py-4">
            <h1 className="font-display text-xl font-medium text-ink-950">Beállítások</h1>
            <button
              onClick={requestClose}
              className="rounded-full p-1.5 text-ink-500 transition hover:bg-ink-100 hover:text-ink-900"
              aria-label="Bezárás"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path
                  d="M6 6l12 12M18 6L6 18"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>

          <div className="flex min-h-0 flex-1">
            {/* Icon-only rail on phones, icon + label list from sm up. */}
            <nav
              aria-label="Beállítások"
              className="flex w-14 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-ink-100 bg-surface p-2 sm:w-56 sm:p-3"
            >
              {tabs.map((t) => {
                const active = tab === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTab(t.key)}
                    aria-current={active ? "page" : undefined}
                    title={t.label}
                    className="flex items-center justify-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition hover:bg-ink-50 sm:justify-start"
                    style={{
                      backgroundColor: active ? "rgb(var(--brand-100))" : undefined,
                      color: active ? "rgb(var(--ink-950))" : "rgb(var(--ink-500))",
                    }}
                  >
                    <SettingsIcon
                      name={t.icon}
                      size={17}
                      className={active ? "shrink-0 text-brand-600" : "shrink-0"}
                    />
                    <span className="hidden truncate sm:inline">{t.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="min-w-0 flex-1 overflow-y-auto px-3 py-5 sm:px-5 sm:py-6">
              {tab === "profil" && (
                <ProfileTab onDirtyChange={(d) => setTabDirty("profil", d)} />
              )}
              {tab === "jelszo" && (
                <PasswordTab onDirtyChange={(d) => setTabDirty("jelszo", d)} />
              )}
              {tab === "cimkek" && <TagsTab onDirtyChange={(d) => setTabDirty("cimkek", d)} />}
              {tab === "linkek" && <LinksTab onDirtyChange={(d) => setTabDirty("linkek", d)} />}
              {tab === "ugyfelek" && (
                <CustomersSettingsTab
                  onStagesDirtyChange={(d) => setTabDirty("ugyfel-allapotok", d)}
                  onMilestonesDirtyChange={(d) => setTabDirty("ugyfel-lepesek", d)}
                />
              )}
              {tab === "feladatok" && (
                <TasksSettingsTab
                  onDirtyChange={(d) => setTabDirty("feladatok", d)}
                  onStagesDirtyChange={(d) => setTabDirty("feladat-allapotok", d)}
                />
              )}
              {tab === "koltsegek" && <ExpensesSettingsTab />}
              {tab === "felhasznalok" && isSuperAdmin && (
                <div>
                  <h2 className="mb-4 font-display text-lg font-medium text-ink-950">
                    Felhasználók
                  </h2>
                  <UsersManagement />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {confirmClose && (
        <ConfirmDialog
          title="Bezárás mentés nélkül?"
          message="Vannak el nem mentett módosításaid ebben az ablakban. Ha bezárod, ezek elvesznek."
          confirmLabel="Bezárás mentés nélkül"
          danger
          onConfirm={() => {
            setConfirmClose(false);
            dirtyTabsRef.current.clear();
            onClose();
          }}
          onCancel={() => setConfirmClose(false)}
        />
      )}
    </>
  );
}
