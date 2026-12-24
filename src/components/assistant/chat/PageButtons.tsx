/**
 * «افتح الطلبات» under Salem's bubble (seen-salem-chat-round2-task.md, item 10): the page a reply's data
 * comes from, as full-width buttons like «وريني وين», for someone allowed to open it (openRouteFor).
 */
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { openRouteFor, type AssistantAccess } from '../catalog';
import type { ToolResult } from '../types';
import { QuickReplies } from './QuickReplies';

export function pageRoutes(results: ToolResult[], access: AssistantAccess) {
  const seen = new Set<string>();
  return results.flatMap((r) => {
    if (!r.result || r.result.denied) return [];
    const route = openRouteFor(r.name, access);
    if (!route || seen.has(route.path)) return [];
    seen.add(route.path);
    return [route];
  });
}

export function PageButtons({ results, access, onNavigate }: { results: ToolResult[]; access: AssistantAccess; onNavigate: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const routes = pageRoutes(results, access);
  return (
    <QuickReplies
      variant="buttons"
      items={routes.map((r) => ({
        key: r.path,
        label: t('ai.open_in', { page: t(`ai.page.${r.page}`) }),
        onClick: () => { onNavigate(); navigate(r.path); },
      }))}
    />
  );
}
