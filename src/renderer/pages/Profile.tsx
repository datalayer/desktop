/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Profile — who is signed in, as IAM says it: the picture, the name, the
 * handle and the email; the account (where it signs in from, since when,
 * its ID, its roles); the organizations and the teams. The first and the
 * last name are changed here, with the web's own route; the email, the
 * picture and the public profile are changed on the web, a click away.
 *
 * Read through the main process, which holds the token. Signed out the
 * page is emptied, and a read that answers after the sign-out is dropped:
 * the next person never sees the one before.
 *
 * @module renderer/pages/Profile
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Button,
  FormControl,
  Heading,
  IconButton,
  Label,
  Text,
  TextInput,
} from '@primer/react';
import { Box, Card, EntityAvatar } from '@datalayer/primer-addons';
import { SyncIcon } from '@primer/octicons-react';
import {
  ACCOUNT_WORDS,
  daySaid,
  namesAsked,
  type Profile as Person,
  type ProfileGroup,
  PROFILE_WEB_PATH,
  roleSaid,
} from '../../shared/account';
import { PROFILE_PLACE, sectionAt, webUrlOf } from '../../shared/navigation';
import OpenOnWeb from '../components/apps/OpenOnWeb';
import { avatarInitialOf, avatarSourceOf } from '../components/app/userAvatar';
import PageHeader from '../components/products/PageHeader';
import { useAccountReads } from '../hooks/useAccountReads';

const WORDS = ACCOUNT_WORDS.profile;

/** Props for {@link Profile}. */
export interface ProfileProps {
  isAuthenticated: boolean;
  /** Whether the page is the one shown: it reads when it comes in front. */
  active: boolean;
  /** The person's name changed: the header shows it too. */
  onRenamed?: (person: Person) => void;
}

const message = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const cardTitle = { fontSize: 1, m: 0, color: 'fg.muted', fontWeight: 600 };

/** One fact of the account: its name, then what it is. */
const Fact: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <>
    <Text as="dt" sx={{ fontSize: 1, color: 'fg.muted' }}>
      {label}
    </Text>
    <Text
      as="dd"
      sx={{ m: 0, fontSize: 1, minWidth: 0, overflowWrap: 'anywhere' }}
    >
      {children}
    </Text>
  </>
);

/** The organizations, or the teams. */
const Groups: React.FC<{
  title: string;
  groups: ProfileGroup[] | null;
  none: string;
  testId: string;
}> = ({ title, groups, none, testId }) => (
  <Card
    as="section"
    border
    shadow="none"
    aria-label={title}
    data-testid={testId}
    sx={{ p: 4, gap: 3 }}
  >
    <Heading as="h3" sx={cardTitle}>
      {title}
    </Heading>
    {groups === null ? (
      <Text as="p" sx={{ m: 0, fontSize: 1, color: 'fg.muted' }}>
        {WORDS.groupsUnread}
      </Text>
    ) : groups.length === 0 ? (
      <Text as="p" sx={{ m: 0, fontSize: 1, color: 'fg.muted' }}>
        {none}
      </Text>
    ) : (
      <Box
        as="ul"
        sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2 }}
      >
        {groups.map(group => (
          <Box as="li" key={group.uid || group.handle} sx={{ fontSize: 1 }}>
            <Text sx={{ fontWeight: 'semibold' }}>{group.name}</Text>
            <Text sx={{ color: 'fg.muted' }}>
              {group.organizationHandle
                ? ` · ${group.organizationHandle}/${group.handle}`
                : ` · ${group.handle}`}
            </Text>
          </Box>
        ))}
      </Box>
    )}
  </Card>
);

