import React from 'react';
import i18n from 'i18next';
import { lastShopName } from './shopName';
import { StateActions, StateBar, StateButton, StatePill, StateText, StateTitle } from './StateParts';
import StateScreen from './StateScreen';

/**
 * ErrorBoundary's full screens (seen-state-screens-task.md). The app under them is broken, or its files are out of
 * reach: no React context, the words from the small language file, and the scene only if it comes.
 */
const say = (key: string) => i18n.t(`errors.${key}`);
type Button = [label: string, onClick: () => void];

const Broken = ({ scene, tone, title, text, children, buttons = [] }: {
  scene: 'updating' | 'offline' | 'error'; tone: 'wait' | 'off' | 'bad'; title: string; text: string; children?: React.ReactNode;
  /** The first is the main one. */
  buttons?: Button[];
}) => (
  <StateScreen scene={scene} shopName={lastShopName()} role="alert">
    <StatePill tone={tone}>{say(`state.pill_${scene}`)}</StatePill>
    <StateTitle>{title}</StateTitle>
    <StateText>{text}</StateText>
    {children}
    {buttons.length > 0 && <StateActions>{buttons.map(([label, onClick], i) => <StateButton key={label} main={!i} onClick={onClick}>{say(label)}</StateButton>)}</StateActions>}
  </StateScreen>
);

/** A newer build: with its button, or already on its way by itself. */
export const UpdateState = ({ onUpdate }: { onUpdate?: () => void }) => (
  <Broken scene="updating" tone="wait" title={say('updating_system_title')} text={say(onUpdate ? 'updating_system_body' : 'updating')} buttons={onUpdate && [['update_button', onUpdate]]}>
    {!onUpdate && <StateBar />}
  </Broken>
);

export const OfflineState = ({ onPos }: { onPos: () => void }) => (
  <Broken scene="offline" tone="off" title={say('state.offline_title')} text={say('state.offline_text')} buttons={[['back_to_pos', onPos]]} />
);

export const ErrorState = ({ permission, message, eventId, error, onReload, onHome }: {
  permission: boolean;
  /** What is known of it; null: nothing more than that it happened. */
  message: string | null;
  eventId: string | null; error: Error | null; onReload: () => void; onHome: () => void;
}) => (
  <Broken scene="error" tone="bad" title={say(permission ? 'permission_error_title' : 'state.error_title')} text={message ?? say('state.error_text')} buttons={[['reload_system', onReload], ['back_home', onHome]]}>
    {eventId && <StateText>{say('state.error_number')} <bdi dir="ltr" data-error-id className="font-semibold text-content">{eventId}</bdi></StateText>}
    {import.meta.env.DEV && error && (
      <pre dir="ltr" className="m-0 max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-surface-muted p-4 text-left font-mono text-sm text-danger">{`${error.toString()}\n${error.stack ?? ''}`}</pre>
    )}
  </Broken>
);
