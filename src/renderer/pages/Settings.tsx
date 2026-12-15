/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Settings — what the app itself keeps, each under its own heading:
 *
 * - **Appearance**: the colour mode and the theme, kept by the app's theme
 *   store (`datalayer-desktop-theme`, in the window's local storage) — the
 *   same the header's appearance menu changes.
 * - **Notifications**: the banner of a call that waits for approval and
 *   the sound of a session that needs the person, two switches of
 *   `settings.json`.
 * - **Local runtime**: where `agent` is (`agentPath` in `settings.json`,
 *   empty to let the app find it), what the app found, the runtimes
 *   running now with their *Stop*, and the folders worked in.
 * - **On this machine**: the app's folder and its settings file, shown in
 *   the OS's file browser.
 * - **Services**: the Datalayer services the app talks to, said, not
 *   changed here.
 * - **About**: the version, and the releases — the app does not update
 *   itself.
 * - **Your account on the web**: what datalayer.ai manages, as links.
 *
 * Nothing here is the account's: it is read and shown signed out too. The
 * links to the account are the one part that asks for a sign-in.
 *
 * @module renderer/pages/Settings
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Button,
  FormControl,
  Heading,
  Label,
  SegmentedControl,
  Select,
  Text,
  TextInput,
  ToggleSwitch,
} from '@primer/react';
import {
  Box,
  Card,
  getThemeTokens,
  type ThemeVariant,
  themeVariants,
} from '@datalayer/primer-addons';
import {
  ACCOUNT_WEB_LINKS,
  ACCOUNT_WORDS,
  COLOR_MODES,
  type DesktopSettings,
  RELEASES_URL,
  type SettingSwitch,
} from '../../shared/account';
import { SETTINGS_PLACE, sectionAt, webUrlOf } from '../../shared/navigation';
import type { LocalRuntimeInfo } from '../../shared/types/ipc.types';
import OpenOnWeb from '../components/apps/OpenOnWeb';
import PageHeader from '../components/products/PageHeader';
import { useThemeStore } from '../theme/themeStore';

const WORDS = ACCOUNT_WORDS.settings;

/** Props for {@link Settings}. */
export interface SettingsProps {
  isAuthenticated: boolean;
  /** Whether the page is the one shown: it reads when it comes in front. */
  active: boolean;
}

const message = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** A group of settings: its heading, one line that says what it is, its controls. */
const Section: React.FC<{
  id: string;
  title: string;
  says: string;
  children: React.ReactNode;
}> = ({ id, title, says, children }) => (
  <Card
    as="section"
    border
    shadow="none"
    aria-labelledby={`settings-${id}`}
    data-settings-section={id}
    sx={{ p: 4, gap: 3 }}
  >
    <Box>
      <Heading as="h3" id={`settings-${id}`} sx={{ fontSize: 2, m: 0 }}>
        {title}
      </Heading>
      <Text as="p" sx={{ m: 0, mt: 1, fontSize: 1, color: 'fg.muted' }}>
        {says}
      </Text>
    </Box>
    {children}
  </Card>
);

/** One setting: its name and its line at the left, its control at the right. */
const Row: React.FC<{
  id: string;
  label: string;
  says?: string;
  children: React.ReactNode;
}> = ({ id, label, says, children }) => (
  <Box
    sx={{
      display: 'flex',
      alignItems: 'center',
      gap: 3,
      flexWrap: 'wrap',
      pt: 3,
      borderTop: '1px solid',
      borderColor: 'border.muted',
    }}
  >
    <Box sx={{ flex: '1 1 280px', minWidth: 0 }}>
      <Text id={id} sx={{ display: 'block', fontSize: 1, fontWeight: 600 }}>
        {label}
      </Text>
      {says ? (
        <Text sx={{ display: 'block', fontSize: 0, color: 'fg.muted' }}>
          {says}
        </Text>
      ) : null}
    </Box>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, minWidth: 0 }}>
      {children}
    </Box>
  </Box>
);

