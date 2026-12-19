import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { authApi } from "@/api";
import { useAuthStore } from "@/store/authStore";
import { useToast } from "@/hooks/useToast";
import { useUserSettings } from "@/hooks/useUserSettings";
import { ALL_SPEECH_LANGS, serializeSettings, type LangCode } from "@/lib/userSettings";
import { Button } from "@/components/Button";
import { getAvatarUrl } from "@/utils";
import { useTranslation } from "react-i18next";

type ProfileTab = "account" | "settings";

function AvatarPlaceholder({ name }: { name: string }) {
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <div className="w-24 h-24 rounded-full bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center text-2xl font-bold text-indigo-600 dark:text-indigo-400 select-none">
      {initials || "?"}
    </div>
  );
}

// ── Avatar picker modal ──────────────────────────────────────────────────────
interface AvatarPickerProps {
  currentUrl: string;
  onSelect: (file: File | null, url: string) => void;
  onClose: () => void;
}

function AvatarPicker({ currentUrl, onSelect, onClose }: AvatarPickerProps) {
  const { t } = useTranslation();
  const [preview, setPreview] = useState<string>(currentUrl);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setPreview(URL.createObjectURL(file));
  }

  function handleClear() {
    setSelectedFile(null);
    setPreview("");
  }

  function handleSelect() {
    onSelect(selectedFile, preview);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-sm mx-4 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">
            {t("profile.avatar_picker_title")}
          </h3>
          <button
            onClick={onClose}
            className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 text-xl leading-none">
            ×
          </button>
        </div>

        <div className="flex justify-center mb-4">
          {preview ? (
            <img
              src={preview}
              alt="preview"
              className="w-24 h-24 rounded-full object-cover border-2 border-indigo-200 dark:border-indigo-700"
            />
          ) : (
            <div className="w-24 h-24 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-400 dark:text-gray-500 text-sm">
              {t("profile.avatar_no_image")}
            </div>
          )}
        </div>

        <label className="block mb-4">
          <span className="sr-only">Choose image</span>
          <input
            type="file"
            accept="image/*"
            onChange={handleFile}
            className="block w-full text-sm text-gray-500 dark:text-gray-400 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border file:border-gray-300 dark:file:border-gray-600 file:text-sm file:bg-white dark:file:bg-gray-700 file:text-gray-700 dark:file:text-gray-300 hover:file:bg-gray-50 dark:hover:file:bg-gray-600 cursor-pointer"
          />
        </label>

        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={handleClear}>
            {t("profile.avatar_clear")}
          </Button>
          <Button size="sm" onClick={handleSelect} className="flex-1">
            {t("profile.avatar_use_photo")}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────

export function ProfilePage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { user, setUser, logout, isDemo } = useAuthStore();
  const { settings, speechLangs, flashcardsSettings } = useUserSettings();
  const { t } = useTranslation();

  const [activeTab, setActiveTab] = useState<ProfileTab>("account");

  // Account tab state
  const [name, setName] = useState(user?.name ?? "");
  const [email] = useState(user?.email ?? "");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string>("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Settings tab state
  const [selectedLangs, setSelectedLangs] = useState<LangCode[]>(speechLangs);
  const [onboarded, setOnboarded] = useState(flashcardsSettings.onboarded ?? false);

  // API token state
  const [localApiToken, setLocalApiToken] = useState<string | null>(user?.api_token ?? null);
  const [showToken, setShowToken] = useState(false);
  const [tokenCopied, setTokenCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [regenConfirm, setRegenConfirm] = useState(false);
  const [regenError, setRegenError] = useState<string | null>(null);
  const [showApiHelp, setShowApiHelp] = useState(false);

  useEffect(() => {
    setSelectedLangs(speechLangs);
  }, [JSON.stringify(speechLangs)]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setOnboarded(flashcardsSettings.onboarded ?? false);
  }, [flashcardsSettings.onboarded]);

  useEffect(() => {
    if (user) setName(user.name);
  }, [user]);

  // Lazy-load api_token if missing
  useEffect(() => {
    if (!user?.api_token) {
      authApi.getMe().then((fresh) => {
        setUser(fresh);
        setLocalApiToken(fresh.api_token ?? null);
      }).catch(() => {});
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const avatarUrl = avatarPreview || getAvatarUrl(user?.img, user?.id);

  function handleAvatarSelect(file: File | null, url: string) {
    setAvatarFile(file);
    setAvatarPreview(url);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();

    if (selectedLangs.length === 0) {
      toast.error(t("profile.speech_langs_min_error"));
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      if (avatarFile) fd.append("file", avatarFile);
      fd.append("data[name]", name);
      fd.append("data[email]", email);
      fd.append("data[img]", avatarPreview && !avatarFile ? avatarPreview : (user?.img ?? ""));
      fd.append("data[id]", String(user?.id ?? ""));
      fd.append(
        "data[settings]",
        serializeSettings({
          ...settings,
          speechLangs: selectedLangs,
          flashcards: { ...settings.flashcards, onboarded },
        }),
      );

      let updated = await authApi.updateProfile(fd);
      if (!updated?.id) updated = await authApi.getMe();
      localStorage.setItem("fm_onboarded", String(onboarded));
      setUser(updated);
      setAvatarFile(null);
      setAvatarPreview(getAvatarUrl(updated.img, updated.id));
      toast.success(t("profile.toast_saved"));
    } catch {
      toast.error(t("profile.toast_save_error"));
    } finally {
      setSaving(false);
    }
  }

  function toggleLang(code: LangCode) {
    setSelectedLangs((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  }

  function handleLogout() {
    logout();
    navigate("/", { replace: true });
  }

  async function handleCopyToken() {
    if (!localApiToken) return;
    await navigator.clipboard.writeText(localApiToken);
    setTokenCopied(true);
    setTimeout(() => setTokenCopied(false), 2000);
  }

  async function handleRegenerateToken() {
    setRegenerating(true);
    setRegenError(null);
    try {
      const newToken = await authApi.regenerateApiToken();
      setLocalApiToken(newToken);
      setUser({ ...user!, api_token: newToken });
      setRegenConfirm(false);
      setShowToken(false);
    } catch {
      setRegenError(t("profile.api_token_regen_error"));
    } finally {
      setRegenerating(false);
    }
  }

  if (!user) return null;

  const inputClass =
    "w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-400";

  const tabs: { id: ProfileTab; label: string }[] = [
    { id: "account", label: t("profile.tab_account") },
    { id: "settings", label: t("profile.tab_settings") },
  ];

  return (
    <div className="max-w-lg m-auto">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">{t("profile.title")}</h1>

      {/* Tab switcher */}
      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-xl p-1 mb-6">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={[
              "flex-1 py-1.5 px-4 rounded-lg text-sm font-medium transition-colors",
              activeTab === tab.id
                ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 shadow-sm"
                : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200",
            ].join(" ")}>
            {tab.label}
          </button>
        ))}
      </div>

      <form id="profile-form" onSubmit={handleSave} className="flex flex-col gap-6 pb-32">

        {/* ── Account tab ──────────────────────────────────────────────── */}
        {activeTab === "account" && (
          <>
            {/* Avatar */}
            <div className="flex flex-col items-center gap-3">
              <div className="relative cursor-pointer group" onClick={() => setPickerOpen(true)}>
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="avatar"
                    className="w-24 h-24 rounded-full object-cover border-2 border-gray-200 dark:border-gray-600 group-hover:border-indigo-400 transition-colors"
                  />
                ) : (
                  <AvatarPlaceholder name={name || user.name} />
                )}
                <div className="absolute inset-0 rounded-full bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                  <span className="text-white text-xs font-medium">{t("profile.avatar_change")}</span>
                </div>
              </div>
            </div>

            {/* Name & Email */}
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 flex flex-col gap-4">
              <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">{t("profile.subtitle")}</h2>

              <div>
                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">{t("profile.name_label")}</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder={t("profile.name_placeholder")}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">{t("profile.email_label")}</label>
                <div className={`text-slate-300 dark:text-slate-600 ${inputClass}`}>{email}</div>
              </div>
            </div>

            {/* Logout */}
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5">
              {!isDemo ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-2 text-sm font-medium text-red-500 hover:text-red-600 dark:hover:text-red-400 transition-colors">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                  {t("profile.logout_btn")}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                  {t("nav.logout")}
                </button>
              )}
            </div>
          </>
        )}

        {/* ── Settings tab ─────────────────────────────────────────────── */}
        {activeTab === "settings" && (
          <>
            {/* Speech languages */}
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 flex flex-col gap-4">
              <div>
                <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                  {t("profile.speech_langs_title")}
                </h2>
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{t("profile.speech_langs_desc")}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {ALL_SPEECH_LANGS.map(({ code, label, name: langName }) => {
                  const active = selectedLangs.includes(code);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleLang(code)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm transition-colors ${
                        active
                          ? "bg-indigo-50 dark:bg-indigo-900/30 border-indigo-300 dark:border-indigo-600 text-indigo-700 dark:text-indigo-300"
                          : "border-gray-200 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-500"
                      }`}>
                      <span className="font-semibold text-xs">{label}</span>
                      <span className="text-xs opacity-70">{langName}</span>
                      {active && <span className="text-indigo-400 dark:text-indigo-300 text-xs leading-none">✓</span>}
                    </button>
                  );
                })}
              </div>
              {selectedLangs.length === 0 && (
                <p className="text-xs text-red-400">{t("profile.speech_langs_min_error")}</p>
              )}
            </div>

            {/* Onboarding */}
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5">
              <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
                {t("profile.onboarding_section_title")}
              </h2>
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <p className="text-sm text-gray-700 dark:text-gray-200">{t("profile.onboarding_completed")}</p>
                  <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{t("profile.onboarding_desc")}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={onboarded}
                  onClick={() => setOnboarded((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    onboarded ? "bg-indigo-500" : "bg-gray-200 dark:bg-gray-600"
                  }`}>
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      onboarded ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </label>
            </div>

            {/* API Token */}
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 flex flex-col gap-4">
              <div>
                <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                  {t("profile.api_token_title")}
                </h2>
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{t("profile.api_token_desc")}</p>
              </div>

              {localApiToken ? (
                <div className="flex items-center gap-2">
                  <input
                    type={showToken ? "text" : "password"}
                    value={localApiToken}
                    readOnly
                    className="flex-1 font-mono text-xs border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-gray-50 dark:bg-gray-900 text-gray-700 dark:text-gray-300 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((v) => !v)}
                    className="shrink-0 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                    {showToken ? t("profile.api_token_hide") : t("profile.api_token_show")}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyToken}
                    className="shrink-0 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                    {tokenCopied ? t("profile.api_token_copied") : t("profile.api_token_copy")}
                  </button>
                </div>
              ) : (
                <p className="text-xs text-gray-400 dark:text-gray-500">{t("profile.api_token_loading")}</p>
              )}

              <div className="flex items-center gap-3">
                {regenConfirm ? (
                  <>
                    <span className="text-xs text-gray-500 dark:text-gray-400">{t("profile.api_token_regen_confirm")}</span>
                    <button
                      type="button"
                      onClick={handleRegenerateToken}
                      disabled={regenerating}
                      className="px-3 py-1.5 rounded-lg bg-red-500 text-white text-xs font-medium hover:bg-red-600 transition-colors disabled:opacity-50">
                      {regenerating ? "..." : t("profile.api_token_yes")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegenConfirm(false)}
                      className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                      {t("profile.api_token_no")}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRegenConfirm(true)}
                    className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                    {t("profile.api_token_regen")}
                  </button>
                )}
                {regenError && <p className="text-xs text-red-500 dark:text-red-400">{regenError}</p>}
              </div>

              {/* Collapsible "How to use" */}
              <div className="border-t border-gray-100 dark:border-gray-700 pt-3">
                <button
                  type="button"
                  onClick={() => setShowApiHelp((v) => !v)}
                  className="flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 transition-colors">
                  <svg
                    className={`w-3 h-3 transition-transform ${showApiHelp ? "rotate-90" : ""}`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                  {showApiHelp ? t("profile.api_help_hide") : t("profile.api_help_show")}
                </button>

                {showApiHelp && (
                  <div className="mt-3 flex flex-col gap-3">
                    <p className="text-xs text-gray-500 dark:text-gray-400">{t("profile.api_help_desc")}</p>
                    <pre className="bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg p-3 text-xs font-mono text-gray-700 dark:text-gray-300 overflow-x-auto whitespace-pre">{`POST https://api.learnypie.com/collections/api/cards
Authorization: Bearer YOUR_TOKEN
Content-Type: application/json

{
  "collectionName": "My Deck",
  "cards": [
    {
      "question": "What does 'run' mean?",
      "answer": "бежать / бегти",
      "note": "irregular verb, past: ran"
    }
  ]
}`}</pre>
                    <div className="text-xs text-gray-500 dark:text-gray-400 flex flex-col gap-1">
                      <p>
                        <span className="font-medium text-gray-700 dark:text-gray-300">question</span> —{" "}
                        {t("profile.api_help_field_question")}
                      </p>
                      <p>
                        <span className="font-medium text-gray-700 dark:text-gray-300">answer</span> —{" "}
                        {t("profile.api_help_field_answer")}
                      </p>
                      <p>
                        <span className="font-medium text-gray-700 dark:text-gray-300">note</span> —{" "}
                        {t("profile.api_help_field_note")}
                      </p>
                      <p>
                        <span className="font-medium text-gray-700 dark:text-gray-300">collectionName</span> —{" "}
                        {t("profile.api_help_field_collection")}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* Desktop save button */}
        <Button type="submit" loading={saving} className="hidden sm:flex">
          {t("profile.save_btn")}
        </Button>
      </form>

      {/* Mobile save button — fixed above bottom nav */}
      <div
        className="sm:hidden fixed bottom-[50px] left-0 right-0 z-20 px-4 py-2 bg-white/95 dark:bg-gray-900/95 border-t border-gray-200 dark:border-gray-700 backdrop-blur-sm"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}>
        <Button type="submit" form="profile-form" loading={saving} className="w-full">
          {t("profile.save_btn")}
        </Button>
      </div>

      {pickerOpen && (
        <AvatarPicker currentUrl={avatarUrl} onSelect={handleAvatarSelect} onClose={() => setPickerOpen(false)} />
      )}
    </div>
  );
}
