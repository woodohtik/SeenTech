import React from 'react';

/**
 * A phone number on the screen (seen-full-live-audit-2026-12-02-task.md, T5).
 * In Arabic «+966500000101» was shown as «966500000101+»: the plus sign is
 * direction-neutral and moved to the other end. A number reads left to right
 * in every language, isolated from the text around it.
 */
export function PhoneText({ value, className }: { value: string | null | undefined; className?: string }) {
  if (!value) return null;
  return <bdi dir="ltr" className={className}>{value}</bdi>;
}
