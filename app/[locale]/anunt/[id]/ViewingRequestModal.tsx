"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { bucharestISODate, VIEWING_SCHEDULE_HORIZON_DAYS } from "@/lib/viewingSchedule";
import { inputBase, labelBase, type ListingOfferActionMessage } from "./listingModalShared";

export const VIEWING_SLOT_VALUES = ["today", "tomorrow", "this_week"] as const;
export type ViewingSlotValue = (typeof VIEWING_SLOT_VALUES)[number];

type ViewingRequestModalProps = {
  title: string;
  name: string;
  phone: string;
  slot: ViewingSlotValue | "";
  message: string;
  consent: boolean;
  success: boolean;
  submitting: boolean;
  actionMessage: ListingOfferActionMessage;
  onNameChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onSlotChange: (value: ViewingSlotValue) => void;
  onMessageChange: (value: string) => void;
  onConsentChange: (value: boolean) => void;
  onSubmit: () => void;
  onClose: () => void;
  onSuccessClose: () => void;
  /** Exact day and time for the schedule-viewing button. Omitted on the classic form. */
  showExactSchedule?: boolean;
  exactDate?: string;
  exactTime?: string;
  onExactDateChange?: (value: string) => void;
  onExactTimeChange?: (value: string) => void;
  reference?: string | null;
};

