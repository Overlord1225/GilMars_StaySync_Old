import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ui/useToast";
import { useRealtime } from "@/hooks/useRealtime";
import { getStaffNotifications, markStaffNotificationsSeen } from "@/lib/db";
import { notificationText, unreadCount } from "@/lib/notifications";
import type { StaffNotification } from "@/lib/types";

/** Mount once and pass the result down, so one event raises one toast. */
export function useStaffNotifications() {
  const { showToast } = useToast();
  const [rows, setRows] = useState<StaffNotification[]>([]);
  const [seenAt, setSeenAt] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let mounted = true;
    // The bell is secondary: on failure it stays as it was.
    getStaffNotifications()
      .then((data) => {
        if (!mounted) return;
        setRows(data.rows);
        setSeenAt(data.seenAt);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [reload]);

  useRealtime("staff_notifications", "INSERT", (payload) => {
    const row = payload.new as StaffNotification;
    showToast(notificationText(row.kind), "success");
    setReload((value) => value + 1);
  });

  const markAllRead = useCallback(async () => {
    try {
      await markStaffNotificationsSeen();
      setReload((value) => value + 1);
    } catch {
      showToast("Notifications could not be marked as read.", "error");
    }
  }, [showToast]);

  return { rows, unread: unreadCount(rows, seenAt), markAllRead };
}
