"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAccessibility } from "@/components/AccessibilityProvider";
import { audioController } from "@/lib/audioController";
import type { TeacherEmotion } from "@/types";

export const TAB_SWITCH_URDU =
  "آپ نے ٹیب چینج کیا ہے، کیا آپ کو اس ٹاپک میں کوئی کنفیوژن ہے؟ مجھ سے پوچھ لیں، میں سمجھا دوں گا۔";
export const TAB_SWITCH_ROMAN =
  "Aap ne tab change kiya hai — kya aapko koi confusion hai? Mujhse pooch lein, main samjha dunga.";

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
  speakAlert?: (text: string, emotion: TeacherEmotion) => Promise<void> | void;
  prefetchAlert?: (text: string, emotion: TeacherEmotion) => void;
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
  const { focusGuardEnabled, toggleFocusGuard } = useAccessibility();
  const [activeAlert, setActiveAlert] = useState<FocusGuardAlert | null>(null);
  const [activityTick, setActivityTick] = useState(0);

  const enabledRef = useRef<boolean>(focusGuardEnabled);
  enabledRef.current = focusGuardEnabled;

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

  const isCurrentlyEnabled = useCallback(() => {
    if (!enabledRef.current) {
      return false;
    }
    if (
      typeof window !== "undefined" &&
      localStorage.getItem("aapka_teacher_focus_guard") === "0"
    ) {
      return false;
    }
    return true;
  }, []);

  useEffect(() => {
    silenceTriggeredForTurnRef.current = false;
  }, [turnKey]);

  useEffect(() => {
    if (!focusGuardEnabled) {
      pendingTabVoiceRef.current = false;
      setActiveAlert(null);
      audioController.stop();
    }
  }, [focusGuardEnabled]);

  useEffect(() => {
    if (isActive && focusGuardEnabled && !prefetchedRef.current) {
      prefetchedRef.current = true;
      audioController.prefetch(TAB_SWITCH_URDU, "ur", { emotion: "empathetic" });
      audioController.prefetch(SILENCE_CHECKIN_URDU, "ur", {
        emotion: "empathetic",
      });
      prefetchAlertRef.current?.(TAB_SWITCH_URDU, "empathetic");
      prefetchAlertRef.current?.(SILENCE_CHECKIN_URDU, "empathetic");
    }
  }, [focusGuardEnabled, isActive]);

  const dismissAlert = useCallback(() => {
    audioController.stop();
    setActiveAlert(null);
  }, []);

  const reportActivity = useCallback(() => {
    setActivityTick((prev) => prev + 1);
  }, []);

  const toggleGuard = useCallback(() => {
    toggleFocusGuard();
  }, [toggleFocusGuard]);

  const playVoiceAlert = useCallback(
    (text: string, emotion: TeacherEmotion) => {
      if (!isCurrentlyEnabled()) {
        return;
      }
      onBeforeAlertSpeakRef.current?.();
      if (speakAlertRef.current) {
        void speakAlertRef.current(text, emotion);
      } else {
        void audioController.speak(text, "ur", { emotion });
      }
    },
    [isCurrentlyEnabled]
  );

  const triggerTabWarning = useCallback(() => {
    if (!isCurrentlyEnabled()) {
      pendingTabVoiceRef.current = false;
      return;
    }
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

    playVoiceAlert(TAB_SWITCH_URDU, "empathetic");
  }, [isCurrentlyEnabled, playVoiceAlert]);

  useEffect(() => {
    if (!isActive || !focusGuardEnabled) {
      return;
    }

    const handleVisibilityChange = () => {
      if (!isCurrentlyEnabled()) {
        pendingTabVoiceRef.current = false;
        return;
      }
      if (document.hidden) {
        triggerTabWarning();
      } else if (pendingTabVoiceRef.current) {
        pendingTabVoiceRef.current = false;
        playVoiceAlert(TAB_SWITCH_URDU, "empathetic");
      }
    };

    const handleBlur = () => {
      if (!isCurrentlyEnabled()) {
        pendingTabVoiceRef.current = false;
        return;
      }
      triggerTabWarning();
    };

    const handleFocus = () => {
      if (!isCurrentlyEnabled()) {
        pendingTabVoiceRef.current = false;
        return;
      }
      if (pendingTabVoiceRef.current && !document.hidden) {
        pendingTabVoiceRef.current = false;
        playVoiceAlert(TAB_SWITCH_URDU, "empathetic");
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
  }, [
    focusGuardEnabled,
    isActive,
    isCurrentlyEnabled,
    playVoiceAlert,
    triggerTabWarning,
  ]);

  useEffect(() => {
    if (
      !isActive ||
      !focusGuardEnabled ||
      isBusy ||
      isTeacherSpeaking ||
      silenceTriggeredForTurnRef.current
    ) {
      return;
    }

    const timer = setTimeout(() => {
      if (!isCurrentlyEnabled() || silenceTriggeredForTurnRef.current) {
        return;
      }
      silenceTriggeredForTurnRef.current = true;
      setActiveAlert({
        type: "silence",
        urdu: SILENCE_CHECKIN_URDU,
        roman: SILENCE_CHECKIN_ROMAN,
        timestamp: Date.now(),
      });
      playVoiceAlert(SILENCE_CHECKIN_URDU, "empathetic");
    }, SILENCE_TIMEOUT_MS);

    return () => clearTimeout(timer);
  }, [
    activityTick,
    focusGuardEnabled,
    isActive,
    isBusy,
    isCurrentlyEnabled,
    isTeacherSpeaking,
    playVoiceAlert,
    turnKey,
  ]);

  return {
    guardEnabled: focusGuardEnabled,
    toggleGuard,
    activeAlert,
    dismissAlert,
    reportActivity,
  };
}
