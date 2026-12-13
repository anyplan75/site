import { HubEstimates } from "@/components/hub/HubEstimates";
import { getHubAuthSession } from "@/lib/hub/profile";
import { requireHubTabView } from "@/lib/hub/require-tab";
import { listHubEstimates, listMockEstimates } from "@/lib/hub/estimates";

export default async function HubEstimatesPage() {
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    await requireHubTabView("estimates");
    const { estimates, error } = await listHubEstimates();
    return (
      <HubEstimates
        mode="authenticated"
        estimates={estimates}
        loadError={error ?? null}
      />
    );
  }

  return <HubEstimates mode="mock" estimates={listMockEstimates()} />;
}
