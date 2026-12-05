import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/useToast";
import { addGuestInquiryReply } from "@/lib/db";

export function GuestReply({
  inquiryId,
  onSent,
  defaultOpen = false,
}: {
  inquiryId: string;
  /** Open when GilMars wrote last, so the box is ready to answer. */
  defaultOpen?: boolean;
  onSent: () => void;
}) {
  const { showToast } = useToast();
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  async function send() {
    setSending(true);
    try {
      await addGuestInquiryReply(inquiryId, message.trim());
      setMessage("");
      showToast("Reply sent.", "success");
      onSent();
    } catch {
      showToast("Your reply was not sent. Please try again later.", "error");
    } finally {
      setSending(false);
    }
  }

  return (
    <details open={defaultOpen} className="mt-3 max-w-3xl">
      <summary className="min-h-11 cursor-pointer py-2 font-medium text-brand">
        Reply
      </summary>
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (message.trim()) void send();
        }}
      >
        <Textarea
          id={`guest-reply-${inquiryId}`}
          label="Your reply"
          maxLength={2000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
        <Button type="submit" loading={sending} disabled={!message.trim()}>
          Send reply
        </Button>
      </form>
    </details>
  );
}
