import { HubBiddingSettings } from "@/components/hub/HubBiddingSettings";
import { getBidSettings } from "@/lib/hub/bidding";
import { isNarajangteoApiKeyConfigured } from "@/lib/hub/bidding-env";
import { DEFAULT_BID_SETTINGS } from "@/lib/hub/bidding-shared";
import { getHubAuthSession } from "@/lib/hub/profile";

export default async function HubBiddingSettingsPage() {
  const session = await getHubAuthSession();
  const apiKeyConfigured = isNarajangteoApiKeyConfigured();

  if (!session.signedIn) {
    return (
      <HubBiddingSettings
        settings={{ ...DEFAULT_BID_SETTINGS }}
        mode="mock"
        apiKeyConfigured={apiKeyConfigured}
      />
    );
  }

  const { settings, error } = await getBidSettings();
  return (
    <HubBiddingSettings
      settings={settings}
      mode="authenticated"
      apiKeyConfigured={apiKeyConfigured}
      loadError={error ?? null}
    />
  );
}
