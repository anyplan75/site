import { HubMessages } from "@/components/hub/HubMessages";
import { HUB_MOCK_CHANNELS } from "@/lib/hub/data";
import { getHubAuthSession } from "@/lib/hub/profile";
import { listMyChannels } from "@/lib/hub/messages";

export default async function HubMessagesPage() {
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const { channels, error } = await listMyChannels();
    return (
      <HubMessages
        mode="authenticated"
        channels={channels}
        loadError={error ?? null}
      />
    );
  }

  return <HubMessages mode="mock" channels={HUB_MOCK_CHANNELS} />;
}
