// Fixed-origin, presentation-only bridge. Authentication remains in Games.
export const ZODIAC_ORIGIN='https://zodiac-grand-prix.vercel.app';
export const ZODIAC_URL=ZODIAC_ORIGIN+'/';
export function isVerifiedMember(state){return Boolean(state?.ready&&state?.user?.id&&state?.profile?.profile?.id&&!state.error)}
export function sessionPayload(state){return {type:'snowrealm:games-session',signedIn:isVerifiedMember(state)}}
export function isReadyMessage(event,frameWindow){return Boolean(frameWindow&&event?.source===frameWindow&&event?.origin===ZODIAC_ORIGIN&&event?.data?.type==='snowrealm:zodiac-ready')}
