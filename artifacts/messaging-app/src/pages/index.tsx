import { useAuth } from "@workspace/replit-auth-web";
import { useLocation } from "wouter";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function Index() {
  const { user, isLoading, isAuthenticated, login } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      setLocation("/conversations");
    }
  }, [isLoading, isAuthenticated, setLocation]);

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 text-slate-900 p-4">
      <div className="max-w-md w-full text-center space-y-8">
        <div className="space-y-4">
          <h1 className="text-4xl font-semibold tracking-tight text-indigo-950">SecureChat</h1>
          <p className="text-lg text-slate-600">
            A calm, distraction-free space for conversations that matter.
          </p>
        </div>
        <Button 
          size="lg" 
          className="w-full bg-indigo-900 hover:bg-indigo-800 text-white rounded-full text-lg h-14"
          onClick={login}
        >
          Sign in to continue
        </Button>
      </div>
    </div>
  );
}