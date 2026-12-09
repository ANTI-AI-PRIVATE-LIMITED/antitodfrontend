import type { BillingOnboardingCall } from '../../api/services/billingService';

/** Validates an external meeting/booking URL before placing it in an href. */
export function safeExternalHttpUrl(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    /* ignore malformed URLs */
  }
  return null;
}

/** Formats an ISO timestamp for onboarding call UI in the viewer's local timezone. */
export function formatOnboardingCallTime(iso?: string | null): string | null {
  if (typeof iso !== 'string' || !iso.trim()) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
  } catch {
    return d.toISOString();
  }
}

export interface NormalizedOnboardingCall {
  status: 'scheduled' | 'cancelled' | 'unbooked';
  formattedTime: string | null;
  joinHref: string | null;
  bookHref: string | null;
  visible: boolean;
}

/** Normalizes BillingUsage.onboardingCall into safe display fields shared across views. */
export function normalizeOnboardingCall(call?: BillingOnboardingCall | null): NormalizedOnboardingCall {
  if (!call) {
    return {
      status: 'unbooked',
      formattedTime: null,
      joinHref: null,
      bookHref: null,
      visible: false,
    };
  }

  const joinHref = safeExternalHttpUrl(call.meetingLink);
  const bookHref = safeExternalHttpUrl(call.bookingUrl);
  const formattedTime = formatOnboardingCallTime(call.time);
  const status: NormalizedOnboardingCall['status'] =
    call.status === 'scheduled' ? 'scheduled' : call.status === 'cancelled' ? 'cancelled' : 'unbooked';

  return {
    status,
    formattedTime,
    joinHref,
    bookHref,
    visible: status === 'scheduled' || status === 'cancelled' || Boolean(bookHref),
  };
}
