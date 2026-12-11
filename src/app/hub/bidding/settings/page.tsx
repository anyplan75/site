import { HubBiddingSettings } from "@/components/hub/HubBiddingSettings";
import { getBidCompanyProfile, getBidSettings } from "@/lib/hub/bidding";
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
        profile={{
          companyName: "(주)에니플랜",
          capabilities: "행사·홍보 영상, 미디어 사진, 음향·조명·LED 렌탈 및 설치",
          licenses: "",
          regions: "",
          notes: "",
        }}
        mode="mock"
        apiKeyConfigured={apiKeyConfigured}
      />
    );
  }

  const [{ settings, error }, profile] = await Promise.all([
    getBidSettings(),
    getBidCompanyProfile(),
  ]);
  return (
    <HubBiddingSettings
      settings={settings}
      profile={profile}
      mode="authenticated"
      apiKeyConfigured={apiKeyConfigured}
      loadError={error ?? null}
    />
  );
}
