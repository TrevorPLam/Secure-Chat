import { useAuth } from "@workspace/replit-auth-web";
import { useLocation, Link } from "wouter";
import { 
  useListConversations, 
  getListConversationsQueryKey,
  useGetConversationsSummary,
  useSearchUsers,
  useCreateConversation
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

export default function Conversations() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const [, setLocation] = useLocation();
  const { data: conversations, isLoading } = useListConversations();
  const { data: summary } = useGetConversationsSummary();
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState("");
  
  const { data: users } = useSearchUsers(
    { q: searchQuery },
    { query: { enabled: searchQuery.length > 0, queryKey: ['searchUsers', searchQuery] } }
  );

  const createConv = useCreateConversation({
    mutation: {
      onSuccess: (newConv) => {
        queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
        setLocation(`/conversations/${newConv.id}`);
      }
    }
  });

  if (authLoading) return <div>Loading...</div>;
  if (!isAuthenticated) {
    setLocation("/");
    return null;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Sidebar/List */}
      <div className="w-full md:w-96 bg-white border-r border-slate-200 flex flex-col min-h-screen">
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-indigo-950 text-white">
          <h1 className="font-semibold text-xl tracking-tight">Chats</h1>
          <Link href="/profile" className="text-indigo-200 hover:text-white transition-colors">Profile</Link>
        </div>
        
        {summary && (
          <div className="px-4 py-3 bg-indigo-50 border-b border-indigo-100 flex gap-4 text-sm text-indigo-900">
            <div><strong>{summary.totalUnread}</strong> unread</div>
            <div><strong>{summary.activeConversations}</strong> active</div>
          </div>
        )}

        <div className="p-4 border-b border-slate-100">
          <Input 
            placeholder="Search users to chat..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-slate-50 border-none rounded-full h-10 px-4"
          />
          {searchQuery && users && users.length > 0 && (
            <div className="mt-2 space-y-2">
              {users.map(u => (
                <div key={u.id} className="flex justify-between items-center p-2 bg-slate-50 rounded-lg">
                  <span className="text-sm font-medium">{u.username || u.firstName}</span>
                  <Button 
                    size="sm" 
                    variant="ghost"
                    onClick={() => createConv.mutate({ data: { participantId: u.id } })}
                    disabled={createConv.isPending}
                  >
                    Start
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="p-8 text-center text-slate-400">Loading conversations...</div>
          ) : conversations?.length === 0 ? (
            <div className="p-8 text-center text-slate-400">No conversations yet. Search above to start one.</div>
          ) : (
            conversations?.map((c) => (
              <Link key={c.id} href={`/conversations/${c.id}`} className="block border-b border-slate-50 p-4 hover:bg-slate-50 transition-colors">
                <div className="flex justify-between items-start mb-1">
                  <span className="font-medium text-slate-900 truncate">
                    {c.participants.filter(p => p.id !== user?.id).map(p => p.firstName || p.username).join(', ')}
                  </span>
                  {c.unreadCount > 0 && (
                    <span className="bg-indigo-600 text-white text-xs px-2 py-0.5 rounded-full font-medium">
                      {c.unreadCount}
                    </span>
                  )}
                </div>
                <div className="text-sm text-slate-500 truncate">
                  {c.lastMessage?.content || "No messages yet"}
                </div>
              </Link>
            ))
          )}
        </div>
      </div>
      
      {/* Main Content Area (Empty state on this page) */}
      <div className="hidden md:flex flex-1 items-center justify-center bg-slate-50/50">
        <div className="text-center">
          <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <div className="w-8 h-8 bg-indigo-900 rounded-full opacity-20"></div>
          </div>
          <h2 className="text-xl font-medium text-slate-900 mb-2">Select a conversation</h2>
          <p className="text-slate-500">Choose a conversation from the list or start a new one.</p>
        </div>
      </div>
    </div>
  );
}