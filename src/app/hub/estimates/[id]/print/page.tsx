import { notFound, redirect } from "next/navigation";
import { HubEstimatePrint } from "@/components/hub/HubEstimatePrint";
import { getHubAuthSession } from "@/lib/hub/profile";
import { getHubEstimate, getMockEstimate } from "@/lib/hub/estimates";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function HubEstimatePrintPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const { estimate, error } = await getHubEstimate(id);
    if (!estimate) {
      if (error) {
        return (
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
            {error}
          </p>
        );
      }
      notFound();
    }
    return <HubEstimatePrint estimate={estimate} />;
  }

  if (!session.authConfigured) {
    const mock = getMockEstimate(id);
    if (!mock) notFound();
    return <HubEstimatePrint estimate={mock} />;
  }

  redirect("/login");
}
