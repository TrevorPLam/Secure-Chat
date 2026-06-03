import { useAuth } from "@workspace/replit-auth-web";
import { useLocation, useParams, Link } from "wouter";
import { 
  useGetConversation, 
  getGetConversationQueryKey,
  useListMessages,
  getListMessagesQueryKey,
  useSendMessage,
  useMarkConversationRead,
  getListConversationsQueryKey,
  getGetConversationsSummaryQueryKey
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";

export default function ConversationDetail() {
  const { id } = useParams();
  const conversationId = Number(id);
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { data: conversation } = useGetConversation(conversationId, {
    query: { enabled: !!conversationId, queryKey: getGetConversationQueryKey(conversationId) }
  });

  const { data: messages } = useListMessages(conversationId, {
    query: { enabled: !!conversationId, queryKey: getListMessagesQueryKey(conversationId) }
  });

  const markRead = useMarkConversationRead({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetConversationsSummaryQueryKey() });
      }
    }
  });

  useEffect(() => {
    if (conversation?.unreadCount && conversation.unreadCount > 0) {
      markRead.mutate({ data: { conversationId } });
    }
  }, [conversation?.unreadCount, conversationId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const [message, setMessage] = useState("");
  const sendMessage = useSendMessage({
    mutation: {
      onSuccess: () => {
        setMessage("");
        queryClient.invalidateQueries({ queryKey: getListMessagesQueryKey(conversationId) });
        queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
      }
    }
  });

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    sendMessage.mutate({ data: { conversationId, content: message } });
  };

  if (!conversation) return <div className="p-8">Loading...</div>;

  const otherParticipants = conversation.participants.filter(p => p.id !== user?.id);
  const title = otherParticipants.map(p => p.firstName || p.username).join(', ');

  return (
    <div className="h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="h-16 bg-white border-b border-slate-200 flex items-center px-4 shrink-0">
        <Link href="/conversations" className="mr-4 text-indigo-600 font-medium">
          ← Back
        </Link>
        <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages?.map(m => {
          const isOwn = m.senderId === user?.id;
          return (
            <div key={m.id} className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
              <div className={`max-w-[75%] rounded-2xl px-4 py-2 ${
                isOwn 
                  ? 'bg-indigo-600 text-white rounded-tr-none' 
                  : 'bg-white border border-slate-200 text-slate-900 rounded-tl-none'
              }`}>
                {m.deletedAt ? (
                  <span className="italic opacity-50">Message deleted</span>
                ) : (
                  m.content
                )}
              </div>
              <span className="text-[10px] text-slate-400 mt-1 mx-1">
                {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="bg-white border-t border-slate-200 p-4 shrink-0">
        <form onSubmit={handleSend} className="flex gap-2 max-w-4xl mx-auto">
          <Input 
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 rounded-full bg-slate-50 border-slate-200 h-12 px-6"
          />
          <Button 
            type="submit" 
            disabled={!message.trim() || sendMessage.isPending}
            className="rounded-full px-8 h-12 bg-indigo-900 hover:bg-indigo-800 text-white"
          >
            Send
          </Button>
        </form>
      </div>
    </div>
  );
}