export default function ViewingRequestModal({
  title,
  name,
  phone,
  slot,
  message,
  consent,
  success,
  submitting,
  actionMessage,
  onNameChange,
  onPhoneChange,
  onSlotChange,
  onMessageChange,
  onConsentChange,
  onSubmit,
  onClose,
  onSuccessClose,
  showExactSchedule = false,
  exactDate = "",
  exactTime = "",
  onExactDateChange,
  onExactTimeChange,
  reference = null,
}: ViewingRequestModalProps) {
  const t = useTranslations("ListingDetail");
  const nameRef = useRef<HTMLInputElement | null>(null);
  const canSubmit = Boolean(
    name.trim() && phone.trim() && consent && (showExactSchedule ? slot || exactDate : slot),
  );
  const minDate = showExactSchedule ? bucharestISODate() : undefined;
  const maxDate = showExactSchedule
    ? bucharestISODate(new Date(), VIEWING_SCHEDULE_HORIZON_DAYS)
    : undefined;

  useEffect(() => {
    if (!success) nameRef.current?.focus();
  }, [success]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div
        role="presentation"
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="viewing-modal-title"
        className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[2rem] border-[3px] border-black bg-white p-8 shadow-[14px_14px_0_0_#FFD100] md:p-10"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t("modals.closeDialog")}
          className="absolute right-5 top-5 rounded-xl border-[3px] border-black px-3 py-1.5 text-[10px] font-black uppercase transition hover:bg-black hover:text-[#FFD100] md:right-6 md:top-6"
        >
          {t("modals.close")}
        </button>

        <div className="space-y-6 pt-4">
          <h3 id="viewing-modal-title" className="text-2xl font-black uppercase italic tracking-tighter md:text-3xl">
            {t("modals.viewing.title")}{" "}
            <span className="rounded-md bg-[#FFD100] px-1.5 text-black">{t("modals.viewing.titleHighlight")}</span>
          </h3>
          <p className="text-sm font-medium leading-relaxed text-neutral-700">
            {t("modals.viewing.intro", { title })}
          </p>

          {success ? (
            <div className="rounded-2xl border-[3px] border-black bg-[#FFD100] p-6 text-center shadow-[4px_4px_0_0_#000]">
              <p className="mb-2 text-xl font-black uppercase italic text-black">
                {t("modals.viewing.successTitle")}
              </p>
              <p className="text-[11px] font-bold uppercase leading-relaxed tracking-wide text-neutral-900">
                {t("modals.viewing.successBody")}
              </p>
              {reference ? (
                <div className="mt-4">
                  <p className="text-[11px] font-black uppercase tracking-widest text-black">
                    {t("modals.viewing.successRefLabel")}
                  </p>
                  <p className="text-2xl font-black tracking-[0.18em] text-black">{reference}</p>
                </div>
              ) : null}
              <button
                type="button"
                onClick={onSuccessClose}
                className="mt-6 w-full rounded-xl border-[3px] border-black bg-black py-4 text-[10px] font-black uppercase tracking-widest text-[#FFD100] transition hover:bg-neutral-900"
              >
                {t("modals.close")}
              </button>
            </div>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                onSubmit();
              }}
            >
              {actionMessage ? (
                <div
                  role="alert"
                  className="rounded-xl border-2 border-red-700 bg-red-100 px-4 py-3 text-sm font-bold text-red-900"
                >
                  {actionMessage.text}
                </div>
              ) : null}
              <div className="space-y-2">
                <label className={labelBase} htmlFor="viewing-name">
                  {t("modals.viewing.nameLabel")}
                </label>
                <input
                  ref={nameRef}
                  id="viewing-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => onNameChange(event.target.value)}
                  placeholder={t("modals.viewing.namePlaceholder")}
                  className={inputBase}
                  required
                  maxLength={80}
                />
              </div>
              <div className="space-y-2">
                <label className={labelBase} htmlFor="viewing-phone">
                  {t("modals.viewing.phoneLabel")}
                </label>
                <input
                  id="viewing-phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(event) => onPhoneChange(event.target.value)}
                  placeholder={t("modals.viewing.phonePlaceholder")}
                  className={inputBase}
                  required
                />
              </div>
              {showExactSchedule ? (
                <>
                  <p className="text-xs font-semibold leading-relaxed text-neutral-600">
                    {t("modals.viewing.exactHint")}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <label className={labelBase} htmlFor="viewing-date">
                        {t("modals.viewing.dateLabel")}
                      </label>
                      <input
                        id="viewing-date"
                        type="date"
                        value={exactDate}
                        min={minDate}
                        max={maxDate}
                        onChange={(event) => onExactDateChange?.(event.target.value)}
                        className={inputBase}
                      />
                    </div>
                    <div className="space-y-2">
                      <label className={labelBase} htmlFor="viewing-time">
                        {t("modals.viewing.timeLabel")}
                      </label>
                      <input
                        id="viewing-time"
                        type="time"
                        value={exactTime}
                        onChange={(event) => onExactTimeChange?.(event.target.value)}
                        className={inputBase}
                      />
                    </div>
                  </div>
                </>
              ) : null}
              <fieldset className="space-y-2">
                <legend className={labelBase}>{t("modals.viewing.slotLabel")}</legend>
                <div className="space-y-2">
                  {VIEWING_SLOT_VALUES.map((value) => (
                    <label
                      key={value}
                      className="flex items-center gap-3 rounded-xl border-2 border-black/10 bg-[#FDFCF8] px-3 py-2 text-sm font-semibold text-neutral-800"
                    >
                      <input
                        type="radio"
                        name="preferred-slot"
                        value={value}
                        checked={slot === value}
                        onChange={() => onSlotChange(value)}
                        className="h-4 w-4 accent-black"
                        required={!showExactSchedule || !exactDate}
                      />
                      {t(`modals.viewing.slots.${value}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="space-y-2">
                <label className={labelBase} htmlFor="viewing-message">
                  {t("modals.viewing.messageLabel")}
                </label>
                <textarea
                  id="viewing-message"
                  value={message}
                  onChange={(event) => onMessageChange(event.target.value)}
                  placeholder={t("modals.viewing.messagePlaceholder")}
                  rows={3}
                  maxLength={2000}
                  className={`${inputBase} resize-none font-medium normal-case`}
                />
              </div>
              <label className="flex items-start gap-3 text-xs font-semibold leading-relaxed text-neutral-700">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => onConsentChange(event.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 accent-black"
                />
                <span>{t("modals.inquiry.consent")}</span>
              </label>
              <button
                type="submit"
                disabled={submitting || !canSubmit}
                className="w-full rounded-2xl border-[3px] border-black bg-black py-5 font-black uppercase tracking-widest text-[#FFD100] shadow-[4px_4px_0_0_#000] transition hover:bg-neutral-900 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? t("modals.viewing.submitting") : t("modals.viewing.submit")}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
