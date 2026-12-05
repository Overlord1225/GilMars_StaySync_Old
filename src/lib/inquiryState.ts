/** The UI shows two states: an inquiry is open until staff resolve it. */
export function isOpen(status: string): boolean {
  return status !== "resolved";
}

/** Open, and staff have not written the latest message. Replies are oldest first. */
export function needsReply(
  status: string,
  replies: { from_guest: boolean }[],
): boolean {
  return isOpen(status) && (replies.at(-1)?.from_guest ?? true);
}
