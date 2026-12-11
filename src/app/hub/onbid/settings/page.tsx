import { HubOnbidSettings } from "@/components/hub/HubOnbidSettings";
import { getOnbidSettings } from "@/lib/hub/onbid";
import {
  isOnbidApiKeyConfigured,
  isOnbidMockMode,
} from "@/lib/hub/onbid-env";
import { getHubAuthSession } from "@/lib/hub/profile";
import { canManageOnbidCollect } from "@/lib/hub/roles";
import { redirect } from "next/navigation";

export default async function HubOnbidSettingsPage() {
  const session = await getHubAuthSession();
  if (!session.signedIn) {
    redirect("/login?next=/hub/onbid/settings");
  }
  const role = session.role ?? "staff";
  if (!canManageOnbidCollect(role)) {
    redirect("/hub/onbid");
  }

  const { settings, error } = await getOnbidSettings();

  return (
    <HubOnbidSettings
      settings={settings}
      loadError={error ?? null}
      apiKeyConfigured={isOnbidApiKeyConfigured()}
      mockMode={isOnbidMockMode()}
    />
  );
}
