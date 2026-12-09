import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Switch } from "@astryxdesign/core/Switch";
import { Heading, Text } from "@astryxdesign/core/Text";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { createStaticSource, Typeahead } from "@astryxdesign/core/Typeahead";
import { ChatCodeBlock } from "@/shared/ui/chat/chat-code-block";
import {
  defaultTypography,
  readTypography,
  saveTypography,
  typographySurfaces,
} from "@/shared/typography";

type Surface = keyof typeof typographySurfaces;
const surfaces = Object.keys(typographySurfaces) as Surface[];
const sampleCode = "const same = (a, b) => a === b;";

async function listSystemFonts() {
  const nativeFonts = await window.pace?.invoke<string[] | null>("list_system_fonts").catch(() => null);
  const browser = window as Window & { queryLocalFonts?: () => Promise<{ family: string }[]> };
  const families = nativeFonts ?? (await browser.queryLocalFonts?.())?.map(({ family }) => family);
  if (!families?.length) throw new Error("System fonts unavailable");
  return [...new Set(families)].sort((a, b) => a.localeCompare(b));
}

export function AppearanceSettingsSection() {
  const [preferences, setPreferences] = useState(readTypography);
  const [saveError, setSaveError] = useState(false);
  const fonts = useQuery({
    queryKey: ["system-fonts"],
    queryFn: listSystemFonts,
    retry: false,
    staleTime: Infinity,
  });
  const searchSource = useMemo(() => createStaticSource(
    (fonts.data ?? []).map((family) => ({ id: family, label: family })),
  ), [fonts.data]);

  function update(next: typeof preferences) {
    try {
      saveTypography(next);
      setPreferences(next);
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }

  return (
    <VStack gap={4}>
      <HStack justify="between" align="center" gap={2}>
        <Heading level={3}>Appearance</Heading>
        <Button label="Reset to defaults" onClick={() => update(defaultTypography)} />
      </HStack>
      {fonts.isPending ? <Text>Loading system fonts…</Text> : null}
      {fonts.isError ? <Text role="status">System fonts are unavailable. Pace can still use its default fonts.</Text> : null}
      {saveError ? <Text role="alert">Appearance preferences could not be saved.</Text> : null}
      <Card>
        <VStack gap={2}>
          <Heading level={4}>Typography preview</Heading>
          <Text>Application UI · Project settings</Text>
          <p className="pace-chat-type">Chat message · I found the matching files.</p>
          <ChatCodeBlock code={sampleCode} language="ts" />
          <p className="pace-terminal-type">$ git status --short</p>
        </VStack>
      </Card>
      {surfaces.map((surface) => {
        const { label, size } = typographySurfaces[surface];
        const font = preferences[surface];
        return (
          <VStack key={surface} gap={2}>
            <Heading level={4}>{label}</Heading>
            <Typeahead
              label={`${label} font family`}
              placeholder="Default font"
              searchSource={searchSource}
              hasEntriesOnFocus
              debounceMs={0}
              value={font.family ? { id: font.family, label: font.family } : null}
              onChange={(item) => update({ ...preferences, [surface]: { ...font, family: item?.id ?? null } })}
            />
            <NumberInput
              label={`${label} size (px)`}
              value={font.size ?? size}
              min={8}
              max={32}
              isIntegerOnly
              width="calc(var(--spacing-10) * 4)"
              onChange={(next) => update({ ...preferences, [surface]: { ...font, size: next } })}
            />
          </VStack>
        );
      })}
      <Switch
        label="Code font ligatures"
        description="Combine character sequences such as => when the selected font supports them."
        value={preferences.ligatures}
        onChange={(ligatures) => update({ ...preferences, ligatures })}
      />
    </VStack>
  );
}
