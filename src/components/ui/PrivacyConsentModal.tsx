import { ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAppStore } from "@/store/useAppStore";

export function PrivacyConsentModal() {
  const { t } = useTranslation();
  const { user, privacyAccepted, acceptPrivacy } = useAppStore();

  if (!user || user.role === "guest" || privacyAccepted) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dpdp-title"
    >
      <div className="w-full max-w-md rounded-lg border border-outline-variant bg-surface-container p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary-container text-on-primary-container">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 id="dpdp-title" className="text-base font-semibold text-on-surface">
            {t("privacy.title")}
          </h2>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-on-surface-variant">{t("privacy.body")}</p>

        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-on-surface-variant">
          <li>Data minimization &amp; purpose limitation (DPDP Act, 2023)</li>
          <li>Identifiers masked in system logs</li>
          <li>View, correct, or raise grievances anytime in Settings</li>
        </ul>

        <button
          type="button"
          onClick={acceptPrivacy}
          className="mt-6 w-full rounded-md bg-primary-container px-4 py-2.5 text-sm font-semibold text-on-primary-container hover:opacity-90"
        >
          {t("privacy.accept")}
        </button>
      </div>
    </div>
  );
}
