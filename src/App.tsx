import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import AppLayout from "@/components/AppLayout";
import Dashboard from "./pages/Dashboard";
import Characters from "./pages/Characters";
import CreateCharacter from "./pages/CreateCharacter";
import CharacterDetail from "./pages/CharacterDetail";
import CreateVideo from "./pages/CreateVideo";
import JobDetail from "./pages/JobDetail";
import Auth from "./pages/Auth";
import TestSuite from "./pages/TestSuite";
import Feedback from "./pages/Feedback";
import CostCenter from "./pages/CostCenter";
import AppUpdates from "./pages/AppUpdates";
import RapBattle from "./pages/RapBattle";
import RapBattleDetail from "./pages/RapBattleDetail";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/characters" element={<Characters />} />
                <Route path="/characters/new" element={<CreateCharacter />} />
                <Route path="/characters/:id" element={<CharacterDetail />} />
                <Route path="/create" element={<CreateVideo />} />
                <Route path="/jobs/:id" element={<JobDetail />} />
                <Route path="/test-suite" element={<TestSuite />} />
                <Route path="/feedback" element={<Feedback />} />
                <Route path="/cost-center" element={<CostCenter />} />
                <Route path="/app-updates" element={<AppUpdates />} />
                <Route path="/rap-battle" element={<RapBattle />} />
                <Route path="/rap-battle/:jobId" element={<RapBattleDetail />} />
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
