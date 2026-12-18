import { spawn } from "node:child_process";

/** Windows OAuth is disabled until the main-process browser bridge is available. */
export function oauthBrowserUnavailableReason(): string | undefined {
  return process.platform === "win32"
    ? "OAuth browser sign-in is temporarily unavailable on Windows for security reasons."
    : undefined;
}

/** Open a URL in the platform browser without blocking the caller. */
export function openUrlInBrowser(url: string) {
  const platform = process.platform;
  if (platform === "darwin") {
    spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    return;
  }

  if (platform === "win32") {
    throw new Error(oauthBrowserUnavailableReason());
  }

  spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
}
