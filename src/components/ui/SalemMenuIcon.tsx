import React from 'react';
import { SalemAvatar } from '../assistant/chat/SalemAvatar';

/** Salem's own picture where a menu or a heading takes an icon (seen-own-icons-task.md: no robot, no sparkles). */
export function SalemMenuIcon({ size = 20, className }: { size?: number | string; className?: string }) {
  return <SalemAvatar size={Number(size) || 20} className={className} />;
}
