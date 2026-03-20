/**
 * Maps a route pathname to a human-readable page label.
 * Used by FeedbackButton to record where feedback was submitted.
 */
export function getPageLabel(pathname: string): string {
  if (pathname === "/") return "Dashboard";
  if (pathname === "/characters") return "Characters";
  if (pathname === "/characters/new") return "New Character";
  if (pathname.startsWith("/characters/")) return "Character Detail";
  if (pathname === "/create") return "Create Video";
  if (pathname.startsWith("/jobs/")) return "Job Detail";
  if (pathname === "/test-suite") return "Test Suite";
  if (pathname === "/feedback") return "Feedback";
  if (pathname === "/cost-center") return "Cost Center";
  if (pathname === "/app-updates") return "App Updates";
  return pathname;
}
