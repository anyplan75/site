import { HubOnbid } from "@/components/hub/HubOnbid";
import { getOnbidSettings, listOnbidItems } from "@/lib/hub/onbid";
import { isOnbidApiKeyConfigured } from "@/lib/hub/onbid-env";
import { listMockOnbidItems } from "@/lib/hub/onbid-shared";
import { getHubAuthSession } from "@/lib/hub/profile";

export const maxDuration = 120;

export default async function HubOnbidPage() {
  const session = await getHubAuthSession();
  const apiKeyConfigured = isOnbidApiKeyConfigured();
  // mock 표시는 키 없을 때만 (키가 있으면 실수집)
  const mockMode = !apiKeyConfigured;

  if (!session.signedIn) {
    return (
      <HubOnbid
        items={listMockOnbidItems()}
        settings={{
          regions: ["제주특별자치도"],
          keywords: [],
          excludeKeywords: [],
          sources: ["movable", "vehicle"],
          prptDivCds: ["0004", "0010", "0005", "0002"],
          pvctTrgtYn: "N",
          lastCollectAt: null,
          lastCollectOk: null,
          lastCollectMessage: "",
        }}
        mode="mock"
        apiKeyConfigured={apiKeyConfigured}
        mockMode={mockMode}
      />
    );
  }

  const [itemsResult, settingsResult] = await Promise.all([
    listOnbidItems("all"),
    getOnbidSettings(),
  ]);

  return (
    <HubOnbid
      items={itemsResult.items}
      settings={settingsResult.settings}
      loadError={itemsResult.error ?? settingsResult.error ?? null}
      mode="authenticated"
      apiKeyConfigured={apiKeyConfigured}
      mockMode={mockMode}
    />
  );
}
