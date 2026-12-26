import { INVITE_DAYS } from './CampaignSeats';

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** The token goes after `#`, which a browser never sends to a server. */
export function inviteUrl(appBase: string, token: string): string {
  return `${appBase}unirse#${token}`;
}

/** Null when it is not a token. */
export function inviteTokenFromHash(hash: string): string | null {
  const token = hash.startsWith('#') ? hash.slice(1) : hash;
  return TOKEN.test(token) ? token : null;
}

export function inviteMailto(campaignTitle: string, url: string): string {
  const subject = `Te invito a jugar a ${campaignTitle} en Bedian`;
  const body = `Te invito a sentarte a mi mesa de ${campaignTitle} en Bedian.\n\nEntra con este enlace: ${url}\n\nSolo funciona una vez y caduca en ${INVITE_DAYS} días.`;
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
