/** Human-readable label for the api health status. null = still checking. */
export function healthLabel(status: string | null): string {
  if (status === null) return "checking…";
  return status === "ok" ? "API is up" : `API reported: ${status}`;
}
