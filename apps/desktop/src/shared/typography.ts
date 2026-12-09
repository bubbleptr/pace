export const typographyChange = "pace:typography";
const storageKey = "pace:typography";

export const typographySurfaces = {
  ui: { label: "Application UI", size: 14 },
  chat: { label: "Chat messages", size: 14 },
  code: { label: "Code blocks and file views", size: 14 },
  terminal: { label: "Integrated terminal", size: 12 },
} as const;

type Surface = keyof typeof typographySurfaces;
type Font = { family: string | null; size: number | null };
type Typography = Record<Surface, Font> & { ligatures: boolean };

export const defaultTypography: Typography = {
  ui: { family: null, size: null },
  chat: { family: null, size: null },
  code: { family: null, size: null },
  terminal: { family: null, size: null },
  ligatures: false,
};

export function validFontSize(size: unknown): size is number {
  return typeof size === "number" && Number.isInteger(size) && size >= 8 && size <= 32;
}

function readFont(value?: Partial<Font>): Font {
  const family = value?.family;
  return {
    family: typeof family === "string" && family.trim() && !/[\r\n\f\0]/.test(family) ? family : null,
    size: validFontSize(value?.size) ? value.size : null,
  };
}

export function readTypography(): Typography {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Partial<Typography> | null;
    return {
      ui: readFont(saved?.ui),
      chat: readFont(saved?.chat),
      code: readFont(saved?.code),
      terminal: readFont(saved?.terminal),
      ligatures: saved?.ligatures === true,
    };
  } catch {
    return defaultTypography;
  }
}

export function applyTypography(preferences: Typography) {
  const root = document.documentElement;
  for (const surface of Object.keys(typographySurfaces) as Surface[]) {
    const { family, size } = preferences[surface];
    const familyProperty = `--pace-${surface}-font-choice`;
    const sizeProperty = `--pace-${surface}-size-choice`;
    if (family) root.style.setProperty(familyProperty, `${JSON.stringify(family)},`);
    else root.style.removeProperty(familyProperty);
    if (size !== null) root.style.setProperty(sizeProperty, `${size}px`);
    else root.style.removeProperty(sizeProperty);
  }
  root.toggleAttribute("data-pace-code-ligatures", preferences.ligatures);
  window.dispatchEvent(new Event(typographyChange));
}

export function saveTypography(preferences: Typography) {
  localStorage.setItem(storageKey, JSON.stringify(preferences));
  applyTypography(preferences);
}
