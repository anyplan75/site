import { HubHome } from "@/components/hub/HubHome";
import { getHubAuthSession } from "@/lib/hub/profile";
import { listMockNotices } from "@/lib/hub/notice-shared";
import { listHubNotices } from "@/lib/hub/notices";

export default async function HubPage() {
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const { notices, error } = await listHubNotices();
    return (
      <HubHome
        noticesMode="authenticated"
        notices={notices}
        noticesError={error ?? null}
      />
    );
  }

  return (
    <HubHome noticesMode="mock" notices={listMockNotices("staff")} />
  );
}
