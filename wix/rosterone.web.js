// Install as backend/rosterone.web.js on the existing RCYL Wix site.
// Adapter prepared from the official docs in wix/README.txt; not executed in Wix yet.
import {Permissions, webMethod} from 'wix-web-module';
import {currentMember} from 'wix-members-backend';
import {secrets} from '@wix/secrets';
import {auth} from '@wix/essentials';
import {fetch} from 'wix-fetch';

const SITE_ID='2f08a4e3-8852-453d-8d94-c8a72b999b35';
const getSecretValue=auth.elevate(secrets.getSecretValue);

export const launchRosterOne=webMethod(Permissions.SiteMember,async()=>{
  // Never accept memberId, roles, household IDs, or a destination URL from a browser.
  const member=await currentMember.getMember();
  if(!member?._id||member.status!=='APPROVED')throw new Error('An approved RCYL member account is required.');
  const [originSecret,keySecret]=await Promise.all([
    getSecretValue('ROSTERONE_ORIGIN'),
    getSecretValue('ROSTERONE_BRIDGE_KEY')
  ]);
  const origin=new URL(originSecret.value);
  if(origin.protocol!=='https:'||origin.username||origin.password||origin.search||origin.hash||origin.pathname!=='/')throw new Error('RosterOne hosting is not configured correctly.');
  if(typeof keySecret.value!=='string'||keySecret.value.length<32)throw new Error('RosterOne integration is not configured.');
  const response=await fetch(origin.origin+'/api/wix/launch',{
    method:'post',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+keySecret.value},
    body:JSON.stringify({siteId:SITE_ID,memberId:member._id})
  });
  if(!response.ok)throw new Error('RosterOne could not start your session. Please try again.');
  const result=await response.json();
  if(typeof result.ticket!=='string'||!Number.isFinite(result.expiresAt))throw new Error('Invalid sign-in response.');
  // One-use ticket only. No shared secret, personal profile, or app role crosses this boundary.
  return {ticket:result.ticket,expiresAt:result.expiresAt};
});
