import { GroupChat } from '../../../components/chat/group-chat'

export default async function GroupPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params
  return <GroupChat roomId={roomId} />
}
