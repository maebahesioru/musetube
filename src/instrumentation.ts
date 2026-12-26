export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { resumeProcessQueue } = await import("./lib/processQueue");
    resumeProcessQueue();
  }
}
