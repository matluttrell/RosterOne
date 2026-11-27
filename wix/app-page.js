// Page code for the proposed members-only /app page.
// Add an HTML Website component with ID rosterOne pointing to the exact deployed
// app HTTPS origin (no additional wrapper iframe), and a Text element appStatus.
// Component destination is fixed in the editor, never taken from a URL parameter.
import {launchRosterOne} from 'backend/rosterone.web';
import {authentication} from '@wix/site';

$w.onReady(()=>{
  let pending=false;
  let launched=false;
  $w('#appStatus').text='Connecting your RCYL account…';
  authentication.onLogout(()=>{
    $w('#rosterOne').postMessage({type:'ROSTERONE_LOGOUT'});
    $w('#appStatus').text='Signed out of RCYL.';
    launched=false;
  });
  $w('#rosterOne').onMessage(async event=>{
    if(event.data?.type==='ROSTERONE_CONNECTED'){
      $w('#appStatus').text='Your RCYL clubhouse is ready.';
      return;
    }
    if(event.data?.type!=='ROSTERONE_READY'||pending||launched)return;
    pending=true;
    try{
      const session=await launchRosterOne();
      $w('#rosterOne').postMessage({type:'ROSTERONE_LAUNCH',ticket:session.ticket});
      launched=true;
      $w('#appStatus').text='Sign-in sent to RosterOne. The app will confirm when it is ready.';
    }catch{
      $w('#appStatus').text='Unable to connect. Confirm you are signed in to RCYL, then reload this page.';
    }finally{
      pending=false;
    }
  });
});
