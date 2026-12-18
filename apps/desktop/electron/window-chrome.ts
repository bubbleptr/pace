/**
 * Native window chrome per OS.
 *
 * macOS hides the title bar so Pace's 40px header can host the traffic lights.
 * Linux and Windows keep the default decorated frame: the window manager draws
 * the title and min/max/close. Hiding the title bar there is frameless with no
 * caption controls at all, and Pace draws none of its own, so the window would
 * be impossible to minimize, maximize or close.
 */
export type WindowChromeOptions = {
  frame?: boolean;
  titleBarStyle?: "hidden";
  trafficLightPosition?: { x: number; y: number };
  transparent?: boolean;
  vibrancy?: "under-window";
  visualEffectState?: "followWindow";
  backgroundColor?: string;
};

export function platformWindowChrome(platform: NodeJS.Platform): WindowChromeOptions {
  if (platform === "darwin") {
    return {
      titleBarStyle: "hidden",
      trafficLightPosition: { x: 16, y: 13 },
      // Transparent web contents are required for vibrancy to show through
      // CSS; `sidebar` material is too dense to read as glass.
      transparent: true,
      vibrancy: "under-window",
      visualEffectState: "followWindow",
      backgroundColor: "#00000000",
    };
  }

  return { frame: true };
}
