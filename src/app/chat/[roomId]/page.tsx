import { Chat } from '../../../components/chat/chat'

export default async function ChatPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params
  return <Chat roomId={roomId} />
}
