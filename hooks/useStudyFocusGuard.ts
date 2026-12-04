"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TeacherEmotion } from "@/types";

export const TAB_SWITCH_URDU =
  "براہ کرم ڈسکشن کے دوران کوئی دوسری چیز یا ٹیب اوپن نہ کریں، اسی ٹاپک پر فوکس کریں۔";
export const TAB_SWITCH_ROMAN =
  "Kindly discussion ke dauran koi doosri cheez ya tab open na karein, is topic par focus karein.";

export const SILENCE_CHECKIN_URDU =
  "لگتا ہے آپ سوچ رہے ہیں، کیا آپ کو کوئی مسئلہ یا سوال ہے؟ بلا جھجھک پوچھ لیں، میں مدد کے لیے ہوں۔";
export const SILENCE_CHECKIN_ROMAN =
  "Lagta hai aap soch rahe hain — kya aapko koi issue ya sawal hai? Bila jhijhak pooch lein, main madad ke liye hoon.";

export interface FocusGuardAlert {
  type: "tab_switch" | "silence";
  urdu: string;
  roman: string;
  timestamp: number;
}

interface UseStudyFocusGuardOptions {
  isActive: boolean;
  isBusy: boolean;
  isTeacherSpeaking: boolean;
  turnKey: string | number;
  speakAlert: (text: string, emotion: TeacherEmotion) => Promise<void> | void;
  prefetchAlert: (text: string, emotion: TeacherEmotion) => void;
  onBeforeAlertSpeak?: () => void;
}

const TAB_COOLDOWN_MS = 15_000;
const SILENCE_TIMEOUT_MS = 15_000;

export function useStudyFocusGuard({
  isActive,
  isBusy,
  isTeacherSpeaking,
  turnKey,
  speakAlert,
  prefetchAlert,
  onBeforeAlertSpeak,
}: UseStudyFocusGuardOptions) {
  const [guardEnabled, setGuardEnabled] = useState(true);
  const [activeAlert, setActiveAlert] = useState<FocusGuardAlert | null>(null);
  const [activityTick, setActivityTick] = useState(0);

  const lastTabWarnAtRef = useRef<number>(0);
  const pendingTabVoiceRef = useRef<boolean>(false);
  const silenceTriggeredForTurnRef = useRef<boolean>(false);
  const prefetchedRef = useRef<boolean>(false);

  const speakAlertRef = useRef(speakAlert);
  const prefetchAlertRef = useRef(prefetchAlert);
  const onBeforeAlertSpeakRef = useRef(onBeforeAlertSpeak);
  speakAlertRef.current = speakAlert;
  prefetchAlertRef.current = prefetchAlert;
  onBeforeAlertSpeakRef.current = onBeforeAlertSpeak;

  useEffect(() => {
    silenceTriggeredForTurnRef.current = false;
  }, [turnKey]);

  useEffect(() => {
    if (isActive && guardEnabled && !prefetchedRef.current) {
      prefetchedRef.current = true;
      prefetchAlertRef.current(TAB_SWITCH_URDU, "encouraging");
      prefetchAlertRef.current(SILENCE_CHECKIN_URDU, "empathetic");
    }
  }, [guardEnabled, isActive]);

  const dismissAlert = useCallback(() => {
    setActiveAlert(null);
  }, []);

  const reportActivity = useCallback(() => {
    setActivityTick((prev) => prev + 1);
  }, []);

  const toggleGuard = useCallback(() => {
    setGuardEnabled((prev) => {
      const next = !prev;
      if (!next) {
        setActiveAlert(null);
        pendingTabVoiceRef.current = false;
      }
      return next;
    });
  }, []);

  const triggerTabWarning = useCallback(() => {
    const now = Date.now();
    if (now - lastTabWarnAtRef.current < TAB_COOLDOWN_MS) {
      return;
    }
    lastTabWarnAtRef.current = now;
    setActiveAlert({
      type: "tab_switch",
      urdu: TAB_SWITCH_URDU,
      roman: TAB_SWITCH_ROMAN,
      timestamp: now,
    });

    if (typeof document !== "undefined" && document.hidden) {
      pendingTabVoiceRef.current = true;
      return;
    }

    onBeforeAlertSpeakRef.current?.();
    void speakAlertRef.current(TAB_SWITCH_URDU, "encouraging");
  }, []);

  useEffect(() => {
    if (!isActive || !guardEnabled) {
      return;
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerTabWarning();
      } else if (pendingTabVoiceRef.current) {
        pendingTabVoiceRef.current = false;
        onBeforeAlertSpeakRef.current?.();
        void speakAlertRef.current(TAB_SWITCH_URDU, "encouraging");
      }
    };

    const handleBlur = () => {
      triggerTabWarning();
    };

    const handleFocus = () => {
      if (pendingTabVoiceRef.current && !document.hidden) {
        pendingTabVoiceRef.current = false;
        onBeforeAlertSpeakRef.current?.();
        void speakAlertRef.current(TAB_SWITCH_URDU, "encouraging");
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("focus", handleFocus);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("focus", handleFocus);
    };
  }, [guardEnabled, isActive, triggerTabWarning]);

  useEffect(() => {
    if (
      !isActive ||
      !guardEnabled ||
      isBusy ||
      isTeacherSpeaking ||
      silenceTriggeredForTurnRef.current
    ) {
      return;
    }

    const timer = setTimeout(() => {
      if (silenceTriggeredForTurnRef.current) {
        return;
      }
      silenceTriggeredForTurnRef.current = true;
      setActiveAlert({
        type: "silence",
        urdu: SILENCE_CHECKIN_URDU,
        roman: SILENCE_CHECKIN_ROMAN,
        timestamp: Date.now(),
      });
      onBeforeAlertSpeakRef.current?.();
      void speakAlertRef.current(SILENCE_CHECKIN_URDU, "empathetic");
    }, SILENCE_TIMEOUT_MS);

    return () => clearTimeout(timer);
  }, [activityTick, guardEnabled, isActive, isBusy, isTeacherSpeaking, turnKey]);

  return {
    guardEnabled,
    toggleGuard,
    activeAlert,
    dismissAlert,
    reportActivity,
  };
}
