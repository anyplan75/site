import { connection } from "next/server";
import { HubOnbid } from "@/components/hub/HubOnbid";
import { getOnbidSettings, listOnbidItems } from "@/lib/hub/onbid";
import {
  isOnbidApiKeyConfigured,
  onbidApiKeyStatusLabel,
} from "@/lib/hub/onbid-env";
import { DEFAULT_ONBID_SETTINGS } from "@/lib/hub/onbid-shared";
import { getHubAuthSession } from "@/lib/hub/profile";

/** 런타임 env(ONBID_API_KEY) 반영 — 빌드 시점 캐시로 미등록 고정 방지 */
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export default async function HubOnbidPage() {
  await connection();
  const session = await getHubAuthSession();
  const apiKeyConfigured = isOnbidApiKeyConfigured();
  const apiKeyStatusLabel = onbidApiKeyStatusLabel();

  if (!session.signedIn) {
    return (
      <HubOnbid
        items={[]}
        settings={{ ...DEFAULT_ONBID_SETTINGS }}
        mode="mock"
        apiKeyConfigured={apiKeyConfigured}
        apiKeyStatusLabel={apiKeyStatusLabel}
      />
    );
  }

  const [itemsResult, settingsResult] = await Promise.all([
    listOnbidItems("all"),
    getOnbidSettings(),
  ]);

  const items = itemsResult.items.filter(
    (i) => !i.cltrMngNo.startsWith("MOCK-"),
  );

  return (
    <HubOnbid
      items={items}
      settings={settingsResult.settings}
      loadError={itemsResult.error ?? settingsResult.error ?? null}
      mode="authenticated"
      apiKeyConfigured={apiKeyConfigured}
      apiKeyStatusLabel={apiKeyStatusLabel}
    />
  );
}
