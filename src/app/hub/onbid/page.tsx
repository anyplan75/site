import { HubOnbid } from "@/components/hub/HubOnbid";
import { getOnbidSettings, listOnbidItems } from "@/lib/hub/onbid";
import { isOnbidApiKeyConfigured } from "@/lib/hub/onbid-env";
import { DEFAULT_ONBID_SETTINGS } from "@/lib/hub/onbid-shared";
import { getHubAuthSession } from "@/lib/hub/profile";

export const maxDuration = 120;

export default async function HubOnbidPage() {
  const session = await getHubAuthSession();
  const apiKeyConfigured = isOnbidApiKeyConfigured();

  if (!session.signedIn) {
    return (
      <HubOnbid
        items={[]}
        settings={{ ...DEFAULT_ONBID_SETTINGS }}
        mode="mock"
        apiKeyConfigured={apiKeyConfigured}
      />
    );
  }

  const [itemsResult, settingsResult] = await Promise.all([
    listOnbidItems("all"),
    getOnbidSettings(),
  ]);

  // 샘플(MOCK-)은 목록에서 숨김 — 마이그레이션·수집으로도 삭제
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
    />
  );
}
