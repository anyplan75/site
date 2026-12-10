import { notFound } from "next/navigation";
import { HubMessageThread } from "@/components/hub/HubMessageThread";
import {
  HUB_MOCK_CHANNELS,
  HUB_MOCK_MEMBERS,
  HUB_MOCK_MESSAGES,
} from "@/lib/hub/data";
import { getHubAuthSession } from "@/lib/hub/profile";
import { getChannelThread, markChannelRead } from "@/lib/hub/messages";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function HubMessageThreadPage({ params }: PageProps) {
  const { id: channelId } = await params;
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const { channel, messages, error } = await getChannelThread(channelId);
    if (!channel) {
      if (error?.includes("없거나")) notFound();
      return (
        <HubMessageThread
          mode="authenticated"
          channel={{
            id: channelId,
            kind: "dm",
            title: "",
            peerLabel: "대화",
            members: [],
          }}
          messages={[]}
          currentUserId={session.userId}
          canWrite={false}
          loadError={error ?? "대화를 찾을 수 없습니다."}
        />
      );
    }

    // 스레드를 열면 읽음 처리 (실패해도 화면은 표시)
    await markChannelRead(channelId);

    return (
      <HubMessageThread
        mode="authenticated"
        channel={channel}
        messages={messages}
        currentUserId={session.userId}
        canWrite
        loadError={error ?? null}
      />
    );
  }

  // mock: 기존 채널 또는 mock-dm-{memberId}
  const existing = HUB_MOCK_CHANNELS.find((c) => c.id === channelId);
  if (existing) {
    const members = existing.memberIds.map((mid) => {
      const m = HUB_MOCK_MEMBERS.find((x) => x.id === mid);
      return {
        id: mid,
        label: m?.displayName || m?.email || "멤버",
      };
    });
    return (
      <HubMessageThread
        mode="mock"
        channel={{
          id: existing.id,
          kind: existing.kind,
          title: existing.title,
          peerLabel: existing.peerLabel,
          members,
        }}
        messages={HUB_MOCK_MESSAGES.filter(
          (m) => m.channelId === existing.id,
        ).map((m) => ({
          id: m.id,
          channelId: m.channelId,
          body: m.body,
          createdBy: m.createdBy,
          authorName: m.authorName,
          createdAt: m.createdAt,
          canEdit: true,
        }))}
        currentUserId="mock-admin"
        canWrite
      />
    );
  }

  if (channelId.startsWith("mock-dm-")) {
    const otherId = channelId.slice("mock-dm-".length);
    const other = HUB_MOCK_MEMBERS.find((m) => m.id === otherId);
    if (!other) notFound();
    return (
      <HubMessageThread
        mode="mock"
        channel={{
          id: channelId,
          kind: "dm",
          title: "",
          peerLabel: other.displayName,
          members: [
            { id: "mock-admin", label: "에니플랜 관리" },
            { id: other.id, label: other.displayName },
          ],
        }}
        messages={[]}
        currentUserId="mock-admin"
        canWrite
      />
    );
  }

  notFound();
}
