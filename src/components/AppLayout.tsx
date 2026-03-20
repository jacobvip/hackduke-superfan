import { NavLink, Outlet } from "react-router-dom";
import { LayoutDashboard, Users, Video, Plus, LogOut, FlaskConical, MessageSquare, DollarSign, Megaphone, Swords } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { FeedbackProvider } from "@/contexts/FeedbackContext";
import { FeedbackButton } from "@/components/FeedbackButton";
import { useUnviewedUpdates } from "@/hooks/useUnviewedUpdates";
import { cn } from "@/lib/utils";

const navItems = [
  { to: "/", icon: LayoutDashboard, label: "Dashboard" },
  { to: "/characters", icon: Users, label: "Characters" },
  { to: "/create", icon: Video, label: "Create Video" },
  { to: "/rap-battle", icon: Swords, label: "Rap Battle" },
  { to: "/test-suite", icon: FlaskConical, label: "Test Suite" },
  { to: "/feedback", icon: MessageSquare, label: "Feedback" },
  { to: "/cost-center", icon: DollarSign, label: "Cost Center" },
  { to: "/app-updates", icon: Megaphone, label: "App Updates" },
];

export default function AppLayout() {
  const { signOut } = useAuth();
  const { unviewedCount } = useUnviewedUpdates();
  return (
    <FeedbackProvider>
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 flex w-60 flex-col bg-sidebar border-r border-sidebar-border">
        <div className="flex h-14 items-center gap-2 px-5 border-b border-sidebar-border">
          <Video className="h-6 w-6 text-sidebar-primary" />
          <span className="font-bold text-lg text-sidebar-foreground tracking-tight">
            Superfan Studio
          </span>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-primary"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
              {item.to === "/app-updates" && unviewedCount > 0 && (
                <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-sidebar-primary px-1.5 text-[11px] font-semibold text-sidebar-primary-foreground">
                  {unviewedCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-sidebar-border space-y-2">
          <NavLink
            to="/characters/new"
            className="flex items-center gap-2 rounded-lg bg-sidebar-primary px-3 py-2.5 text-sm font-medium text-sidebar-primary-foreground hover:opacity-90 transition-opacity"
          >
            <Plus className="h-4 w-4" />
            New Character
          </NavLink>
          <button
            onClick={signOut}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 ml-60">
        <div className="p-6 lg:p-8 max-w-7xl mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
    <FeedbackButton />
    </FeedbackProvider>
  );
}
