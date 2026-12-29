/**
 * What the server says, in Salem's own words, when it cannot answer
 * (seen-assistant-salem-chat-task.md, phase 3 item 5): the plain Saudi dialect,
 * short, none of the formal phrases. The chat shows the refusals as they come
 * (chatRefusal.ts takes the server's own message).
 */
export const SALEM_ERRORS = {
  /** A provider failed: the reply stops with this line. */
  friendly: 'صار خطأ، جرّب مرة ثانية.',
  /** The platform switched the assistant off. */
  disabled: 'سالم موقّف شوي من إدارة سين.',
  /** Switched off for this shop. */
  disabledForShop: 'سالم موقّف لمحلكم شوي من إدارة سين.',
  /** The shop's owner has not turned it on yet. */
  optInRequired: 'سالم مقفل لين يشغّله صاحب المحل.',
  dailyLimit: 'خلصت رسائل اليوم، نكمل بكرة.',
  notConfigured: 'سالم لسا ما جهز، جرّب بعدين.',
  /** The month's budget is reached and the founder chose to stop (seen-assistant-admin-task.md, founder question 6). */
  budgetStopped: 'سالم متوقف مؤقتاً، نرجّعه قريب.',
} as const;
