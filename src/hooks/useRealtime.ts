import { useCallback, useEffect, useId, useRef } from "react";
import { supabase } from "@/lib/supabase";
import {
  applyRealtimeChange,
  type RealtimeHandler,
  type RealtimeRow,
} from "@/lib/applyRealtimeChange";
import type {
  RealtimeChannel,
  RealtimePostgresChangesPayload,
} from "@supabase/supabase-js";

export { applyRealtimeChange };
export type { RealtimeHandler, RealtimeRow };

export function useRealtime<RowType extends RealtimeRow = RealtimeRow>(
  table: string,
  event: "INSERT" | "UPDATE" | "DELETE" | "*",
  handler: RealtimeHandler<RowType>,
  options?: { filter?: string },
) {
  const handlerRef = useRef<RealtimeHandler<RowType>>(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  const channelRef = useRef<RealtimeChannel | null>(null);
  // Unique per caller: a channel still closing must not be handed to a new one.
  const id = useId();

  useEffect(() => {
    const channel = supabase.channel(
      `realtime:${table}:${event}:${options?.filter ?? "all"}:${id}`,
    );
    channelRef.current = channel;

    channel
      .on(
        "postgres_changes",
        { event, schema: "public", table, filter: options?.filter },
        (payload) => {
          handlerRef.current(
            payload as RealtimePostgresChangesPayload<RowType>,
          );
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      if (channelRef.current === channel) {
        channelRef.current = null;
      }
    };
  }, [table, event, options?.filter, id]);

  const unsubscribe = useCallback(() => {
    const channel = channelRef.current;
    if (channel) {
      supabase.removeChannel(channel);
      channelRef.current = null;
    }
  }, []);

  return { unsubscribe };
}

/** Live events are missed while a tab sleeps, so reload when it comes back. */
export function useRefreshOnFocus(refresh: () => void) {
  const refreshRef = useRef(refresh);

  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshRef.current();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
}

export function useReservationsRealtime<
  RowType extends RealtimeRow = RealtimeRow,
>(handler: RealtimeHandler<RowType>, options?: { filter?: string }) {
  return useRealtime("reservations", "*", handler, options);
}

export function useInquiriesRealtime<RowType extends RealtimeRow = RealtimeRow>(
  handler: RealtimeHandler<RowType>,
  options?: { filter?: string },
) {
  return useRealtime("inquiries", "*", handler, options);
}
