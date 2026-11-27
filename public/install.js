const installButton=document.querySelector('#install-app');
const help=document.querySelector('#install-help');
const connection=document.querySelector('#connection-state');
let promptEvent=null;
const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function updateInstall(){help.hidden=standalone();}
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();promptEvent=event;installButton.hidden=false;});
window.addEventListener('appinstalled',()=>{promptEvent=null;installButton.hidden=true;help.hidden=true;});
installButton.addEventListener('click',async()=>{
 if(!promptEvent)return;
 const pending=promptEvent;promptEvent=null;installButton.hidden=true;
 try{await pending.prompt();await pending.userChoice;}catch{help.open=true;}
 updateInstall();
});
function updateConnection(){connection.hidden=navigator.onLine!==false;}
window.addEventListener('online',updateConnection);
window.addEventListener('offline',updateConnection);
updateInstall();updateConnection();
