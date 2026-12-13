import { HubMessages } from "@/components/hub/HubMessages";
import { HUB_MOCK_CHANNELS } from "@/lib/hub/data";
import { getHubAuthSession } from "@/lib/hub/profile";
import { requireHubTabView } from "@/lib/hub/require-tab";
import { listMyChannels } from "@/lib/hub/messages";
import {
  getVapidPublicKey,
  isWebPushConfigured,
} from "@/lib/hub/push-env";

export default async function HubMessagesPage() {
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    await requireHubTabView("messages");
    const { channels, error } = await listMyChannels();
    return (
      <HubMessages
        mode="authenticated"
        channels={channels}
        loadError={error ?? null}
        pushEnabled={isWebPushConfigured()}
        vapidPublicKey={getVapidPublicKey()}
      />
    );
  }

  return (
    <HubMessages
      mode="mock"
      channels={HUB_MOCK_CHANNELS.map((c) => ({ ...c, unreadCount: 0 }))}
    />
  );
}