/** A path or an address, said as it is. */
const Mono: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Text
    sx={{
      fontFamily: 'mono',
      fontSize: 0,
      color: 'fg.muted',
      overflowWrap: 'anywhere',
    }}
  >
    {children}
  </Text>
);

const Settings: React.FC<SettingsProps> = ({ isAuthenticated, active }) => {
  const colorMode = useThemeStore(state => state.colorMode);
  const theme = useThemeStore(state => state.theme);
  const setColorMode = useThemeStore(state => state.setColorMode);
  const setTheme = useThemeStore(state => state.setTheme);

  const [read, setRead] = useState<DesktopSettings | null>(null);
  const [running, setRunning] = useState<LocalRuntimeInfo[]>([]);
  const [problem, setProblem] = useState('');
  const [agentPath, setAgentPath] = useState('');
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);

  const readRunning = useCallback(async () => {
    try {
      setRunning(await window.desktopAPI.localRuntime.list());
    } catch (error) {
      setProblem(message(error));
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const settings = await window.desktopAPI.settings.read();
      setRead(settings);
      setAgentPath(settings.agentPath);
      setProblem('');
    } catch (error) {
      setProblem(message(error));
    }
    await readRunning();
  }, [readRunning]);

  useEffect(() => {
    if (active) {
      void refresh();
    }
  }, [active, refresh]);

  // A runtime started or stopped elsewhere (the menu, a session): shown.
  useEffect(
    () => window.desktopAPI.localRuntime.onChanged(() => void readRunning()),
    [readRunning]
  );

  const turn = (name: SettingSwitch) => {
    if (!read) {
      return;
    }
    const next = !read[name];
    setRead({ ...read, [name]: next });
    setProblem('');
    window.desktopAPI.settings.setSwitch(name, next).catch(error => {
      // Refused: the switch says what is kept.
      setRead(current => (current ? { ...current, [name]: !next } : current));
      setProblem(message(error));
    });
  };

  const saveAgentPath = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!read) {
      return;
    }
    setBusy(true);
    setSaid('');
    setProblem('');
    try {
      const path = agentPath.trim();
      const agent = await window.desktopAPI.settings.setAgentPath(path);
      setRead({ ...read, agentPath: path, agent });
      setAgentPath(path);
      setSaid(path ? WORDS.agentPathSaved : WORDS.agentPathCleared);
    } catch (error) {
      setProblem(message(error));
    } finally {
      setBusy(false);
    }
  };

  const stop = async (runtime: LocalRuntimeInfo) => {
    setSaid('');
    setProblem('');
    try {
      await window.desktopAPI.localRuntime.stop(runtime.folder);
      setSaid(WORDS.stopped(runtime.folderName));
      await readRunning();
    } catch (error) {
      setProblem(message(error));
    }
  };

  const reveal = (path: string) => {
    window.desktopAPI.shell
      .reveal(path)
      .catch(error => setProblem(message(error)));
  };

  const here = sectionAt(SETTINGS_PLACE);
  const web = read?.services.web ?? '';

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
      }}
      data-testid="settings-page"
    >
      <PageHeader title={here?.label ?? ''} purpose={here?.purpose ?? ''} />
      <Box sx={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
        <Box sx={{ p: 4, maxWidth: 860, display: 'grid', gap: 4 }}>
          {problem ? (
            <Text as="p" role="alert" sx={{ m: 0, color: 'danger.fg' }}>
              {problem}
            </Text>
          ) : null}
          {said ? (
            <Text as="p" role="status" sx={{ m: 0, color: 'success.fg' }}>
              {said}
            </Text>
          ) : null}

          <Section
            id="appearance"
            title={WORDS.appearance}
            says={WORDS.appearanceSays}
          >
            <Row
              id="settings-color-mode"
              label={WORDS.colorMode}
              says={WORDS.colorModeSays}
            >
              <SegmentedControl
                aria-labelledby="settings-color-mode"
                size="small"
                onChange={index => setColorMode(COLOR_MODES[index].mode)}
              >
                {COLOR_MODES.map(one => (
                  <SegmentedControl.Button
                    key={one.mode}
                    selected={colorMode === one.mode}
                    data-color-mode={one.mode}
                  >
                    {one.label}
                  </SegmentedControl.Button>
                ))}
              </SegmentedControl>
            </Row>
            <Row id="settings-theme" label={WORDS.theme} says={WORDS.themeSays}>
              <Select
                aria-labelledby="settings-theme"
                value={theme}
                onChange={event =>
                  setTheme(event.target.value as ThemeVariant, false)
                }
              >
                {themeVariants.map(variant => (
                  <Select.Option key={variant} value={variant}>
                    {getThemeTokens(variant).label}
                  </Select.Option>
                ))}
              </Select>
            </Row>
          </Section>

          {read ? (
            <>
              <Section
                id="notifications"
                title={WORDS.notifications}
                says={WORDS.notificationsSays}
              >
                <Row
                  id="settings-approval-notifications"
                  label={WORDS.approvalNotifications}
                  says={WORDS.approvalNotificationsSays}
                >
                  <ToggleSwitch
                    size="small"
                    aria-labelledby="settings-approval-notifications"
                    checked={read.approvalNotifications}
                    onClick={() => turn('approvalNotifications')}
                  />
                </Row>
                <Row
                  id="settings-attention-sound"
                  label={WORDS.attentionSound}
                  says={WORDS.attentionSoundSays}
                >
                  <ToggleSwitch
                    size="small"
                    aria-labelledby="settings-attention-sound"
                    checked={read.attentionSound}
                    onClick={() => turn('attentionSound')}
                  />
                </Row>
              </Section>

              <Section
                id="runtime"
                title={WORDS.runtime}
                says={WORDS.runtimeSays}
              >
                <Box
                  as="form"
                  onSubmit={saveAgentPath}
                  sx={{
                    display: 'grid',
                    gap: 2,
                    pt: 3,
                    borderTop: '1px solid',
                    borderColor: 'border.muted',
                  }}
                >
                  <FormControl id="settings-agent-path">
                    <FormControl.Label>{WORDS.agentPath}</FormControl.Label>
                    <FormControl.Caption>
                      {WORDS.agentPathSays}
                    </FormControl.Caption>
                    <Box sx={{ display: 'flex', gap: 2, width: '100%' }}>
                      <TextInput
                        id="settings-agent-path"
                        aria-describedby="settings-agent-path-caption"
                        block
                        monospace
                        value={agentPath}
                        onChange={event => setAgentPath(event.target.value)}
                      />
                      <Button
                        type="submit"
                        disabled={busy || agentPath.trim() === read.agentPath}
                      >
                        {WORDS.agentPathSave}
                      </Button>
                    </Box>
                  </FormControl>
                  <Text
                    as="p"
                    data-testid="settings-agent-found"
                    sx={{
                      m: 0,
                      fontSize: 1,
                      color: read.agent.ok ? 'fg.muted' : 'attention.fg',
                    }}
                  >
                    {read.agent.ok
                      ? WORDS.agentFound(read.agent.path, read.agent.version)
                      : read.agent.sentence}
                  </Text>
                </Box>
                <Row id="settings-running" label={WORDS.running}>
                  {running.length === 0 ? (
                    <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
                      {WORDS.noneRunning}
                    </Text>
                  ) : (
                    <Box
                      as="ul"
                      aria-labelledby="settings-running"
                      sx={{
                        listStyle: 'none',
                        m: 0,
                        p: 0,
                        display: 'grid',
                        gap: 2,
                      }}
                    >
                      {running.map(runtime => (
                        <Box
                          as="li"
                          key={runtime.folder}
                          data-runtime={runtime.folder}
                          sx={{ display: 'flex', alignItems: 'center', gap: 2 }}
                        >
                          <Text sx={{ fontSize: 1 }}>{runtime.folderName}</Text>
                          <Mono>{runtime.url}</Mono>
                          <Button
                            size="small"
                            aria-label={`${WORDS.stop} ${runtime.folderName}`}
                            onClick={() => void stop(runtime)}
                          >
                            {WORDS.stop}
                          </Button>
                        </Box>
                      ))}
                    </Box>
                  )}
                </Row>
                <Row
                  id="settings-folders"
                  label={WORDS.folders}
                  says={WORDS.foldersSays}
                >
                  {read.folders.length === 0 ? (
                    <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
                      {WORDS.noFolder}
                    </Text>
                  ) : (
                    <Box
                      as="ul"
                      aria-labelledby="settings-folders"
                      sx={{
                        listStyle: 'none',
                        m: 0,
                        p: 0,
                        display: 'grid',
                        gap: 1,
                      }}
                    >
                      {read.folders.map(folder => (
                        <Box as="li" key={folder}>
                          <Mono>{folder}</Mono>
                        </Box>
                      ))}
                    </Box>
                  )}
                </Row>
              </Section>

              <Section
                id="storage"
                title={WORDS.storage}
                says={WORDS.storageSays}
              >
                <Row id="settings-user-data" label={WORDS.userData}>
                  <Mono>{read.userData}</Mono>
                  <Button
                    size="small"
                    aria-label={`${WORDS.reveal}: ${WORDS.userData}`}
                    onClick={() => reveal(read.userData)}
                  >
                    {WORDS.reveal}
                  </Button>
                </Row>
                <Row id="settings-file" label={WORDS.settingsFile}>
                  <Mono>{read.settingsFile}</Mono>
                </Row>
              </Section>

              <Section
                id="services"
                title={WORDS.services}
                says={WORDS.servicesSays}
              >
                <Box
                  as="dl"
                  sx={{
                    m: 0,
                    pt: 3,
                    borderTop: '1px solid',
                    borderColor: 'border.muted',
                    display: 'grid',
                    gridTemplateColumns: 'max-content 1fr',
                    columnGap: 4,
                    rowGap: 2,
                    alignItems: 'baseline',
                  }}
                >
                  {(
                    [
                      ['Sign-in (IAM)', read.services.iam],
                      ['Runtimes', read.services.runtimes],
                      ['Spaces', read.services.spacer],
                      ['Agents', read.services.aiAgents],
                      ['datalayer.ai', read.services.web],
                    ] as const
                  )
                    .filter(([, url]) => url)
                    .map(([label, url]) => (
                      <React.Fragment key={label}>
                        <Text as="dt" sx={{ fontSize: 1, color: 'fg.muted' }}>
                          {label}
                        </Text>
                        <Box as="dd" sx={{ m: 0, minWidth: 0 }}>
                          <Mono>{url}</Mono>
                        </Box>
                      </React.Fragment>
                    ))}
                </Box>
              </Section>

              <Section id="about" title={WORDS.about} says={WORDS.aboutSays}>
                <Row id="settings-version" label={WORDS.version}>
                  <Label data-testid="settings-version-value">
                    {read.version}
                  </Label>
                  <OpenOnWeb url={RELEASES_URL} label={WORDS.releases} />
                </Row>
              </Section>

              {isAuthenticated && web ? (
                <Section
                  id="account"
                  title={WORDS.account}
                  says={WORDS.accountSays}
                >
                  {ACCOUNT_WEB_LINKS.map(link => (
                    <Row
                      key={link.key}
                      id={`settings-web-${link.key}`}
                      label={link.label}
                      says={link.says}
                    >
                      <OpenOnWeb
                        url={webUrlOf(web, link.path)}
                        label={ACCOUNT_WORDS.profile.openOnWeb}
                      />
                    </Row>
                  ))}
                </Section>
              ) : null}
            </>
          ) : null}
        </Box>
      </Box>
    </Box>
  );
};

export default Settings;
