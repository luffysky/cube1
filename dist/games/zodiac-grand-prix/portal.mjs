import {initLocalization} from '../spinrealm/i18n.mjs';
import {initMemberUI} from '../spinrealm/member-ui.mjs';
import {subscribeMember,memberState} from '../spinrealm/member-client.mjs';
import {ZODIAC_URL,ZODIAC_ORIGIN,isVerifiedMember,sessionPayload,isReadyMessage} from './portal-contract.mjs';
const $=id=>document.getElementById(id);
const frame=$('zodiac-frame'),play=$('zodiac-play'),label=$('zodiac-member-label'),note=$('zodiac-member-note');
let playing=false;
initLocalization();
const ui=initMemberUI({mount:document.querySelector('.site-header')});
function send(){if(playing&&frame.contentWindow)frame.contentWindow.postMessage(sessionPayload(memberState()),ZODIAC_ORIGIN)}
function render(state){const verified=isVerifiedMember(state),name=verified?state.profile.profile.nickname||'Games 會員':state?.user?'會員資料待確認':'遊客';
label.textContent=!state.ready?'正在確認 Games 帳號…':verified?'已登入：'+name:state.error?'暫時無法確認會員資料':state.user?'已登入，正在核對玩家資料':'尚未登入・可遊客試玩';
note.textContent=verified?'沿用 Games 帳號。此 Alpha 尚未接會員存檔、商城或排位。':'登入 SnowRealm Games 後可使用平台玩家中心；不需要遊戲專屬帳號。';
$('zodiac-play-member').textContent=name;send();}
subscribeMember(render);
$('zodiac-account').onclick=()=>ui.open('account');
$('zodiac-launch').onclick=()=>{if(playing)return;playing=true;try{localStorage.setItem('snowrealm.recent.v1',JSON.stringify({id:'zodiac-grand-prix',at:Date.now()}))}catch{}play.hidden=false;document.body.classList.add('zodiac-playing');frame.src=ZODIAC_URL;frame.focus()};
$('zodiac-close').onclick=()=>{playing=false;frame.removeAttribute('src');play.hidden=true;document.body.classList.remove('zodiac-playing');if(document.fullscreenElement===play)document.exitFullscreen?.().catch(()=>{});$('zodiac-launch').focus()};
$('zodiac-fullscreen').onclick=async()=>{try{if(document.fullscreenElement===play)await document.exitFullscreen();else if(play.requestFullscreen)await play.requestFullscreen();else $('siteToast').textContent='此瀏覽器不支援全螢幕，請橫向遊玩。'}catch{}};
frame.addEventListener('load',send);window.addEventListener('message',e=>{if(playing&&isReadyMessage(e,frame.contentWindow))send()});
