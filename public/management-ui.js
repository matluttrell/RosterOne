export function createManagementUI({getData,modal,api,announce,escape:e}){
 const submit=label=>`<div class="actions"><button type="submit" class="primary">${label}</button></div>`;
 return {
  program(){
   modal('Create a program',`<form><div class="form-grid"><label>Program name<input name="name" maxlength="100" required placeholder="10U Baseball"></label><label>Season<input name="season" maxlength="100" required placeholder="Spring 2027"></label><label>Sport<select name="sport"><option>Baseball</option><option>Softball</option><option>T-ball</option></select></label><label>Age cutoff date<input name="cutoff" type="date" required></label><label>Minimum age<input name="minAge" type="number" min="3" max="22" value="8" required></label><label>Maximum age<input name="maxAge" type="number" min="3" max="22" value="10" required></label><label>Program capacity<input name="capacity" type="number" min="1" max="500" value="24" required></label></div><p class="muted">Starts with registration closed. This pilot creates free programs only. Open registration when the details are ready.</p>${submit('Create program')}</form>`,async f=>{
    await api('/api/programs',{...Object.fromEntries(f),minAge:Number(f.get('minAge')),maxAge:Number(f.get('maxAge')),capacity:Number(f.get('capacity'))});announce('Program created with registration closed.');
   });
  },
  team(){
   const data=getData();if(!data.programs.length){announce('Create a program first.',true);return;}
   modal('Create a team',`<form><div class="form-grid"><label>Team name<input name="name" maxlength="100" required></label><label>Program<select name="programId">${data.programs.map(p=>`<option value="${e(p.id)}">${e(p.name)} · ${e(p.season)}</option>`).join('')}</select></label><label>Roster capacity<input name="capacity" type="number" min="1" max="50" value="12" required></label></div>${submit('Create team')}</form>`,async f=>{await api('/api/teams',{...Object.fromEntries(f),capacity:Number(f.get('capacity'))});announce('Team created and available in the draft room.');});
  },
  async staff(){
   const data=getData(),directory=await api('/api/staff');
   if(!data.teams.length){announce('Create a team first.',true);return;}
   modal('Assign a team coach',`<form><label>League member<select name="userId">${directory.members.filter(m=>m.active).map(m=>`<option value="${e(m.id)}">${e(m.name)} · ${e(m.member_id)}</option>`).join('')}</select></label><label class="section-gap">Team<select name="teamId">${data.teams.map(t=>`<option value="${e(t.id)}">${e(t.name)}</option>`).join('')}</select></label><p class="muted">This grants coaching access to the selected team. Verify the member identity before saving. Family access is retained.</p>${submit('Assign coach')}</form>`,async f=>{await api('/api/staff',Object.fromEntries(f));announce('Coach assigned to the team.');});
  },
  async uniforms(programId){
   const rows=await api('/api/uniforms?programId='+encodeURIComponent(programId));
   modal('Uniform size totals',`<p class="muted">Active registrations only; excludes waitlisted and withdrawn athletes. Verify final counts before ordering.</p><table><thead><tr><th>Jersey size</th><th>Quantity</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${e(r.size)}</td><td>${r.quantity}</td></tr>`).join('')||'<tr><td colspan="2">No active registrations.</td></tr>'}</tbody></table>`);
  }
 };
}
