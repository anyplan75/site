import { HubMessageNew } from "@/components/hub/HubMessageNew";
import { HUB_MOCK_MEMBERS } from "@/lib/hub/data";
import { getHubAuthSession } from "@/lib/hub/profile";
import { listMessageDirectory } from "@/lib/hub/messages";

export default async function HubMessageNewPage() {
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const { people, error } = await listMessageDirectory();
    return (
      <HubMessageNew
        mode="authenticated"
        people={people}
        loadError={error ?? null}
      />
    );
  }

  return (
    <HubMessageNew
      mode="mock"
      people={HUB_MOCK_MEMBERS.filter((m) => m.id !== "mock-admin").map(
        (m) => ({
          id: m.id,
          email: m.email,
          displayName: m.displayName,
          role: m.role,
        }),
      )}
    />
  );
}
