import { connection } from "next/server";
import { HubOnbidSettings } from "@/components/hub/HubOnbidSettings";
import { getOnbidSettings } from "@/lib/hub/onbid";
import {
  isOnbidApiKeyConfigured,
  onbidApiKeyStatusLabel,
} from "@/lib/hub/onbid-env";
import { getHubAuthSession } from "@/lib/hub/profile";
import { canManageOnbidCollect } from "@/lib/hub/roles";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HubOnbidSettingsPage() {
  await connection();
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
      apiKeyStatusLabel={onbidApiKeyStatusLabel()}
    />
  );
}
