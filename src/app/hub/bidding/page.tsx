import { HubBidding } from "@/components/hub/HubBidding";
import { getBidSettings, listBidNotices } from "@/lib/hub/bidding";
import { isNarajangteoApiKeyConfigured } from "@/lib/hub/bidding-env";
import { listMockBidNotices } from "@/lib/hub/bidding-presets.server";
import { getHubAuthSession } from "@/lib/hub/profile";
import { requireHubTabView } from "@/lib/hub/require-tab";

/** 즉시 수집 타임아웃 (전국·7일) */
export const maxDuration = 120;

export default async function HubBiddingPage() {
  const session = await getHubAuthSession();
  const apiKeyConfigured = isNarajangteoApiKeyConfigured();

  if (!session.signedIn) {
    return (
      <HubBidding
        notices={listMockBidNotices()}
        settings={{
          regions: [],
          keywords: [],
          excludeKeywords: [],
          bizTypes: ["servc", "thng"],
          lookbackDays: 7,
          lastCollectAt: null,
          lastCollectOk: null,
          lastCollectMessage: "",
        }}
        mode="mock"
        apiKeyConfigured={apiKeyConfigured}
      />
    );
  }

  await requireHubTabView("bidding");

  const [noticesResult, settingsResult] = await Promise.all([
    listBidNotices("all"),
    getBidSettings(),
  ]);

  return (
    <HubBidding
      notices={noticesResult.notices}
      settings={settingsResult.settings}
      loadError={noticesResult.error ?? settingsResult.error ?? null}
      mode="authenticated"
      apiKeyConfigured={apiKeyConfigured}
    />
  );
}