const Profile: React.FC<ProfileProps> = ({
  isAuthenticated,
  active,
  onRenamed,
}) => {
  const [person, setPerson] = useState<Person | null>(null);
  const [problem, setProblem] = useState('');
  const [reading, setReading] = useState(false);
  const [landing, setLanding] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [saving, setSaving] = useState(false);
  const [said, setSaid] = useState('');
  const [refused, setRefused] = useState('');

  const begin = useAccountReads(isAuthenticated);

  const show = useCallback((read: Person) => {
    setPerson(read);
    setFirstName(read.firstName);
    setLastName(read.lastName);
  }, []);

  const refresh = useCallback(async () => {
    const current = begin();
    setReading(true);
    setProblem('');
    try {
      const read = await window.desktopAPI.account.profile();
      // Signed out meanwhile: the profile is of the person before.
      if (current()) {
        show(read);
      }
    } catch (error) {
      if (current()) {
        setProblem(message(error));
      }
    } finally {
      if (current()) {
        setReading(false);
      }
    }
  }, [begin, show]);

  useEffect(() => {
    void window.desktopAPI.shell.landing().then(setLanding, () => undefined);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setPerson(null);
      setProblem('');
      setReading(false);
      setFirstName('');
      setLastName('');
      setSaving(false);
      setSaid('');
      setRefused('');
      return;
    }
    if (active) {
      void refresh();
    }
  }, [isAuthenticated, active, refresh]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaid('');
    const asked = namesAsked({ firstName, lastName });
    if (!asked.ok) {
      setRefused(asked.sentence);
      return;
    }
    setRefused('');
    setSaving(true);
    const current = begin();
    try {
      const read = await window.desktopAPI.account.rename(asked.names);
      if (current()) {
        show(read);
        setSaid(WORDS.saved);
        onRenamed?.(read);
      }
    } catch (error) {
      if (current()) {
        setRefused(message(error));
      }
    } finally {
      if (current()) {
        setSaving(false);
      }
    }
  };

  const here = sectionAt(PROFILE_PLACE);
  const unchanged =
    person !== null &&
    firstName.trim() === person.firstName &&
    lastName.trim() === person.lastName;

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
      }}
      data-testid="profile-page"
    >
      <PageHeader title={here?.label ?? ''} purpose={here?.purpose ?? ''}>
        {landing ? (
          <OpenOnWeb
            url={webUrlOf(landing, PROFILE_WEB_PATH)}
            label={WORDS.openOnWeb}
          />
        ) : null}
        <IconButton
          icon={SyncIcon}
          aria-label="Read your profile again"
          size="small"
          variant="invisible"
          disabled={!isAuthenticated || reading}
          onClick={() => void refresh()}
        />
      </PageHeader>
      <Box sx={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
        <Box sx={{ p: 4, maxWidth: 1080, display: 'grid', gap: 4 }}>
          {!isAuthenticated ? (
            <Text as="p" sx={{ m: 0, color: 'fg.muted' }}>
              {WORDS.signedOut}
            </Text>
          ) : problem ? (
            <Text as="p" role="alert" sx={{ m: 0, color: 'danger.fg' }}>
              {problem}
            </Text>
          ) : !person ? (
            <Text as="p" role="status" sx={{ m: 0, color: 'fg.muted' }}>
              {WORDS.reading}
            </Text>
          ) : (
            <>
              <Card
                as="section"
                border
                shadow="none"
                flexDirection="row"
                aria-label={WORDS.identity}
                data-testid="profile-identity"
                sx={{ p: 4, gap: 4, alignItems: 'center', flexWrap: 'wrap' }}
              >
                <EntityAvatar
                  src={avatarSourceOf(person.avatarUrl)}
                  alt=""
                  size={72}
                  shape="circle"
                  ground="emphasis"
                  sx={{ flexShrink: 0 }}
                >
                  {avatarInitialOf(person)}
                </EntityAvatar>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Heading as="h3" sx={{ fontSize: 4, m: 0 }}>
                    {person.displayName}
                  </Heading>
                  <Text sx={{ display: 'block', color: 'fg.muted' }}>
                    @{person.handle}
                  </Text>
                  {person.email ? (
                    <Text
                      sx={{ display: 'block', fontSize: 1, color: 'fg.muted' }}
                    >
                      {person.email}
                    </Text>
                  ) : null}
                </Box>
              </Card>

              <Box
                sx={{
                  display: 'grid',
                  gap: 4,
                  gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
                  alignItems: 'start',
                }}
              >
                <Card
                  as="section"
                  border
                  shadow="none"
                  aria-label={WORDS.names}
                  data-testid="profile-names"
                  sx={{ p: 4, gap: 3 }}
                >
                  <Heading as="h3" sx={cardTitle}>
                    {WORDS.names}
                  </Heading>
                  <Text as="p" sx={{ m: 0, fontSize: 1, color: 'fg.muted' }}>
                    {WORDS.namesSays}
                  </Text>
                  <Box
                    as="form"
                    onSubmit={save}
                    sx={{ display: 'grid', gap: 3 }}
                  >
                    <FormControl>
                      <FormControl.Label>{WORDS.firstName}</FormControl.Label>
                      <TextInput
                        block
                        value={firstName}
                        onChange={event => setFirstName(event.target.value)}
                      />
                    </FormControl>
                    <FormControl>
                      <FormControl.Label>{WORDS.lastName}</FormControl.Label>
                      <TextInput
                        block
                        value={lastName}
                        onChange={event => setLastName(event.target.value)}
                      />
                    </FormControl>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={saving || unchanged}
                      >
                        {WORDS.save}
                      </Button>
                      {refused ? (
                        <Text
                          role="alert"
                          sx={{ fontSize: 1, color: 'danger.fg' }}
                        >
                          {refused}
                        </Text>
                      ) : said ? (
                        <Text
                          role="status"
                          sx={{ fontSize: 1, color: 'success.fg' }}
                        >
                          {said}
                        </Text>
                      ) : null}
                    </Box>
                  </Box>
                  <Text as="p" sx={{ m: 0, fontSize: 0, color: 'fg.muted' }}>
                    {WORDS.webSays}
                  </Text>
                </Card>

                <Card
                  as="section"
                  border
                  shadow="none"
                  aria-label={WORDS.account}
                  data-testid="profile-account"
                  sx={{ p: 4, gap: 3 }}
                >
                  <Heading as="h3" sx={cardTitle}>
                    {WORDS.account}
                  </Heading>
                  <Box
                    as="dl"
                    sx={{
                      m: 0,
                      display: 'grid',
                      gridTemplateColumns: 'max-content 1fr',
                      columnGap: 4,
                      rowGap: 2,
                      alignItems: 'baseline',
                    }}
                  >
                    <Fact label={WORDS.handle}>{person.handle}</Fact>
                    {person.email ? (
                      <Fact label={WORDS.email}>{person.email}</Fact>
                    ) : null}
                    {person.origin ? (
                      <Fact label={WORDS.origin}>{person.origin}</Fact>
                    ) : null}
                    {daySaid(person.memberSince) ? (
                      <Fact label={WORDS.memberSince}>
                        {daySaid(person.memberSince)}
                      </Fact>
                    ) : null}
                    <Fact label={WORDS.uid}>
                      <Text sx={{ fontFamily: 'mono', fontSize: 0 }}>
                        {person.uid}
                      </Text>
                    </Fact>
                    <Fact label={WORDS.roles}>
                      {person.roles.length === 0 ? (
                        WORDS.noRole
                      ) : (
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                          {person.roles.map(role => (
                            <Label key={role} data-role={role}>
                              {roleSaid(role)}
                            </Label>
                          ))}
                        </Box>
                      )}
                    </Fact>
                  </Box>
                </Card>

                <Groups
                  title={WORDS.organizations}
                  groups={person.organizations}
                  none={WORDS.noOrganization}
                  testId="profile-organizations"
                />
                <Groups
                  title={WORDS.teams}
                  groups={person.teams}
                  none={WORDS.noTeam}
                  testId="profile-teams"
                />
              </Box>
            </>
          )}
        </Box>
      </Box>
    </Box>
  );
};

export default Profile;
