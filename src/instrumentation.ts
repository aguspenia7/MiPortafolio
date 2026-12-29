export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.ENABLE_BACKGROUND_DAEMON === "true"
  ) {
    const { startBackgroundDaemon } = await import("@/lib/daemon");
    startBackgroundDaemon();
  }
}
