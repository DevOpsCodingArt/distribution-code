export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { warmDatabasePool } = await import("./db/client");
    warmDatabasePool(2);
  }
}
