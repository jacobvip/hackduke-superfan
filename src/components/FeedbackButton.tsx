import { useState } from "react";
import { useLocation } from "react-router-dom";
import { MessageSquarePlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useFeedback } from "@/contexts/FeedbackContext";
import { getPageLabel } from "@/lib/pageLabels";
import { toast } from "sonner";

export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { session } = useAuth();
  const { pageLabel: contextLabel } = useFeedback();
  const location = useLocation();

  const trimmedMessage = message.trim();
  const canSubmit = trimmedMessage.length > 0 && !submitting;

  async function handleSubmit() {
    if (!canSubmit || !session?.user?.id) return;

    setSubmitting(true);
    const label = contextLabel ?? getPageLabel(location.pathname);

    const { error } = await (supabase.from("feedback") as any).insert({
      user_id: session.user.id,
      message: trimmedMessage,
      page_route: location.pathname,
      page_label: label,
    });

    setSubmitting(false);

    if (error) {
      toast.error("Failed to send feedback. Please try again.");
      return;
    }

    toast.success("Feedback sent — thank you!");
    setMessage("");
    setOpen(false);
  }

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-50 shadow-lg"
        size="default"
      >
        <MessageSquarePlus className="h-4 w-4 mr-2" />
        Feedback
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send Feedback</DialogTitle>
          </DialogHeader>
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="What's on your mind? Report a bug, suggest an improvement, or share your experience..."
            rows={5}
            maxLength={5000}
          />
          <DialogFooter>
            <Button onClick={handleSubmit} disabled={!canSubmit}>
              {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
