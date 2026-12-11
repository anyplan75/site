"use client";

import { useSyncExternalStore } from "react";
import { detectHubAppMode } from "@/lib/hub/app-mode";

/** 클라이언트에서 허브 앱 모드 여부를 구독한다(하이드레이션 깜빡임 최소화). */
export function useHubAppMode(): boolean {
  return useSyncExternalStore(
    subscribeNoop,
    detectHubAppMode,
    () => false,
  );
}

function subscribeNoop(): () => void {
  return () => {};
}
