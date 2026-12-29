"use client";

import { useEffect } from "react";
import { useConsent } from "./ConsentProvider";
import {
  attachWhatsAppClickListener,
  detachWhatsAppClickListener,
  disableAmplitude,
  initAmplitudeAfterConsent,
  readAmplitudeApiKey,
} from "@/lib/amplitude";

export default function AmplitudeConsentGate() {
  const { preferences } = useConsent();

  useEffect(() => {
    const analyticsGranted = preferences?.analytics === true;
    if (!analyticsGranted) {
      detachWhatsAppClickListener();
      disableAmplitude();
      return;
    }

    attachWhatsAppClickListener();
    if (!readAmplitudeApiKey()) {
      return;
    }
    void initAmplitudeAfterConsent();
  }, [preferences?.analytics]);

  return null;
}
