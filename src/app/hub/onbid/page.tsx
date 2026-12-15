import { connection } from "next/server";
import { HubOnbid } from "@/components/hub/HubOnbid";
import { getOnbidSettings, listOnbidItems } from "@/lib/hub/onbid";
import {
  isOnbidApiKeyConfigured,
  onbidApiKeyStatusLabel,
} from "@/lib/hub/onbid-env";
import { DEFAULT_ONBID_SETTINGS } from "@/lib/hub/onbid-presets.server";
import { getHubAuthSession } from "@/lib/hub/profile";
import { requireHubTabView } from "@/lib/hub/require-tab";

/** connection()으로 런타임 env 반영 (cacheComponents와 force-dynamic 비호환) */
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

  await requireHubTabView("onbid");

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
