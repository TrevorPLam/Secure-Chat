import { useAuth } from "@workspace/replit-auth-web";
import { useGetMyProfile } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";

export default function Profile() {
  const { logout } = useAuth();
  const { data: profile, isLoading } = useGetMyProfile();

  if (isLoading) return <div className="p-8">Loading...</div>;

  return (
    <div className="min-h-screen bg-slate-50 p-8 flex flex-col items-center">
      <div className="w-full max-w-md space-y-8">
        <Link href="/conversations" className="text-indigo-600 font-medium">← Back to Chats</Link>
        
        <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-6">
          <div className="w-24 h-24 bg-indigo-100 text-indigo-900 rounded-full mx-auto flex items-center justify-center text-3xl font-semibold">
            {profile?.firstName?.[0] || profile?.username?.[0] || '?'}
          </div>
          
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">{profile?.firstName} {profile?.lastName}</h1>
            <p className="text-slate-500 mt-1">@{profile?.username}</p>
          </div>

          <div className="pt-6 border-t border-slate-100">
            <Button 
              variant="outline" 
              className="w-full text-red-600 hover:text-red-700 hover:bg-red-50"
              onClick={logout}
            >
              Log out
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}