import api from '../client';
import { API_ENDPOINTS } from '../../config/config';

const SESSION_KEY = 'at_campaign_session_id';
const PAGEVIEW_FIRED_KEY = 'at_campaign_pageview_fired';
const REF_KEY = 'at_campaign_ref';

/** One id per browser tab session, so a refresh doesn't look like a new visitor. */
const getSessionId = (): string => {
  let id = sessionStorage.getItem(SESSION_KEY);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, id);
  }
  return id;
};

/** The campaign redirect appends `ref=<slug>`; persisted across tab navigation so login/signup steps never lose attribution. */
export const getCampaignRef = (): string | null => {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('ref');
    if (fromUrl) {
      sessionStorage.setItem(REF_KEY, fromUrl);
      return fromUrl;
    }
    return sessionStorage.getItem(REF_KEY);
  } catch {
    return new URLSearchParams(window.location.search).get('ref');
  }
};

const sendCampaignEvent = (slug: string, eventType: 'pageview' | 'signup'): void => {
  api
    .post(API_ENDPOINTS.TRACK_CAMPAIGN_EVENT, { slug, eventType, sessionId: getSessionId() })
    .catch(() => {
      /* best effort — never blocks the page or the signup flow */
    });
};

/** Fires at most once per tab session, since the landing page can re-render. */
export const trackCampaignPageview = (): void => {
  const slug = getCampaignRef();
  if (!slug || sessionStorage.getItem(PAGEVIEW_FIRED_KEY) === slug) return;
  sessionStorage.setItem(PAGEVIEW_FIRED_KEY, slug);
  sendCampaignEvent(slug, 'pageview');
};

export const trackCampaignSignup = (): void => {
  const slug = getCampaignRef();
  if (!slug) return;
  sendCampaignEvent(slug, 'signup');
};
