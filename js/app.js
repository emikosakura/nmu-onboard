"use strict";
    /* ================================================================
       NMU OnBoard — interactive prototype (demo data, in-memory)
       ================================================================ */
    var STAGES = ["Intake","Document Collection","Review","Approval","Complete"];

    var PEOPLE = {
      dana:   {id:"dana",   name:"Dana Kim",   short:"Dana K.",  initials:"DK", color:"#0f766e"},
      sam:    {id:"sam",    name:"Sam Okafor", short:"Sam O.",   initials:"SO", color:"#149a8c"},
      marcus: {id:"marcus", name:"Marcus L.",  short:"Marcus L.",initials:"ML", color:"#dd8a1d"},
      priya:  {id:"priya",  name:"Priya Nair", short:"Priya N.", initials:"PN", color:"#7c5cbf"},
      elena:  {id:"elena",  name:"Elena R.",   short:"Elena R.", initials:"ER", color:"#5b7186"},
      host:   {id:"host",   name:"Host Partner",short:"Host",    initials:"HP", color:"#8a6d3b"}
    };

    var ROLES = {
      pm:     {key:"pm", person:"dana", label:"Program Manager",
               blurb:"Full access. Sees every project, creates new launches from site-type templates, assigns work, sends reminders, and manages settings in Admin.",
               can:{create:true, admin:true, mywork:true, reminders:true, editAll:true, addTask:true, notes:true}},
      member: {key:"member", person:"priya", label:"Team Member",
               blurb:"Lands on My Work — only the tasks assigned to Priya. Can check off her own tasks and open any project to view its detail, but can't create projects or open Admin.",
               can:{create:false, admin:false, mywork:true, reminders:true, editAll:false, addTask:false, notes:true}},
      viewer: {key:"viewer", person:"host", label:"Host Partner · Viewer",
               blurb:"Read-only. A partner-site host who can follow their onboarding progress in All Projects — no editing, no internal admin, no other sites' work lists.",
               can:{create:false, admin:false, mywork:false, reminders:false, editAll:false, addTask:false, notes:false}}
    };

    var PROFILES = {
      community:  {label:"Community pool",   durations:{"Intake":5, "Document Collection":14,"Review":7, "Approval":5, "Complete":3}},
      city:       {label:"City partner",     durations:{"Intake":7, "Document Collection":18,"Review":10,"Approval":7, "Complete":3}},
      multibranch:{label:"Multi-branch",     durations:{"Intake":10,"Document Collection":21,"Review":10,"Approval":7, "Complete":4}},
      school:     {label:"School district",  durations:{"Intake":7, "Document Collection":21,"Review":14,"Approval":7, "Complete":3}},
      center:     {label:"Community center", durations:{"Intake":5, "Document Collection":10,"Review":7, "Approval":5, "Complete":3}},
      youth:      {label:"Youth partner",    durations:{"Intake":5, "Document Collection":12,"Review":7, "Approval":5, "Complete":3}}
    };

    var TASK_TEMPLATES = {
      "Intake":["Collect partner intake form","Confirm site profile","Schedule intro call with site lead"],
      "Document Collection":["Collect signed MOU","Upload insurance certificate","Collect facility use agreement","Verify instructor certifications"],
      "Review":["Review onboarding documents","Review site safety plan","Resolve open document gaps"],
      "Approval":["Collect partner approvals","Final partner sign-off","Confirm launch schedule"],
      "Complete":["Send family welcome packets","Confirm final handoff","Archive project record"]
    };

    /* ---------- date helpers (demo "today" is fixed for a stable rehearsal) ---------- */
    var TODAY = new Date();
    TODAY.setHours(0, 0, 0, 0);
    function d(iso){ var p=iso.split("-"); return new Date(+p[0],+p[1]-1,+p[2]); }
    function iso(dt){ return dt.getFullYear()+"-"+String(dt.getMonth()+1).padStart(2,"0")+"-"+String(dt.getDate()).padStart(2,"0"); }
    function addDays(dt,n){ var x=new Date(dt); x.setDate(x.getDate()+n); return x; }
    function fmt(dt){
      return dt.toLocaleDateString("en-US", {
        month: "numeric",
        day: "numeric",
        year: "2-digit"
      });
    }
    function fmtFull(dt){ return dt.toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"}); }
    function fmtYr(dt){ return dt.toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}); }
    function daysBetween(a,b){ return Math.round((b-a)/86400000); }

    /* Backward-compute stage windows from a launch date + profile durations.
       The Complete stage ends on launch day; every earlier stage ends the
       day before the next one begins. */
    function stageWindows(profileKey, launchIso){
      var prof = PROFILES[profileKey], launch = d(launchIso), wins = {}, end = launch;
      for (var i = STAGES.length-1; i>=0; i--){
        var dur = prof.durations[STAGES[i]];
        var start = addDays(end, -(dur-1));
        wins[STAGES[i]] = {start: iso(start), end: iso(end), days: dur};
        end = addDays(start, -1);
      }
      return wins;
    }
    function totalDays(profileKey){ var t=0; for (var s in PROFILES[profileKey].durations) t+=PROFILES[profileKey].durations[s]; return t; }

    /* ---------- seed data ---------- */
    var _tid = 0;
    function T(title, stage, who, due, pri, done, extra){
      var t = {id:"t"+(++_tid), title:title, stage:stage, who:who, due:due, pri:pri, done:!!done,
               started:false, blocked:false, note:"", doc:null, comments:[]};
      if (extra) for (var k in extra) t[k]=extra[k];
      return t;
    }
    function P(o){ o.windows = stageWindows(o.profile, o.launch); return o; }

    var projects = [
      P({ id:"lakeside", name:"Lakeside Swim Academy", cohort:"Fall 2026 cohort", profile:"community",
        owner:"sam", launch:"2026-11-14", atRisk:false,
        note:"Site prefers morning sessions. Keep all approvals in this record so nothing is lost if ownership changes mid-cycle.",
        docs:[{name:"Lakeside — Signed MOU.pdf", meta:"Google Drive"},{name:"Insurance Certificate 2026.pdf", meta:"Google Drive"}],
        actual:{"Intake":"2026-10-03","Document Collection":"2026-10-17"},
        activity:[
          {who:"priya", text:"uploaded Insurance Certificate 2026.pdf", when:"2h ago"},
          {who:"sam", text:"moved project to Review", when:"Yesterday"},
          {who:"dana", text:"created the project from the Community pool template", when:"Sep 29"}],
        tasks:[
          T("Collect partner intake form","Intake","sam","2026-09-30","Medium",true),
          T("Confirm site profile","Intake","sam","2026-10-01","Medium",true),
          T("Schedule intro call with site lead","Intake","priya","2026-10-02","Low",true),
          T("Collect signed MOU","Document Collection","sam","2026-10-08","High",true),
          T("Upload insurance certificate","Document Collection","priya","2026-10-12","Medium",true),
          T("Collect facility use agreement","Document Collection","sam","2026-10-14","Medium",true),
          T("Verify instructor certifications","Document Collection","elena","2026-10-15","High",true),
          T("Collect W-9 form","Document Collection","priya","2026-10-16","Low",true),
          T("Collect signed agreements","Review","sam","2026-11-05","High",false,{started:true, note:"Check the signed MOU and insurance certificate against the intake checklist before the review call. Flag anything missing in the project record so it carries into the handoff.", doc:{name:"Lakeside — Onboarding Packet.pdf", meta:"Google Drive · updated 2h ago"}, comments:[
            {who:"priya", when:"Yesterday", text:"Insurance cert is in Drive — still waiting on the signed MOU from Lakeside."},
            {who:"sam", when:"Today, 9:12 AM", text:"Thanks — I'll review both this afternoon and update the checklist."}]}),
          T("Review onboarding documents","Review","sam","2026-11-06","High",false,{started:true}),
          T("Upload signed agreement","Review","priya","2026-11-07","Medium",false,{started:true}),
          T("Final approval & sign-off","Approval","dana","2026-11-11","High",false),
          T("Archive handoff record","Complete","sam","2026-11-14","Low",false)
        ]}),
      P({ id:"rainier", name:"Rainier Beach Pool", cohort:"Fall 2026 cohort", profile:"city",
        owner:"marcus", launch:"2026-11-07", atRisk:true,
        note:"City approval is the long pole — the partner sign-off has slipped twice. Escalate to Dana if it isn't in by Nov 4.",
        docs:[{name:"Rainier Beach — City MOU.pdf", meta:"Google Drive"},{name:"Facility Use Agreement.pdf", meta:"Google Drive"}],
        actual:{"Intake":"2026-09-19","Document Collection":"2026-10-08","Review":"2026-10-19"},
        activity:[
          {who:"marcus", text:"flagged the project At Risk — partner sign-off pending", when:"Yesterday"},
          {who:"dana", text:"sent a reminder to the city partner contact", when:"2 days ago"}],
        tasks:[
          T("Collect partner intake form","Intake","marcus","2026-09-12","Medium",true),
          T("Confirm site profile","Intake","marcus","2026-09-14","Medium",true),
          T("Schedule intro call with site lead","Intake","sam","2026-09-16","Low",true),
          T("Verify site contact details","Intake","elena","2026-09-18","Low",true),
          T("Collect signed MOU","Document Collection","marcus","2026-09-25","High",true),
          T("Upload insurance certificate","Document Collection","priya","2026-09-29","Medium",true),
          T("Collect facility use agreement","Document Collection","marcus","2026-10-01","High",true),
          T("Verify instructor certifications","Document Collection","elena","2026-10-03","Medium",true),
          T("Collect W-9 form","Document Collection","marcus","2026-10-05","Low",true),
          T("Collect lifeguard roster","Document Collection","sam","2026-10-07","Medium",true),
          T("Review onboarding documents","Review","marcus","2026-10-12","High",true),
          T("Review site safety plan","Review","elena","2026-10-14","High",true),
          T("Resolve open document gaps","Review","marcus","2026-10-16","Medium",true),
          T("Check compliance checklist","Review","sam","2026-10-18","Medium",true),
          T("Collect partner approvals","Approval","marcus","2026-10-24","High",true),
          T("Confirm launch schedule","Approval","marcus","2026-10-27","Medium",true),
          T("Final partner sign-off","Approval","marcus","2026-10-30","High",false,{blocked:true, note:"Waiting on the city partner's final signature. Two follow-ups sent.", comments:[{who:"dana", when:"Yesterday", text:"If this isn't signed by Nov 4, I'll call the city contact directly."}]}),
          T("Send family welcome packets","Complete","priya","2026-11-05","Medium",false),
          T("Confirm final handoff","Complete","marcus","2026-11-07","High",false)
        ]}),
      P({ id:"ymca", name:"YMCA of Greater Seattle", cohort:"Winter 2026 cohort", profile:"multibranch",
        owner:"priya", launch:"2026-12-04", atRisk:false,
        note:"Multi-branch rollout: three branches share one record; branch leads join the kickoff. Docs are collected per branch but tracked here.",
        docs:[{name:"YMCA — Branch Roster.xlsx", meta:"Google Drive"}],
        actual:{"Intake":"2026-10-24"},
        activity:[
          {who:"priya", text:"completed the Intake stage", when:"Oct 24"},
          {who:"dana", text:"added the Multi-branch template (52-day runway)", when:"Oct 13"}],
        tasks:[
          T("Collect partner intake form","Intake","priya","2026-10-15","Medium",true),
          T("Confirm site profile","Intake","priya","2026-10-17","Medium",true),
          T("Schedule intro call with site lead","Intake","sam","2026-10-20","Low",true),
          T("Collect branch lead contacts","Intake","priya","2026-10-22","Medium",true),
          T("Verify site contact details","Intake","elena","2026-10-23","Low",true),
          T("Schedule kickoff meeting","Document Collection","priya","2026-11-04","Medium",false,{started:true}),
          T("Collect signed MOU","Document Collection","priya","2026-11-10","High",false),
          T("Upload insurance documents","Document Collection","priya","2026-11-13","Medium",false),
          T("Collect facility use agreement","Document Collection","sam","2026-11-17","Medium",false),
          T("Verify instructor certifications","Document Collection","elena","2026-11-20","High",false),
          T("Review onboarding documents","Review","priya","2026-11-25","High",false),
          T("Final partner sign-off","Approval","dana","2026-12-01","High",false),
          T("Confirm final handoff","Complete","priya","2026-12-04","Medium",false)
        ]}),
      P({ id:"westside", name:"Westside Aquatic Center", cohort:"Winter 2026 cohort", profile:"community",
        owner:"priya", launch:"2026-11-21", atRisk:true,
        note:"Insurance certificate expired in October — the renewal is the blocker for the whole Document Collection stage.",
        docs:[{name:"Westside — Signed MOU.pdf", meta:"Google Drive"}],
        actual:{"Intake":"2026-10-10"},
        activity:[
          {who:"priya", text:"flagged the project At Risk — insurance renewal overdue", when:"3 days ago"},
          {who:"elena", text:"uploaded the signed MOU", when:"Oct 9"}],
        tasks:[
          T("Collect partner intake form","Intake","priya","2026-10-03","Medium",true),
          T("Confirm site profile","Intake","priya","2026-10-05","Medium",true),
          T("Schedule intro call with site lead","Intake","sam","2026-10-07","Low",true),
          T("Verify site contact details","Intake","elena","2026-10-09","Low",true),
          T("Upload insurance documents","Document Collection","priya","2026-10-28","High",false,{started:true, note:"The site's certificate expired Oct 15. Renewal requested from their facilities lead on Oct 24."}),
          T("Collect signed MOU","Document Collection","elena","2026-10-20","High",true),
          T("Collect facility use agreement","Document Collection","priya","2026-11-08","Medium",false),
          T("Verify instructor certifications","Document Collection","elena","2026-11-11","Medium",false),
          T("Review site safety plan","Review","priya","2026-11-15","High",false),
          T("Final approval & sign-off","Approval","dana","2026-11-19","High",false),
          T("Confirm final handoff","Complete","priya","2026-11-21","Medium",false)
        ]}),
      P({ id:"cascade", name:"Cascade Aquatics Center", cohort:"Winter 2026 cohort", profile:"school",
        owner:"elena", launch:"2026-12-11", atRisk:false,
        note:"School district site — background-check paperwork runs through the district office and takes the full 21 days. Don't compress this stage.",
        docs:[],
        actual:{},
        activity:[{who:"elena", text:"created the project from the School district template", when:"Oct 27"}],
        tasks:[
          T("Collect partner intake form","Intake","elena","2026-10-29","Medium",true),
          T("Send intake packet","Intake","elena","2026-10-30","Low",true),
          T("Confirm site profile","Intake","elena","2026-11-03","Medium",false,{started:true}),
          T("Schedule intro call with site lead","Intake","elena","2026-11-05","Medium",false),
          T("Verify district contact details","Intake","sam","2026-11-06","Low",false),
          T("Collect signed MOU","Document Collection","elena","2026-11-16","High",false),
          T("Upload insurance certificate","Document Collection","priya","2026-11-20","Medium",false),
          T("Collect district background-check forms","Document Collection","elena","2026-11-27","High",false),
          T("Collect facility use agreement","Document Collection","elena","2026-12-01","Medium",false),
          T("Review onboarding documents","Review","elena","2026-12-05","High",false),
          T("Review site safety plan","Review","sam","2026-12-07","Medium",false),
          T("Final district sign-off","Approval","dana","2026-12-09","High",false),
          T("Confirm final handoff","Complete","elena","2026-12-11","Medium",false)
        ]}),
      P({ id:"northgate", name:"Northgate Community Pool", cohort:"Summer 2026 cohort", profile:"city",
        owner:"sam", launch:"2026-10-17", atRisk:false,
        note:"Launched Oct 17. Handoff archived — this record is the reference example for a clean run.",
        docs:[{name:"Northgate — Signed MOU.pdf", meta:"Google Drive"},{name:"Northgate — Handoff Summary.pdf", meta:"Google Drive"}],
        actual:{"Intake":"2026-09-08","Document Collection":"2026-09-29","Review":"2026-10-06","Approval":"2026-10-14","Complete":"2026-10-17"},
        activity:[
          {who:"sam", text:"archived the handoff — project complete", when:"Oct 17"},
          {who:"dana", text:"approved the final sign-off", when:"Oct 14"}],
        tasks:[
          T("Collect partner intake form","Intake","sam","2026-09-04","Medium",true),
          T("Confirm site profile","Intake","sam","2026-09-08","Medium",true),
          T("Collect signed MOU","Document Collection","sam","2026-09-15","High",true),
          T("Upload insurance certificate","Document Collection","priya","2026-09-22","Medium",true),
          T("Collect facility use agreement","Document Collection","sam","2026-09-29","High",true),
          T("Review onboarding documents","Review","sam","2026-10-02","High",true),
          T("Review site safety plan","Review","elena","2026-10-06","Medium",true),
          T("Final partner sign-off","Approval","sam","2026-10-14","High",true),
          T("Send family welcome packets","Complete","priya","2026-10-15","Medium",true),
          T("Confirm final handoff","Complete","sam","2026-10-17","High",true)
        ]}),
      P({ id:"southpark", name:"South Park Community Center", cohort:"Winter 2026 cohort", profile:"center",
        owner:"marcus", launch:"2026-11-27", atRisk:false,
        note:"Center director asked for a single point of contact — route everything through Marcus.",
        docs:[{name:"South Park — Facility Agreement.pdf", meta:"Google Drive"}],
        actual:{"Intake":"2026-10-14","Document Collection":"2026-10-26"},
        activity:[
          {who:"marcus", text:"moved project to Review", when:"Oct 26"},
          {who:"elena", text:"uploaded the facility agreement", when:"Oct 25"}],
        tasks:[
          T("Collect partner intake form","Intake","marcus","2026-10-08","Medium",true),
          T("Confirm site profile","Intake","marcus","2026-10-10","Medium",true),
          T("Schedule intro call with site lead","Intake","sam","2026-10-13","Low",true),
          T("Collect signed MOU","Document Collection","marcus","2026-10-17","High",true),
          T("Upload insurance certificate","Document Collection","priya","2026-10-20","Medium",true),
          T("Collect facility use agreement","Document Collection","elena","2026-10-23","Medium",true),
          T("Verify instructor certifications","Document Collection","marcus","2026-10-25","High",true),
          T("Review site safety plan","Review","marcus","2026-11-06","High",false,{started:true}),
          T("Review onboarding documents","Review","marcus","2026-11-09","High",false),
          T("Resolve open document gaps","Review","elena","2026-11-12","Medium",false),
          T("Final approval & sign-off","Approval","dana","2026-11-24","High",false),
          T("Confirm final handoff","Complete","marcus","2026-11-27","Medium",false)
        ]}),
      P({ id:"bellevue", name:"Bellevue Boys & Girls Club", cohort:"Spring 2027 cohort", profile:"youth",
        owner:"elena", launch:"2026-12-18", atRisk:false,
        note:"New youth partner for Spring 2027. Intake packet goes out once the site profile is confirmed with their programs director.",
        docs:[],
        actual:{},
        activity:[{who:"dana", text:"created the project from the Youth partner template", when:"Oct 30"}],
        tasks:[
          T("Collect partner intake form","Intake","elena","2026-10-31","Medium",true),
          T("Send intake packet","Intake","elena","2026-11-04","Medium",false,{started:true}),
          T("Confirm site profile","Intake","elena","2026-11-06","Medium",false),
          T("Schedule intro call with site lead","Intake","sam","2026-11-09","Low",false),
          T("Collect signed MOU","Document Collection","elena","2026-11-18","High",false),
          T("Upload insurance certificate","Document Collection","priya","2026-11-23","Medium",false),
          T("Verify staff background checks","Document Collection","elena","2026-11-27","High",false),
          T("Review onboarding documents","Review","elena","2026-12-04","High",false),
          T("Final partner sign-off","Approval","dana","2026-12-14","High",false),
          T("Confirm final handoff","Complete","elena","2026-12-18","Medium",false)
        ]})
    ];

    var demoProjects = projects;    

    /* ---------- derived state ---------- */
    function projProgress(p){ if(!p.tasks.length) return 0; var dn=p.tasks.filter(function(t){return t.done}).length; return Math.round(dn/p.tasks.length*100); }
    function projStageIdx(p){
      for (var i=0;i<STAGES.length;i++){
        var st = p.tasks.filter(function(t){return t.stage===STAGES[i]});
        if (st.length && st.some(function(t){return !t.done})) return i;
      }
      return STAGES.length-1; /* all tasks done (or empty final stages) -> Complete */
    }
    function projStage(p){ return STAGES[projStageIdx(p)]; }
    function projComplete(p){ return p.tasks.length>0 && p.tasks.every(function(t){return t.done}); }
    function projStatus(p){
      if (projComplete(p)) return "Completed";

      var hasOverdueTasks = p.tasks.some(function(t){
        return !t.done && t.due && d(t.due) < TODAY;
      });

      return (hasOverdueTasks || p.atRisk) ? "At Risk" : "On Track";
    }
    function projNextStep(p){
      var open = p.tasks.filter(function(t){return !t.done});
      if (!open.length) return "Handoff archived";
      open.sort(function(a,b){ return a.due<b.due?-1:1; });
      return open[0].title;
    }
    function taskStatus(t){
      if (t.done) return "Completed";
      if (t.blocked) return "Blocked";
      if (d(t.due) < TODAY) return "Overdue";
      if (t.started) return "In Progress";
      return "Not Started";
    }
    function findProj(id){ return projects.filter(function(p){return p.id===id})[0]; }
    function findTask(p, tid){ return p.tasks.filter(function(t){return t.id===tid})[0]; }
    function allTasks(){ var out=[]; projects.forEach(function(p){ p.tasks.forEach(function(t){ out.push({p:p,t:t}); }); }); return out; }

    /* ---------- app state ---------- */
    var state = {
      role:null, view:"projects",
      selectedAirtableRole:"Program Manager",
      selectedProject:"lakeside", selectedTask:null,
      statusFilter:"All statuses", search:"", myFilter:"All",
      myRegion:"All", myState:"All", myCity:"All",
      histProject:"northgate", sentReminders:{}, lastSync:"Nov 3, 8:42 AM",
      addTaskOpen:false
    };
    function role(){ return ROLES[state.role]; }
    function me(){
      if(state.role === "member" && state.selectedAirtableRole){
        return {
          ...PEOPLE[role().person],
          name: state.selectedAirtableRole
        };
      }

      return PEOPLE[role().person];
    }

    function canToggle(t){
      if (!state.role) return false;

      // Program Managers can update all tasks
      if (role().can.editAll) return true;

      // Team Members can update tasks assigned to their Airtable role
      if (state.role === "member") {
        return (t.assignedRoles || []).includes(state.selectedAirtableRole);
      }

      // Host Partners cannot update tasks
      return false;
    }
    /* ---------- tiny DOM helpers ---------- */
    function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]}); }
    function avatar(p, cls){ return '<span class="avatar '+(cls||"")+'" style="background:'+p.color+'" title="'+esc(p.name)+'">'+p.initials+'</span>'; }
    function icon(name, size){
      size = size||18;
      var paths = {
        grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
        briefcase:'<rect x="3" y="8" width="18" height="12" rx="2.5"/><path d="M9 8V6a3 3 0 0 1 3-3v0a3 3 0 0 1 3 3v2"/>',
        bell:'<path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>',
        gear:'<circle cx="12" cy="12" r="3.2"/><path d="M19 12a7 7 0 0 0-.14-1.4l2.1-1.63-2-3.46-2.49 1a7 7 0 0 0-2.42-1.4L13.66 2.6h-3.32l-.39 2.51a7 7 0 0 0-2.42 1.4l-2.49-1-2 3.46 2.1 1.63a7 7 0 0 0 0 2.8l-2.1 1.63 2 3.46 2.49-1a7 7 0 0 0 2.42 1.4l.39 2.51h3.32l.39-2.51a7 7 0 0 0 2.42-1.4l2.49 1 2-3.46-2.1-1.63c.09-.45.14-.92.14-1.4Z"/>',
        search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>',
        trend:'<path d="m3 16 6-6 4 4 8-8"/><path d="M15 6h6v6"/>',
        warn:'<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
        check:'<path d="M20 6 9 17l-5-5"/>',
        checkc:'<circle cx="12" cy="12" r="9"/><path d="m8.5 12.2 2.4 2.4 4.6-5"/>',
        clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
        plus:'<path d="M12 5v14M5 12h14"/>',
        mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
        hist:'<path d="M3 12a9 9 0 1 0 2.6-6.3L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3.5 2"/>',
        info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
        book:'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14Z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
        x:'<path d="M18 6 6 18M6 6l12 12"/>',
        sync:'<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>'
      };
      return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||"")+'</svg>';
    }
    function toast(title, sub){
      var box = document.getElementById("toasts");
      var el = document.createElement("div");
      el.className = "toast";
      el.innerHTML = '<span class="t-ic">'+icon("check",13)+'</span><div><b>'+esc(title)+'</b>'+(sub?'<span>'+esc(sub)+'</span>':"")+'</div>';
      box.appendChild(el);
      setTimeout(function(){ el.style.opacity="0"; el.style.transition="opacity .3s"; setTimeout(function(){ el.remove(); },320); }, 3400);
    }

    /* ---------- activity ---------- */
    function logActivity(p, text){
      p.activity.unshift({who: role().person, text:text, when:"Just now"});
    }

    /* ================================================================
       RENDER — sidebar / chrome
       ================================================================ */
    function overdueCount(){
      return allTasks().filter(function(x){ return !x.t.done && d(x.t.due) < TODAY; }).length;
    }
    function myOpenCount(){
      if (!state.role || !role().can.mywork) return 0;
      return allTasks().filter(function(x){ return x.t.who===role().person && !x.t.done; }).length;
    }
    function navItem(view, ic, label, count, badge){
      var dis = "";
      return '<button class="nav-item '+(state.view===view?"active":"")+'" data-act="nav" data-view="'+view+'">'+icon(ic,19)+esc(label)+
        (badge? '<span class="nav-badge">'+badge+'</span>' : (count!=null? '<span class="nav-count">'+count+'</span>':""))+'</button>';
    }
    function renderSidebar(){
      var r = role(), m = me();
      var h = '';
      h += '<div class="brand"><div class="brand-mark"><img src="images/nmu-logo.png" alt="NMU Logo"></div><div><div class="brand-name">NMU OnBoard</div><div class="brand-sub">ONBOARDING</div></div></div>';      h += '<div class="side-search">'+icon("search",15)+'<input id="sideSearch" type="text" placeholder="Search projects, tasks…" value="'+esc(state.search)+'" aria-label="Search projects and tasks"></div>';
      h += '<div class="side-label">WORKSPACE</div>';
      if (r.can.mywork) h += navItem("mywork","briefcase","My Work", null, myOpenCount()||null);
      h += navItem("projects","grid","All Projects", projects.length, null);
      if (state.role === "pm") h += navItem("reminders","bell","Reminders", overdueCount()||null, null);      h += navItem("history","hist","Project History", null, null);
      if (r.can.admin) h += navItem("admin","gear","Admin", null, null);
      h += '<div class="side-label">PROJECTS</div><div class="side-projects">';
      projects.slice(0,6).forEach(function(p){
        var st = projStatus(p);
        var c = st==="At Risk" ? "#f0a832" : st==="Completed" ? "#2fbf71" : "#14b8a6";
        h += '<button class="proj-link '+(state.selectedProject===p.id && state.view==="projects"?"sel":"")+'" data-act="open-project" data-id="'+p.id+'"><span class="dot" style="background:'+c+'"></span>'+esc(p.name)+'</button>';
      });
      h += '</div><div class="side-spacer"></div>';
      h += '<div class="user-card">'+avatar(m)+'<div class="who"><b>'+esc(m.name)+'</b><span>'+esc(r.label)+'</span></div><button class="switch-btn" data-act="switch-role">Switch role</button></div>';
      document.getElementById("sidebar").innerHTML = h;
      var si = document.getElementById("sideSearch");
      si.addEventListener("input", function(){
        state.search = si.value;
        if (state.view!=="projects") state.view="projects";
        renderMain(false);
        var nsi = document.getElementById("sideSearch");
        nsi.focus(); var v=nsi.value; nsi.setSelectionRange(v.length, v.length);
      });
      /* mobile topbar */
      var mt = '<div class="brand-mark" style="width:32px;height:32px;font-size:16px">N</div><span class="brand-name">NMU OnBoard</span>';
      mt += '<span style="margin-left:auto;display:flex;gap:6px"><button class="switch-btn" data-act="guide" style="margin:0">Demo guide</button><button class="switch-btn" data-act="switch-role" style="margin:0">Switch role</button></span>';
      mt += '<div class="mobile-nav">';
      if (r.can.mywork) mt += '<button data-act="nav" data-view="mywork" class="'+(state.view==="mywork"?"active":"")+'">My Work</button>';
      mt += '<button data-act="nav" data-view="projects" class="'+(state.view==="projects"?"active":"")+'">All Projects</button>';
      if (state.role === "pm") mt += '<button data-act="nav" data-view="reminders" class="'+(state.view==="reminders"?"active":"")+'">Reminders</button>';      mt += '<button data-act="nav" data-view="history" class="'+(state.view==="history"?"active":"")+'">History</button>';
      mt += '<button data-act="nav" data-view="assumptions" class="'+(state.view==="assumptions"?"active":"")+'">Assumptions</button>';
      if (r.can.admin) mt += '<button data-act="nav" data-view="admin" class="'+(state.view==="admin"?"active":"")+'">Admin</button>';
      mt += '</div>';
      document.getElementById("mobileTopbar").innerHTML = mt;
      document.getElementById("bannerRole").textContent = "Viewing as " + m.name + " · " + r.label;
    }

    /* ================================================================
       RENDER — All Projects
       ================================================================ */
    function statusPill(st){
      if (st==="On Track") return '<span class="pill teal"><i></i>On Track</span>';
      if (st==="At Risk") return '<span class="pill amber"><i></i>At Risk</span>';
      return '<span class="pill green"><i></i>Completed</span>';
    }
    function filteredProjects(){
      return projects.filter(function(p){
        if (state.statusFilter!=="All statuses" && projStatus(p)!==state.statusFilter) return false;
        if (state.search){
          var q = state.search.toLowerCase();
          var inTasks = p.tasks.some(function(t){ return t.title.toLowerCase().indexOf(q)>-1; });
          if (p.name.toLowerCase().indexOf(q)===-1 && !inTasks) return false;
        }
        return true;
      });
    }
    function renderProjects(){
      var total = projects.length;
      var onTrack = projects.filter(function(p){return projStatus(p)==="On Track"}).length;
      var atRisk = projects.filter(function(p){return projStatus(p)==="At Risk"}).length;
      var completed = projects.filter(function(p){return projStatus(p)==="Completed"}).length;
      var list = filteredProjects();
      var h = '';
      h += '<div class="page-head"><div><h1>All Projects</h1><p class="sub">Track every onboarding from start to finish.</p></div>';
      h += '<div class="head-actions">';
      h += '<button class="icon-btn" data-act="nav" data-view="reminders" title="Reminders" aria-label="Reminders">'+icon("bell",18)+(overdueCount()?'<span class="ping"></span>':"")+'</button>';
      h += '<select class="select" id="statusFilter" aria-label="Filter by status">';
      ["All statuses","On Track","At Risk","Completed"].forEach(function(s){ h += '<option '+(state.statusFilter===s?"selected":"")+'>'+s+'</option>'; });
      h += '</select>';
      if (role().can.create) h += '<button class="btn btn-teal" data-act="wizard">'+icon("plus",15)+' New Project</button>';
      h += '</div></div>';

      if (state.role==="viewer") h += '<div class="perm-note">'+icon("info",17)+'<div><b>Read-only view.</b> You\'re viewing as a host partner — you can follow onboarding progress, but editing, reminders, and internal notes tools are limited to NMU staff.</div></div>';

      h += '<div class="kpis">';
      h += '<div class="kpi"><div class="kpi-ic slate">'+icon("grid",21)+'</div><div><div class="num">'+total+'</div><div class="lbl">Total Projects</div><div class="note"><b>+' + projects.filter(function(p){return p.cohort.indexOf("2027")>-1}).length + '</b> starting next cohort</div></div></div>';
      h += '<div class="kpi"><div class="kpi-ic teal">'+icon("trend",21)+'</div><div><div class="num">'+onTrack+'</div><div class="lbl">On Track</div><div class="note">Progressing on schedule</div></div></div>';
      h += '<div class="kpi"><div class="kpi-ic amber">'+icon("warn",21)+'</div><div><div class="num">'+atRisk+'</div><div class="lbl">At Risk</div><div class="note">Waiting on partner inputs</div></div></div>';
      h += '<div class="kpi"><div class="kpi-ic green">'+icon("checkc",21)+'</div><div><div class="num">'+completed+'</div><div class="lbl">Completed</div><div class="note">Handed off &amp; archived</div></div></div>';
      h += '</div>';

      h += '<div class="projects-full"><div class="card table-card"><div style="overflow-x:auto"><table><thead><tr><th>Project Name</th><th>Progress</th><th class="hide-m">Next Step</th><th>Status</th></tr></thead><tbody>';      if (!list.length) h += '<tr class="empty-row"><td colspan="6">No projects match this filter. <button class="link-btn" data-act="clear-filter">Clear filter &amp; search</button></td></tr>';
      
      list.forEach(function(p){
        var st = projStatus(p), pct = projProgress(p);
        var barCls = st==="At Risk" ? "amber" : st==="Completed" ? "green" : "";
        h += '<tr class="row-click '+(state.selectedProject===p.id?"sel":"")+'" data-act="open-project" data-id="'+p.id+'">';
        h += '<td><div class="pname">'+esc(p.name)+'</div><div class="psub">'+esc(p.cohort)+' · '+esc(PROFILES[p.profile].label)+' site</div></td>';
        h += '<td><div class="prog"><span class="track"><span class="fill '+barCls+'" style="width:'+pct+'%"></span></span><span class="pct">'+pct+'%</span></div></td>';
        h += '<td class="hide-m" style="color:var(--ink-2)">'+esc(projNextStep(p))+'</td>';
        h += '<td>'+statusPill(st)+'</td></tr>';
      });

      h += '</tbody></table></div></div>';
      h += '</div>';
      return h;
    }

    function renderProjectPanel(){
      var p = findProj(state.selectedProject) || projects[0];
      if (!p) return "";
      var r = role(), idx = projStageIdx(p), complete = projComplete(p);
      var h = '<div class="card panel" id="projectPanel">';
      h += '<div class="panel-eyebrow">PROJECT DETAIL</div>';
      h += '<h2>'+esc(p.name)+'</h2>';
      h += '<div class="meta">';
      if (p.start) {
        h += 'Session start: ' + fmt(d(p.start));
      }

      if (p.end) {
        h += ' · Session end: ' + fmt(d(p.end));
      }

      h += '</div>';

      /* tasks */

      // Get unique assigned roles from Airtable tasks
      var availableRoles = [...new Set(
        p.tasks.flatMap(function(t) {
          return t.assignedRoles || [];
        })
      )].sort();

      var selectedRole = state.projectRoleFilter || "All Roles";

      // TASKS heading and role filter on the same row
      h += '<div class="panel-sec">';
      h += '<div class="panel-sec-head" style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">';

      h += '<h3>TASKS</h3>';

      h += '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">';
      h += '<label for="projectRoleFilter" style="font-size:13px;font-weight:600;">Assigned Role:</label>';

      h += '<select class="select" id="projectRoleFilter">';
      h += '<option value="All Roles">All Roles</option>';

      availableRoles.forEach(function(roleName) {
        h += '<option value="' + esc(roleName) + '"' +
          (selectedRole === roleName ? ' selected' : '') +
          '>' + esc(roleName) + '</option>';
      });

      h += '</select>';

      if (r.can.addTask) {
        h += '<button class="btn btn-teal btn-sm" data-act="toggle-add-task">'+icon("plus",15)+' New Task</button>';
      }

      h += '</div>'; // Close filter container
      h += '</div>'; // Close panel-sec-head

      if (state.addTaskOpen && r.can.addTask){
        h += '<div class="add-task-form"><input id="ntTitle" type="text" placeholder="Task title"><select id="ntWho">';
        availableRoles.forEach(function(roleName){
          h += '<option value="'+esc(roleName)+'">'+esc(roleName)+'</option>';
        });
        h += '</select>';
        h += '<label for="ntDue" style="font-size:12px;font-weight:600;">Due Date</label>';
        h += '<input type="date" id="ntDue" class="select">';
        h += '<div style="display:flex;gap:8px"><button class="btn btn-teal btn-sm" data-act="add-task" data-id="'+p.id+'">Add task</button><button class="btn btn-ghost btn-sm" data-act="toggle-add-task">Cancel</button></div></div>';
      }
      
      var filteredTasks = p.tasks.filter(function(t) {
        return selectedRole === "All Roles" ||
          (t.assignedRoles || []).includes(selectedRole);
      });

      // Sort tasks by due date (earliest first)
      filteredTasks.sort(function(a, b) {
        return d(a.due) - d(b.due);
      });

      h += '<div style="font-size:12px;color:var(--muted);margin-bottom:10px;">';
      h += 'Showing ' + filteredTasks.length + ' of ' + p.tasks.length + ' tasks';
      h += '</div>';

      filteredTasks.forEach(function(t){
        var can = canToggle(t);
        var dueCls = (!t.done && d(t.due)<TODAY) ? "t-due overdue" : "t-due";
        h += '<div class="task-row"><input type="checkbox" class="cbx" data-act="toggle-task" data-pid="'+p.id+'" data-tid="'+t.id+'" '+(t.done?"checked":"")+(can?"":" disabled")+' aria-label="'+esc(t.title)+'" title="'+(can?"Mark task "+(t.done?"not done":"done"):(state.role==="viewer"?"Read-only for host partners":"Only "+PEOPLE[t.who].name+" or Dana can check this off"))+'">';
        h += '<span class="t-title'+(t.done?" done":"")+'">'+esc(t.title)+'</span>';
        h += '<span class="'+dueCls+'">'+fmt(d(t.due))+'</span>';
        h += '<span style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;font-size:12px;color:var(--ink-2);min-width:160px;text-align:right;">';
        if (t.assignedRoles && t.assignedRoles.length) {
          t.assignedRoles.forEach(function(roleName) {
            h += '<span>' + esc(roleName) + '</span>';
          });
        } else {
          h += '<span>Unassigned</span>';
        }

        h += '</span>';

        // Only Program Managers can edit task details
        if (state.role === "pm") {
          h += '<button type="button" class="task-edit-btn" ' +
            'data-act="edit-task" ' +
            'data-pid="' + p.id + '" ' +
            'data-tid="' + t.id + '" ' +
            'title="Edit task" aria-label="Edit task">' +
            '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>' +
            '<path d="M16 5l3 3"/>' +
            '<path d="M21 3a2.1 2.1 0 0 0-3 0L9 12l-1 4 4-1 9-9a2.1 2.1 0 0 0 0-3z"/>' +
            '</svg>' +
            '</button>';
        }

        h += '</div>';
      });
      if (state.role==="member") h += '<p class="kbd-hint" style="margin:10px 0 0">You can check off tasks assigned to you. Others are owned by teammates.</p>';
      h += '</div>';

      /* documents */
      h += '<div class="panel-sec"><h3 style="font-size:11px;letter-spacing:.12em;color:var(--muted);margin:0 0 10px">DOCUMENTS</h3>';
      if (!p.docs.length) h += '<p style="color:var(--muted);font-size:13px;margin:0">No documents yet — they land here from Google Drive as the site uploads them.</p>';
      p.docs.forEach(function(doc){
        h += '<div class="doc-row"><span class="doc-ic">GD</span><div><div class="d-name">'+esc(doc.name)+'</div><div class="d-meta">'+esc(doc.meta)+'</div></div><button class="open" data-act="open-doc" data-name="'+esc(doc.name)+'">Open ↗</button></div>';
      });
      h += '</div>';

      /* notes — NMU staff only */
      if (state.role !== "viewer") {
        h += '<div class="panel-sec"><h3 style="font-size:11px;letter-spacing:.12em;color:var(--muted);margin:0 0 10px">INTERNAL NOTES</h3>';

        if (r.can.notes) {
          h += '<textarea class="note-edit" id="noteEdit" aria-label="Internal notes">'+esc(p.note)+'</textarea>';
          h += '<div style="margin-top:8px;display:flex;gap:8px;align-items:center"><button class="btn btn-ghost btn-sm" data-act="save-note" data-id="'+p.id+'">Save note</button><span class="kbd-hint">Prototype only — changes reset on refresh</span></div>';
        } else {
          h += '<div class="note-box">'+esc(p.note)+'</div>';
        }

        h += '</div>';
      }

      /* activity */
      h += '<div class="panel-sec"><h3 style="font-size:11px;letter-spacing:.12em;color:var(--muted);margin:0 0 8px">ACTIVITY</h3>';
      p.activity.slice(0,6).forEach(function(a){
        h += '<div class="activity-item"><span class="a-dot"></span><div><b>'+esc(PEOPLE[a.who].name.split(" ")[0])+'</b> '+esc(a.text)+' <span class="when">· '+esc(a.when)+'</span></div></div>';
      });
      h += '</div></div>';
      return h;
    }

    /* ================================================================
       RENDER — My Work
       ================================================================ */
    function renderMyWork(){
      var myRole = state.selectedAirtableRole;
      var mine = allTasks().filter(function(x){
        return (x.t.assignedRoles || []).includes(myRole);
      });
      mine.sort(function(a,b){
        return (a.t.due || "").localeCompare(b.t.due || "");
      });
      var open = mine.filter(function(x){return !x.t.done});
      var dueWeek = open.filter(function(x){
        var days = daysBetween(TODAY, d(x.t.due));
        return days >= 0 && days <= 7;
      }).length;
      var doneCount = mine.filter(function(x){return x.t.done}).length;
      var activeProjects = new Set(open.map(function(x){return x.p.id})).size;
      var shown = mine.filter(function(x){
        if (state.myFilter==="Open") return !x.t.done;
        if (state.myFilter==="Completed") return x.t.done;
        if (state.myFilter==="Overdue") return !x.t.done && d(x.t.due)<TODAY;
        return true;
      });
      var sel = state.selectedTask ? mine.filter(function(x){return x.t.id===state.selectedTask})[0] : shown[0] || mine[0];
      var h = '';
      h += '<div class="page-head"><div><h1>My Work</h1><p class="sub">Everything assigned to you, in one place.</p></div>';
      h += '<div class="head-actions"><select class="select" id="myFilter" aria-label="Filter my tasks">';
      ["All","Open","Overdue","Completed"].forEach(function(f){ h += '<option '+(state.myFilter===f?"selected":"")+'>'+f+'</option>'; });
      h += '</select>';
      if (role().can.addTask) {
        h += '<button class="btn btn-teal" data-act="my-new-task">'+icon("plus",15)+' New Task</button>';
      }
      h += '</div></div>';

      h += '<div class="kpis">';
      h += '<div class="kpi"><div class="kpi-ic teal">'+icon("clock",21)+'</div><div><div class="num">'+dueWeek+'</div><div class="lbl">Due this week</div><div class="note"><b>'+open.filter(function(x){return daysBetween(TODAY,d(x.t.due))>=0 && daysBetween(TODAY,d(x.t.due))<=2}).length+'</b> due in the next 48 hours</div></div></div>';
      h += '<div class="kpi"><div class="kpi-ic amber">'+icon("bell",21)+'</div><div><div class="num">'+overdueCount()+'</div><div class="lbl">Open reminders</div><div class="note">Across all projects</div></div></div>';
      h += '<div class="kpi"><div class="kpi-ic green">'+icon("checkc",21)+'</div><div><div class="num">'+doneCount+'</div><div class="lbl">Completed</div><div class="note">Of '+mine.length+' tasks assigned to you</div></div></div>';
      h += '<div class="kpi"><div class="kpi-ic slate">'+icon("grid",21)+'</div><div><div class="num">'+activeProjects+'</div><div class="lbl">Active projects</div><div class="note">With open work for you</div></div></div>';
      h += '</div>';

      h += '<div class="split"><div class="card table-card"><div style="overflow-x:auto"><table><thead><tr><th style="width:40px"></th><th>Task</th><th>Project</th><th>Due Date</th><th>Status</th></tr></thead><tbody>';
      if (!shown.length) h += '<tr class="empty-row"><td colspan="5">Nothing here — no tasks match this filter.</td></tr>';
      shown.forEach(function(x){
        var t = x.t, st = taskStatus(t);
        var stPill = st==="Completed" ? '<span class="pill green"><i></i>Completed</span>'
          : st==="Blocked" ? '<span class="pill red"><i></i>Blocked</span>'
          : st==="Overdue" ? '<span class="pill red"><i></i>Overdue</span>'
          : st==="In Progress" ? '<span class="pill teal"><i></i>In Progress</span>'
          : '<span class="pill slate"><i></i>Not Started</span>';
        var priPill = t.pri==="High" ? '<span class="pill pri-high">High</span>' : t.pri==="Medium" ? '<span class="pill pri-med">Medium</span>' : '<span class="pill pri-low">Low</span>';
        h += '<tr class="row-click '+(sel && sel.t.id===t.id?"sel":"")+'" data-act="select-task" data-tid="'+t.id+'">';
        h += '<td><input type="checkbox" class="cbx" data-act="toggle-task" data-pid="'+x.p.id+'" data-tid="'+t.id+'" '+(t.done?"checked":"")+' aria-label="'+esc(t.title)+'"></td>';
        h += '<td><span class="pname" style="font-size:14px;'+(t.done?"color:var(--muted);text-decoration:line-through;font-weight:500":"")+'">'+esc(t.title)+'</span></td>';
        h += '<td style="color:var(--ink-2)">'+esc(x.p.name)+'</td>';
        h += '<td style="white-space:nowrap">'+fmtFull(d(t.due))+'</td><td style="width:150px;min-width:150px;white-space:nowrap;">'+stPill+'</td></tr>';
      });
      h += '</tbody></table></div></div>';
      h += sel ? renderTaskPanel(sel.p, sel.t) : '<div class="card panel"><p style="color:var(--muted)">Select a task to see its detail.</p></div>';
      h += '</div>';
      return h;
    }

    function renderTaskPanel(p, t){
      var own = PEOPLE[t.who];
      var h = '<div class="card panel">';
      h += '<div class="panel-eyebrow">TASK DETAIL</div><h2 style="font-size:18px">'+esc(t.title)+'</h2>';
      h += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px 18px;margin-top:14px">';
      var ownerDisplay = t.assignedRoles && t.assignedRoles.length
        ? t.assignedRoles.join(", ")
        : (own ? own.name : "Unassigned");
      h += '<div><div class="panel-eyebrow">ASSIGNED ROLES</div><div style="margin-top:5px;font-size:13.5px;font-weight:700">'+esc(ownerDisplay)+'</div></div>';
      h += '<div><div class="panel-eyebrow">DUE DATE</div><div style="font-weight:700;margin-top:7px;font-size:13.5px">'+fmtFull(d(t.due))+'</div></div>';
      h += '<div><div class="panel-eyebrow">PROJECT</div><div style="margin-top:5px"><button class="link-btn" data-act="open-project" data-id="'+p.id+'" style="font-size:13.5px;color:var(--navy);font-weight:700">'+esc(p.name)+'</button></div></div>';
      h += '</div>';
      if (t.note) h += '<div class="panel-sec"><h3>NOTES</h3><p style="margin:8px 0 0;color:var(--ink-2);line-height:1.6;font-size:13.5px">'+esc(t.note)+'</p></div>';
      if (t.doc) h += '<div class="panel-sec"><h3>LINKED DOCUMENT</h3><div class="doc-row" style="margin-top:9px"><span class="doc-ic">GD</span><div><div class="d-name">'+esc(t.doc.name)+'</div><div class="d-meta">'+esc(t.doc.meta)+'</div></div><button class="open" data-act="open-doc" data-name="'+esc(t.doc.name)+'">Open ↗</button></div></div>';
      h += '<div class="panel-sec"><h3>COMMENTS</h3><div style="margin-top:10px">';
      if (!t.comments.length) h += '<p style="color:var(--muted);font-size:13px;margin:0 0 10px">No comments yet.</p>';
      t.comments.forEach(function(c){
        h += '<div class="comment">'+avatar(PEOPLE[c.who],"sm")+'<div class="bubble"><div class="c-head"><b>'+esc(PEOPLE[c.who].name)+'</b><span>'+esc(c.when)+'</span></div><p>'+esc(c.text)+'</p></div></div>';
      });
      h += '<div class="comment-add"><input id="commentInput" type="text" placeholder="Add a comment…" aria-label="Add a comment"><button class="btn btn-ghost btn-sm" data-act="add-comment" data-pid="'+p.id+'" data-tid="'+t.id+'">Post</button></div>';
      h += '</div></div>';
      h += '<div style="display:flex;gap:10px;margin-top:22px;flex-wrap:wrap">';
      var sent = state.sentReminders[p.id+":"+t.id];
      if (role().can.editAll){
        h += '<button class="btn btn-ghost" data-act="reassign" data-pid="'+p.id+'" data-tid="'+t.id+'">Reassign</button>';
      }
      h += '<button class="btn btn-ghost" data-act="toggle-block" data-pid="'+p.id+'" data-tid="'+t.id+'">'+(t.blocked?"Unmark blocked":"Mark blocked")+'</button>';
      h += '</div></div>';
      return h;
    }

    /* ================================================================
       RENDER — Reminders
       ================================================================ */
    function reminderRow(x, overdue){
      var t = x.t, sent = state.sentReminders[x.p.id+":"+t.id];
      var daysLate = daysBetween(d(t.due), TODAY);
      var when = overdue ? '<span style="color:var(--red);font-weight:700">'+daysLate+'d overdue</span> · due '+fmt(d(t.due))
                         : 'Due '+fmtFull(d(t.due));
      return '<tr><td><span class="pname" style="font-size:14px">'+esc(t.title)+'</span><div class="psub">'+esc(x.p.name)+' · '+esc(t.stage)+'</div></td>'+
        '<td><div class="owner-cell">'+avatar(PEOPLE[t.who],"sm")+esc(PEOPLE[t.who].short)+'</div></td>'+
        '<td style="white-space:nowrap">'+when+'</td>'+
        '<td style="text-align:right"><button class="btn '+(sent?"btn-ghost":"btn-teal")+' btn-sm" data-act="remind" data-pid="'+x.p.id+'" data-tid="'+t.id+'" '+(sent?"disabled":"")+'>'+(sent?"✓ Sent":"Send email reminder")+'</button></td></tr>';
    }
    function renderReminders(){
      var all = allTasks();
      var overdue = all.filter(function(x){ return !x.t.done && d(x.t.due)<TODAY; }).sort(function(a,b){return a.t.due<b.t.due?-1:1});
      var upcoming = all.filter(function(x){ return !x.t.done && d(x.t.due)>=TODAY && daysBetween(TODAY,d(x.t.due))<=7; }).sort(function(a,b){return a.t.due<b.t.due?-1:1});
      var h = '<div class="page-head"><div><h1>Reminders</h1><p class="sub">Overdue and upcoming work, with one-click email nudges.</p></div></div>';
      h += '<div class="banner-note">'+icon("mail",17)+'<div>Reminders go out through <b>NMU\'s existing email</b> — no new tool for partners to learn. <span class="assume-badge">Assumption</span> <span style="color:var(--muted)">In this demo, sending shows a confirmation only — no email actually leaves the browser.</span></div></div>';
      h += '<div class="card table-card" style="padding:6px 22px 14px">';
      h += '<div class="rem-group" style="color:var(--red)">OVERDUE · '+overdue.length+'</div>';
      h += '<table><tbody>';
      h += overdue.length ? overdue.map(function(x){return reminderRow(x,true)}).join("") : '<tr class="empty-row"><td>Nothing overdue — nice.</td></tr>';
      h += '</tbody></table>';
      h += '<div class="rem-group">DUE IN THE NEXT 7 DAYS · '+upcoming.length+'</div>';
      h += '<table><tbody>';
      h += upcoming.length ? upcoming.map(function(x){return reminderRow(x,false)}).join("") : '<tr class="empty-row"><td>Nothing due this week.</td></tr>';
      h += '</tbody></table></div>';
      return h;
    }

    /* ================================================================
       RENDER — History
       ================================================================ */
    function renderHistory(){
      var p = findProj(state.histProject) || projects[0];
      var h = '<div class="page-head"><div><h1>Project History</h1><p class="sub">Planned vs. actual timing for every stage — the record each finished project leaves behind.</p></div></div>';
      h += '<div class="banner-note">'+icon("hist",17)+'<div>This history is the <b>raw material for the phase-2 learning loop</b>: once enough projects finish, stage durations in the templates get recalibrated from actuals instead of estimates. <span class="assume-badge">Phase 2 — not MVP</span></div></div>';
      h += '<div class="hist-chips">';
      projects.forEach(function(x){ h += '<button class="chip '+(x.id===p.id?"sel":"")+'" data-act="hist-pick" data-id="'+x.id+'">'+esc(x.name)+'</button>'; });
      h += '</div>';
      h += '<div class="card table-card"><div style="overflow-x:auto"><table><thead><tr><th>Stage</th><th>Planned start</th><th>Planned end</th><th>Actual completion</th><th>Variance</th><th>Status</th></tr></thead><tbody>';
      var idx = projStageIdx(p), complete = projComplete(p);
      STAGES.forEach(function(s,i){
        var win = p.windows[s], act = p.actual[s];
        var status, variance = "—";
        if (act){ status = '<span class="pill green"><i></i>Completed</span>';
          var dv = daysBetween(d(win.end), d(act));
          variance = dv===0 ? "On plan" : dv>0 ? '<span style="color:var(--red);font-weight:600">+'+dv+'d late</span>' : '<span style="color:var(--green);font-weight:600">'+dv+'d early</span>';
        } else if (!complete && i===idx){ status = '<span class="pill teal"><i></i>In progress</span>'; }
        else if (complete){ status = '<span class="pill green"><i></i>Completed</span>'; }
        else { status = '<span class="pill slate"><i></i>Not started</span>'; }
        h += '<tr><td style="font-weight:700;color:var(--navy)">'+s+'</td><td>'+fmtYr(d(win.start))+'</td><td>'+fmtYr(d(win.end))+'</td><td>'+(act?fmtYr(d(act)):"—")+'</td><td>'+variance+'</td><td>'+status+'</td></tr>';
      });
      h += '</tbody></table></div></div>';
      h += '<p class="sec-sub" style="margin-top:14px">Template: '+esc(PROFILES[p.profile].label)+' ('+totalDays(p.profile)+' days, backward-computed from the '+fmtYr(d(p.launch))+' launch). Owner: '+esc(PEOPLE[p.owner].name)+'.</p>';
      return h;
    }

    /* ================================================================
       RENDER — Admin
       ================================================================ */
    function renderAdmin(){
      var h = '<div class="page-head"><div><h1>Admin</h1><p class="sub">Templates, sync, and roles — the settings behind the Hub.</p></div></div>';
      h += '<div class="card" style="padding:22px;margin-bottom:18px"><h3 class="sec-title">Site-type templates</h3><p class="sec-sub">Stage durations in days. A new project picks a template; the wizard counts backward from the launch date. <span class="assume-badge">Durations = staff-interview estimates</span></p>';
      h += '<div style="overflow-x:auto"><table><thead><tr><th>Site type</th>'+STAGES.map(function(s){return '<th>'+s+'</th>'}).join("")+'<th>Total runway</th></tr></thead><tbody>';
      for (var k in PROFILES){
        var pr = PROFILES[k];
        h += '<tr><td style="font-weight:700;color:var(--navy)">'+pr.label+'</td>'+STAGES.map(function(s){return '<td>'+pr.durations[s]+'d</td>'}).join("")+'<td style="font-weight:700">'+totalDays(k)+' days</td></tr>';
      }
      h += '</tbody></table></div></div>';
      h += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:18px" class="admin-grid">';
      h += '<div class="card" style="padding:22px"><h3 class="sec-title">Airtable sync</h3><p style="color:var(--ink-2);line-height:1.6;font-size:13.5px;margin:6px 0 14px">Airtable is the system of record. The Hub writes back on every save — tasks, notes, and stage changes.</p><div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><button class="btn btn-teal btn-sm" data-act="sync">'+icon("sync",14)+' Sync now</button><span class="kbd-hint">Last synced: <b id="syncWhen">'+esc(state.lastSync)+'</b></span></div></div>';
      h += '<div class="card" style="padding:22px"><h3 class="sec-title">Roles &amp; permissions</h3><div style="margin-top:10px">';
      [["Program Manager (Dana Kim)","Create projects · assign any task · Admin · reminders"],
       ["Team Member (Priya Nair)","My Work · check off own tasks · view all project detail"],
       ["Host Partner (viewer)","Read-only All Projects · no editing, no Admin"]].forEach(function(rw){
        h += '<div style="padding:9px 0;border-bottom:1px solid var(--line-2)"><b style="color:var(--navy);font-size:13.5px">'+rw[0]+'</b><div style="color:var(--muted);font-size:12.5px;margin-top:1px">'+rw[1]+'</div></div>';
      });
      h += '</div><button class="btn btn-ghost btn-sm" data-act="switch-role" style="margin-top:14px">Try switching roles</button></div>';
      h += '</div>';
      return h;
    }

    function renderProjectDetail(){
      var p = projects.find(function(project){
        return project.id === state.selectedProject;
      });

      if (!p) {
        return '<div class="page-head"><h1>Project not found</h1></div>';
      }

      var h = '';

      // Back navigation
      h += '<div class="page-head">';
      h += '<div>';
      h += '<button class="link-btn" data-act="back-projects">← All Projects</button>';
      h += '</div>';
      h += '</div>';

      // Show the existing project details
      h += renderProjectPanel();

      return h;
    }

    /* ================================================================
       RENDER — root + view switching
       ================================================================ */
    function renderMain(rerenderSidebar){
      if (rerenderSidebar!==false) renderSidebar();
      var c = document.getElementById("content"), h = "";
      if (state.view==="new-project"){ renderWizard(); return; }
      if (state.view==="projects") h = renderProjects();
      else if (state.view==="project-detail") h = renderProjectDetail();
      else if (state.view==="mywork") h = renderMyWork();
      else if (state.view==="reminders") h = renderReminders();
      else if (state.view==="history") h = renderHistory();
      else if (state.view==="admin") h = renderAdmin();
      c.innerHTML = h;
      var sf = document.getElementById("statusFilter");
      if (sf) sf.addEventListener("change", function(){ state.statusFilter = sf.value; renderMain(false); renderSidebar(); });
      var mf = document.getElementById("myFilter");
      if (mf) mf.addEventListener("change", function(){ state.myFilter = mf.value; renderMain(false); });

      var prf = document.getElementById("projectRoleFilter");

      if (prf) {
        prf.addEventListener("change", function() {
          state.projectRoleFilter = prf.value;
          renderMain(false);
        });
      }
    }
    function render(){ renderSidebar(); renderMain(false); }
    function go(view){ state.view = view; state.addTaskOpen=false; render(); window.scrollTo({top:0}); }

    /* ================================================================
       WIZARD
       ================================================================ */
    
    var wiz = null;

    function openWizard(){
      wiz = {
        step: 1,
        name: "",
        programType: "",
        cohort: "Winter 2026 cohort",
        owner: "sam",
        profile: "community",
        launch: "2026-12-18"
      };
      go("new-project");
    }

    function closeWizard(){
      wiz = null;
      if (state.view==="new-project") go("projects");
    }

    function wizCompute(){
      var wins = stageWindows(wiz.profile, wiz.launch);
      var rows = [], tasks = [];
      STAGES.forEach(function(s){
        var tpl = TASK_TEMPLATES[s], win = wins[s];
        tpl.forEach(function(title, j){
          var off = Math.min(win.days-1, Math.floor((j+0.6)*win.days/tpl.length));
          tasks.push({title:title, stage:s, due: iso(addDays(d(win.start), off))});
        });
      });
      return {wins:wins, tasks:tasks};
    }

    function renderWizard(){
      var root = document.getElementById("content");
      if (!wiz){ root.innerHTML = ""; return; }

      var steps = ["Project details","Site-type template","Launch date & timeline","Review & create"];
      var h = '<div class="wiz-back"><button class="link-btn" data-act="wiz-close">← All Projects</button></div>';
      h += '<div class="page-head"><div><h1>New Project</h1><p class="sub">A launch, generated from a template — not a blank 150-row spreadsheet.</p></div></div>';
      h += '<div class="card wiz-page"><div class="wiz-steps">';

      steps.forEach(function(s,i){
        var n=i+1, cls = wiz.step===n?"on":(wiz.step>n?"done":"");
        h += '<span class="wiz-step '+cls+'"><span class="n">'+(wiz.step>n?"✓":n)+'</span>'+s+'</span>';
        if (n<4) h += '<span class="wiz-sep"></span>';
      });

      h += '</div><div class="wiz-body">';
      h += '<div class="err" id="wizErr"></div>';

      if (wiz.step===1){
        h += '<div class="wiz-narrow">';

        // NEW: Program Type
        h += '<div class="field">';
        h += '<label for="wzProgramType">Program Type *</label>';
        h += '<select id="wzProgramType">';
        h += '<option value="">Select a program type</option>';
        ["Swim Safely Series","Learn to Swim"].forEach(function(p){
          h += '<option value="'+p+'" '+(wiz.programType===p?"selected":"")+'>'+p+'</option>';
        });
        h += '</select>';
        h += '<div class="hint">Select the NMU program this project belongs to.</div>';
        h += '</div>';

        h += '<div class="field"><label for="wzName">Project / site name</label><input type="text" id="wzName" placeholder="e.g. Green Lake Community Pool" value="'+esc(wiz.name)+'"></div>';

        h += '<div class="field-row"><div class="field"><label for="wzCohort">Cohort</label><select id="wzCohort">';
        ["Fall 2026 cohort","Winter 2026 cohort","Spring 2027 cohort","Summer 2027 cohort"].forEach(function(c){
          h += '<option '+(wiz.cohort===c?"selected":"")+'>'+c+'</option>';
        });

        h += '</select></div><div class="field"><label for="wzOwner">Project owner</label><select id="wzOwner">';
        ["sam","marcus","priya","elena","dana"].forEach(function(k){
          h += '<option value="'+k+'" '+(wiz.owner===k?"selected":"")+'>'+PEOPLE[k].name+'</option>';
        });

        h += '</select><div class="hint">Tasks are generated for the owner\'s <b>role</b>, so the project survives staff changes. <span class="assume-badge">Assumption · roles, not people</span></div></div></div>';
        h += '</div>';
      }

      if (wiz.step===2){
        h += '<p style="margin:0 0 14px;color:var(--ink-2);line-height:1.6">Pick the profile that matches this site. Its stage durations drive the whole timeline. <span class="assume-badge">Assumption · durations are staff-interview estimates</span></p>';
        h += '<div class="profile-grid">';

        for (var k in PROFILES){
          var pr = PROFILES[k];
          h += '<button class="profile-card '+(wiz.profile===k?"sel":"")+'" data-act="wiz-profile" data-k="'+k+'"><b>'+(wiz.profile===k?"● ":"○ ")+pr.label+'</b><div class="dur">'+STAGES.map(function(s){return s+" "+pr.durations[s]+"d"}).join(" · ")+'</div><div class="total">'+totalDays(k)+'-day runway</div></button>';
        }

        h += '</div>';
      }

      if (wiz.step===3){
        var calc = wizCompute();

        h += '<div class="field" style="max-width:320px"><label for="wzLaunch">Launch date (first day of programming)</label><input type="date" id="wzLaunch" value="'+wiz.launch+'"></div>';
        h += '<div class="banner-note" style="margin-bottom:12px">'+icon("trend",17)+'<div><b>This is the part Asana can\'t do:</b> instead of counting forward from today, the Hub counts <b>backward from launch day</b> — so every stage and task lands on the date it actually has to happen.</div></div>';
        h += '<div class="wiz-split">';

        h += '<div><table class="calc-table"><thead><tr><th>Stage</th><th>Starts</th><th>Ends</th><th>Duration</th></tr></thead><tbody>';
        STAGES.forEach(function(s){
          var w = calc.wins[s];
          h += '<tr><td style="font-weight:700;color:var(--navy)">'+s+'</td><td>'+fmtYr(d(w.start))+'</td><td>'+fmtYr(d(w.end))+'</td><td>'+w.days+' days</td></tr>';
        });
        h += '</tbody></table></div>';

        h += '<div><h4 style="margin:8px 0 4px;color:var(--navy);font-size:13.5px">Generated tasks &amp; due dates ('+calc.tasks.length+')</h4>';
        h += '<table class="calc-table"><thead><tr><th>Task</th><th>Stage</th><th>Due</th></tr></thead><tbody>';
        calc.tasks.forEach(function(t){
          h += '<tr><td>'+esc(t.title)+'</td><td><span class="stage-tag">'+t.stage+'</span></td><td style="white-space:nowrap;font-weight:600">'+fmtYr(d(t.due))+'</td></tr>';
        });
        h += '</tbody></table></div></div>';
      }

      if (wiz.step===4){
        var calc2 = wizCompute(), pr2 = PROFILES[wiz.profile];

        h += '<div class="review-grid">';
        h += '<div><div class="k">PROJECT</div><div class="v">'+esc(wiz.name)+'</div></div>';

        // NEW: Show selected Program Type
        h += '<div><div class="k">PROGRAM TYPE</div><div class="v">'+esc(wiz.programType)+'</div></div>';

        h += '<div><div class="k">COHORT</div><div class="v">'+esc(wiz.cohort)+'</div></div>';
        h += '<div><div class="k">OWNER</div><div class="v">'+esc(PEOPLE[wiz.owner].name)+'</div></div>';
        h += '<div><div class="k">SITE TYPE</div><div class="v">'+esc(pr2.label)+' · '+totalDays(wiz.profile)+'-day runway</div></div>';
        h += '<div><div class="k">LAUNCH DATE</div><div class="v">'+fmtYr(d(wiz.launch))+'</div></div>';
        h += '<div><div class="k">WORK STARTS</div><div class="v">'+fmtYr(d(calc2.wins["Intake"].start))+' (backward-computed)</div></div>';
        h += '<div><div class="k">TASKS GENERATED</div><div class="v">'+calc2.tasks.length+' across '+STAGES.length+' stages</div></div>';
        h += '<div><div class="k">STORAGE</div><div class="v">Browser memory only <span class="assume-badge">Demo</span></div></div>';
        h += '</div>';

        h += '<p style="color:var(--ink-2);line-height:1.6;font-size:13.5px">Creating the project adds it to All Projects and generates its task list. Changes are not saved to Airtable and reset when the page reloads.</p>';
      }

      h += '</div><div class="wiz-foot">';
      h += '<div>'+(wiz.step>1?'<button class="btn btn-ghost" data-act="wiz-back">← Back</button>':'<button class="btn btn-ghost" data-act="wiz-close">Cancel</button>')+'</div>';
      h += '<div>';

      if (wiz.step<4) h += '<button class="btn btn-teal" data-act="wiz-next">Continue →</button>';
      else h += '<button class="btn btn-teal" data-act="wiz-create">Create project</button>';

      h += '</div></div></div>';
      root.innerHTML = h;

      /* wire step inputs */
      var pt = document.getElementById("wzProgramType");
      if (pt) pt.addEventListener("change", function(){ wiz.programType = pt.value; });

      var nm = document.getElementById("wzName");
      if (nm) nm.addEventListener("input", function(){ wiz.name = nm.value; });

      var co = document.getElementById("wzCohort");
      if (co) co.addEventListener("change", function(){ wiz.cohort = co.value; });

      var ow = document.getElementById("wzOwner");
      if (ow) ow.addEventListener("change", function(){ wiz.owner = ow.value; });

      var ln = document.getElementById("wzLaunch");
      if (ln) ln.addEventListener("change", function(){
        if (ln.value){ wiz.launch = ln.value; renderWizard(); }
      });
    }

    function wizError(msg){
      var e = document.getElementById("wizErr");
      e.textContent = msg; e.classList.add("show");
    }
    
    function createProject(){
      var calc = wizCompute();
      var others = ["sam","marcus","priya","elena","dana"].filter(function(k){
        return k!==wiz.owner;
      });

      var tasks = calc.tasks.map(function(ct, i){
        var who = wiz.owner;

        if (ct.stage==="Approval" && ct.title.indexOf("sign-off")>-1){
          who = "dana";
        } else if (i%4===3){
          who = others[i % others.length];
        }

        var t = T(
          ct.title,
          ct.stage,
          who,
          ct.due,
          ct.stage==="Approval"||ct.stage==="Document Collection" ? "High" : "Medium",
          false
        );

        if (ct.stage==="Intake" && i===0) t.started = true;
        return t;
      });

      var np = P({
        id: "p"+Date.now(),
        name: wiz.name.trim(),
        programType: wiz.programType,
        cohort: wiz.cohort,
        profile: wiz.profile,
        owner: wiz.owner,
        launch: wiz.launch,
        atRisk: false,
        note: "Created from the "+PROFILES[wiz.profile].label+
              " template. Timeline backward-computed from the "+
              fmtYr(d(wiz.launch))+" launch.",
        docs: [{
          name: wiz.name.trim()+" — Intake Packet.pdf",
          meta: "Google Drive · template"
        }],
        actual: {},
        activity: [{
          who: role().person,
          text: "created the project from the "+PROFILES[wiz.profile].label+" template",
          when: "Just now"
        }],
        tasks: tasks
      });

      projects.unshift(np);
      state.selectedProject = np.id;
      wiz = null;
      go("projects");

      toast(
        "Project created — "+np.name,
        tasks.length+" demo tasks generated · saved in browser memory only"
      );
    }


    /* ================================================================
       DEMO GUIDE DRAWER
       ================================================================ */
    function renderGuide(){
      var g = document.getElementById("guideDrawer");
      var h = '<div class="drawer-head"><div><h2>Demo guide — 15 minutes with Catalina</h2><p>Structured around her four questions. Each beat has a jump button that takes the app to the right screen — rehearse the clicks, then just talk.</p></div><button class="x-btn" data-act="guide-close" style="margin-left:auto" aria-label="Close demo guide">✕</button></div>';
      h += '<div class="drawer-body">';
      var beats = [
        {time:"0:00 – 2:00 · OPEN", q:"Frame it", say:"“Onboarding, without the chaos. This is the Launch Hub — every partner-site launch from intake to handoff, in one place. I\'ll answer your four questions by driving the actual prototype.”",
         body:"Start on All Projects as Dana (Program Manager). Point at the KPI row: total, on track, at risk, completed — the portfolio at a glance. Click Rainier Beach Pool to show an At Risk project and why.",
         btns:[["Go to All Projects","guide-projects"]]},
        {time:"2:00 – 5:00 · QUESTION 1", q:"Where are you making assumptions?", say:"“We\'d rather show you our assumptions than hide them — here\'s the whole list, in the product.”",
         body:"Open the Assumptions panel. Hit the six: durations are staff-interview estimates · learning loop is phase 2, not MVP · Airtable stays the system of record · tasks assign to roles, not people · reminders use NMU's existing email · no youth data in the Hub. If she pushes on the learning loop: “The MVP ships the raw material — planned vs. actual history. Learning from it is phase 2. That's discipline, not a gap.”",
         btns:[["Open Assumptions","guide-assumptions"],["See planned vs. actual history","guide-history"]]},
        {time:"5:00 – 9:30 · QUESTION 2", q:"What is your workflow?", say:"“Watch what happens when a new site signs on. I pick a launch date — and the Hub builds the entire runway backwards from it.”",
         body:"Run the New Project wizard. Name it (e.g. Green Lake Community Pool), pick a site-type template, set a launch date, and linger on step 3: every stage and task date is backward-computed from launch. That's the differentiator — Asana counts forward from today; onboarding has to count back from launch day. Create it and show it landing in All Projects.",
         btns:[["Start the New Project wizard","guide-wizard"]]},
        {time:"9:30 – 12:30 · QUESTION 3", q:"How will other users use it?", say:"“Same records, three very different seats. Let me switch who I am — the permissions actually change.”",
         body:"Switch to Priya (Team Member): she lands on My Work, can check off her own tasks, but has no New Project button and no Admin. Then switch to Host Partner: read-only — progress is visible, editing is gone. Switch back to Dana before the next beat.",
         btns:[["Switch to Priya (Team Member)","guide-role-member"],["Switch to Host Partner (viewer)","guide-role-viewer"],["Switch back to Dana (PM)","guide-role-pm"]]},
        {time:"12:30 – 14:30 · QUESTION 4", q:"Her own work vs. the full project?", say:"“Catalina, your Monday morning is this screen — just your tasks. The full project is one click away, and they're the same data.”",
         body:"As Dana, open My Work: only her tasks, with due dates and priorities. Check one off, then jump to All Projects and open that project — the progress bar, stage, and activity log already moved. Same record, two lenses. If something's waiting on a partner, finish on Reminders: one click sends the email nudge.",
         btns:[["Open My Work","guide-mywork"],["Open All Projects","guide-projects"],["Open Reminders","guide-reminders"]]},
        {time:"14:30 – 15:00 · CLOSE", q:"Land it", say:"“No new licenses, no new logins, Airtable stays the source of truth — and everything you just saw is clickable, not slides.”",
         body:"Leave time for her questions. Likely ones, 30 seconds each: Why not Asana? (No backward-computed templates, assigns to people not roles, per-seat cost.) Does Airtable scale? (It's what NMU runs today; schema is documented and portable.) Who maintains it? (Runbook + user guide are deliverables.)",
         btns:[["Back to All Projects","guide-projects"]]}
      ];
      beats.forEach(function(b){
        h += '<div class="beat"><div class="b-time">'+b.time+'</div><h4>'+esc(b.q)+'</h4><div class="say">'+esc(b.say)+'</div><p>'+esc(b.body)+'</p><div style="display:flex;gap:8px;flex-wrap:wrap">';
        b.btns.forEach(function(btn){ h += '<button class="btn btn-teal btn-sm" data-act="'+btn[1]+'">'+esc(btn[0])+'</button>'; });
        h += '</div></div>';
      });
      h += '</div>';
      g.innerHTML = h;
    }
    function openGuide(){ renderGuide(); document.getElementById("guideDrawer").classList.add("open"); document.getElementById("scrim").classList.add("on"); }
    function closeGuide(){ document.getElementById("guideDrawer").classList.remove("open"); document.getElementById("scrim").classList.remove("on"); }

    /* ================================================================
       ROLE PICKER
       ================================================================ */
    

    
    function showStaffRoles(){
      var g = document.getElementById("roleGrid");

      // Get unique roles from Airtable tasks
      var availableRoles = [...new Set(
        allTasks().flatMap(function(x){
          return x.t.assignedRoles || [];
        })
      )].sort();

      var h = '<div style="width:100%;grid-column:1/-1;">' +
        '<button data-act="back-to-roles" style="margin-bottom:16px;">← Back</button>' +
        '<h3 style="margin-bottom:8px;">Select your NMU role</h3>' +
        '<p style="margin-bottom:16px;color:#718096;">Choose the role whose assigned tasks you want to view.</p>' +
        '<select id="staffRoleSelect" style="width:100%;padding:12px;border:1px solid #dbe5ee;border-radius:8px;font-size:15px;">';

      availableRoles.forEach(function(roleName){
        h += '<option value="' + esc(roleName) + '">' + esc(roleName) + '</option>';
      });

      h += '</select>' +
        '<button class="role-card" data-act="enter-staff-role" style="margin-top:16px;width:100%;">' +
        '<b>Continue →</b>' +
        '</button>' +
        '</div>';

      g.innerHTML = h;
    }

    
    function renderRolePicker(){
      var g = document.getElementById("roleGrid");

      var h = '';

      // Program Manager
      h += '<button class="role-card" data-act="pick-role" data-role="pm">' +
        '<b>Program Manager</b>' +
        '<div class="r-role">Management Access</div>' +
        '<p>View all projects and oversee onboarding tasks.</p>' +
        '<div class="enter">Enter as Manager →</div>' +
        '</button>';

      // Team Member
      h += '<button class="role-card" data-act="show-staff-roles">' +
        '<b>Team Member</b>' +
        '<div class="r-role">Staff Access</div>' +
        '<p>View tasks assigned to your NMU role.</p>' +
        '<div class="enter">Select your role →</div>' +
        '</button>';

      // Host Partner
      h += '<button class="role-card" data-act="pick-role" data-role="viewer">' +
        '<b>Host Partner</b>' +
        '<div class="r-role">Viewer Access</div>' +
        '<p>View onboarding project information.</p>' +
        '<div class="enter">Enter as Viewer →</div>' +
        '</button>';

      g.innerHTML = h;
    }



    function setRole(k, silent, airtableRole){
      state.role = k;
      if (airtableRole) {
        state.selectedAirtableRole = airtableRole;
      }
      var r = role();
      state.view = r.can.mywork && k==="member" ? "mywork" : "projects";
      if (!r.can.mywork && state.view==="mywork") state.view="projects";
      if (!r.can.admin && state.view==="admin") state.view="projects";
      if (!r.can.reminders && state.view==="reminders") state.view="projects";
      state.selectedTask = null; state.addTaskOpen = false;
      document.getElementById("roleOverlay").classList.add("hidden");
      render();
      if (!silent) toast("You're now viewing as "+me().name, r.label+" · permissions updated");
    }

    function openEditTaskModal(p, t) {
      // Remove any existing popup
      var existing = document.getElementById("editTaskOverlay");
      if (existing) existing.remove();

      // Collect the actual roles from this project's tasks
      var availableRoles = [...new Set(
        p.tasks.flatMap(function(task) {
          return task.assignedRoles || [];
        })
      )].sort();

      var overlay = document.createElement("div");
      overlay.id = "editTaskOverlay";
      overlay.className = "edit-task-overlay";

      overlay.innerHTML =
        '<div class="edit-task-modal">' +
          '<h2>Edit Task</h2>' +

          '<label>Task Name</label>' +
          '<input type="text" id="editTaskTitle" value="' + esc(t.title) + '">' +

          '<label>Assigned Role</label>' +
          '<select id="editTaskRole">' +
            availableRoles.map(function(roleName) {
              return '<option value="' + esc(roleName) + '"' +
                ((t.assignedRoles || []).includes(roleName) ? ' selected' : '') +
                '>' + esc(roleName) + '</option>';
            }).join("") +
          '</select>' +

          '<label>Due Date</label>' +
          '<input type="date" id="editTaskDue" value="' + esc(t.due || "") + '">' +

          '<label>Status</label>' +
          '<select id="editTaskStatus">' +
            '<option value="todo"' + (!t.done && !t.blocked ? ' selected' : '') + '>To Do</option>' +
            '<option value="progress">In Progress</option>' +
            '<option value="blocked"' + (t.blocked ? ' selected' : '') + '>Blocked</option>' +
            '<option value="done"' + (t.done ? ' selected' : '') + '>Completed</option>' +
          '</select>' +

          '<div class="edit-task-actions">' +
            '<button class="btn btn-ghost btn-sm" data-act="delete-edit-task" data-pid="' + p.id + '" data-tid="' + t.id + '">Delete Task</button>' +
            '<div style="display:flex;gap:8px;">' +
              '<button class="btn btn-ghost btn-sm" data-act="cancel-edit-task">Cancel</button>' +
              '<button class="btn btn-teal btn-sm" data-act="save-edit-task" data-pid="' + p.id + '" data-tid="' + t.id + '">Save Changes</button>' +
            '</div>' +
          '</div>' +
        '</div>';

      document.body.appendChild(overlay);
    }

    /* ================================================================
       ACTIONS (event delegation)
       ================================================================ */
    document.addEventListener("click", function(ev){
      var el = ev.target.closest("[data-act]");
      if (!el) return;
      var act = el.dataset.act;

      if (act==="toggle-task"){ /* handled on change */ return; }

      if (act === "edit-task") {
        // Program Manager only
        if (state.role !== "pm") {
          toast("Only Program Managers can edit tasks");
          return;
        }

        var editProject = findProj(el.dataset.pid);
        if (!editProject) return;

        var editTask = findTask(editProject, el.dataset.tid);
        if (!editTask) return;

        openEditTaskModal(editProject, editTask);
        return;
      } 

      if (act === "save-edit-task") {
        // Program Manager only
        if (state.role !== "pm") {
          toast("Only Program Managers can edit tasks");
          return;
        }

        var p = findProj(el.dataset.pid);
        if (!p) return;

        var t = findTask(p, el.dataset.tid);
        if (!t) return;

        // Read the edited values
        var newTitle = document.getElementById("editTaskTitle").value.trim();
        var newRole = document.getElementById("editTaskRole").value;
        var newDue = document.getElementById("editTaskDue").value;
        var newStatus = document.getElementById("editTaskStatus").value;

        // Validate required fields
        if (!newTitle) {
          toast("Task name cannot be empty");
          return;
        }

        if (!newDue) {
          toast("Please select a due date");
          return;
        }

        // Update the task in memory
        t.title = newTitle;
        t.assignedRoles = [newRole];
        t.due = newDue;

        // Update task status
        t.done = (newStatus === "done");
        t.blocked = (newStatus === "blocked");

        // Preserve In Progress separately
        t.status = newStatus;

        // Record activity
        logActivity(p, "updated task: “" + newTitle + "”");

        // Close popup
        document.getElementById("editTaskOverlay").remove();

        // Refresh the interface
        render();

        toast("Task updated successfully", "Changes saved in prototype only");
        return;
      }

      if (act === "cancel-edit-task") {
        var overlay = document.getElementById("editTaskOverlay");
        if (overlay) overlay.remove();
        return;
      } 

      if (act === "delete-edit-task") {
        if (state.role !== "pm") {
          toast("Only Program Managers can delete tasks");
          return;
        }

        var p = findProj(el.dataset.pid);
        if (!p) return;

        var t = findTask(p, el.dataset.tid);
        if (!t) return;

        var confirmed = confirm(
          'Are you sure you want to delete "' + t.title + '"?\n\n' +
          'This will remove the task from the current prototype session.'
        );

        if (!confirmed) return;

        p.tasks = p.tasks.filter(function(task) {
          return task.id !== t.id;
        });

        logActivity(p, 'deleted task: "' + t.title + '"');

        document.getElementById("editTaskOverlay")?.remove();

        render();

        toast("Task deleted", "Removed from prototype only — Airtable is unchanged");
        return;
      }

      if (act==="show-staff-roles"){
        showStaffRoles();
        return;
      }

      if (act==="back-to-roles"){
        renderRolePicker();
        return;
      }

      if (act==="enter-staff-role"){
        var selectedRole = document.getElementById("staffRoleSelect").value;
        setRole("member", false, selectedRole);
        return;
      }

      if (act==="pick-role"){
        setRole(el.dataset.role, false, el.dataset.airtableRole);
        return;
      }
      if (act==="switch-role"){ renderRolePicker(); document.getElementById("roleOverlay").classList.remove("hidden"); return; }
      if (act==="nav"){ go(el.dataset.view); return; }
      if (act==="back-projects"){
        state.view = "projects";
        render();
        window.scrollTo(0, 0);
        return;
      }
      if (act==="open-project"){
        state.selectedProject = el.dataset.id;
        state.addTaskOpen = false;
        state.view = "project-detail";
        render();
        window.scrollTo(0, 0);
        return;
      }
      if (act==="clear-filter"){ state.statusFilter="All statuses"; state.search=""; render(); return; }
      if (act==="select-task"){ state.selectedTask = el.dataset.tid; renderMain(false); return; }

      if (act==="toggle-add-task"){ state.addTaskOpen = !state.addTaskOpen; renderMain(false); renderSidebar(); return; }
      if (act==="add-task"){
        if (!role().can.addTask) {
          toast("Only Program Managers can create tasks");
          return;
        }

        var p = findProj(el.dataset.id);
        if (!p) return;

        var title = document.getElementById("ntTitle").value.trim();
        if (!title){
          toast("Give the task a title first");
          return;
        }

        var who = document.getElementById("ntWho").value;
        var due = document.getElementById("ntDue").value;

        if (!due) {
          toast("Please select a due date");
          return;
        }

        var nt = T(title, projStage(p), "sam", due, "Medium", false);

        nt.assignedRoles = [who];

        p.tasks.push(nt);

        logActivity(p, "assigned a new task: “"+title+"” to "+who);

        state.addTaskOpen = false;
        render();

        toast("Task assigned to "+who, title+" · added to "+p.name);
        return;
      }
      if (act==="save-note"){
        var p2 = findProj(el.dataset.id);
        var val = document.getElementById("noteEdit").value;
        p2.note = val;
        logActivity(p2, "updated the internal notes");
        render();
        toast("Note saved", "Synced to Airtable (demo)");
        return;
      }
      if (act==="open-doc"){ toast("Demo document", "“"+el.dataset.name+"” lives in Google Drive — previews aren't wired up in the prototype."); return; }
      if (act==="remind"){
        var rp = findProj(el.dataset.pid), rt = findTask(rp, el.dataset.tid);
        state.sentReminders[rp.id+":"+rt.id] = true;
        logActivity(rp, "sent an email reminder to "+PEOPLE[rt.who].name+" about “"+rt.title+"”");
        render();
        toast("Reminder sent to "+PEOPLE[rt.who].name, "Via NMU email (demo — nothing actually sent)");
        return;
      }
      if (act==="reassign"){
        var ap = findProj(el.dataset.pid), at = findTask(ap, el.dataset.tid);
        var order = ["dana","sam","marcus","priya","elena"];
        var nxt = order[(order.indexOf(at.who)+1)%order.length];
        at.who = nxt;
        logActivity(ap, "reassigned “"+at.title+"” to "+PEOPLE[nxt].name);
        render();
        toast("Reassigned to "+PEOPLE[nxt].name, "Click Reassign again to cycle to the next teammate (demo shortcut)");
        return;
      }
      if (act==="toggle-block"){
        var bp = findProj(el.dataset.pid), bt = findTask(bp, el.dataset.tid);
        bt.blocked = !bt.blocked;
        logActivity(bp, (bt.blocked?"marked":"unmarked")+" “"+bt.title+"” as blocked");
        render();
        toast(bt.blocked ? "Task marked blocked" : "Block cleared", bt.title);
        return;
      }
      if (act==="add-comment"){
        var cp = findProj(el.dataset.pid), ct = findTask(cp, el.dataset.tid);
        var inp = document.getElementById("commentInput");
        var txt = inp.value.trim();
        if (!txt){ toast("Write a comment first"); return; }
        ct.comments.push({who: role().person, when:"Just now", text: txt});
        logActivity(cp, "commented on “"+ct.title+"”");
        render();
        toast("Comment posted");
        return;
      }
      if (act==="my-new-task"){
        if (!role().can.addTask){
          toast("Only Program Managers can create tasks");
          return;
        }

        var firstProject = projects[0];

        if (firstProject){
          state.selectedProject = firstProject.id;
          state.view = "project-detail";
          state.addTaskOpen = true;
          render();
          window.scrollTo(0, 0);
        }

        return;
      }
      if (act==="hist-pick"){ state.histProject = el.dataset.id; renderMain(false); return; }
      if (act==="sync"){
        var now = new Date();
        state.lastSync = now.toLocaleDateString("en-US",{month:"short",day:"numeric"})+", "+now.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});
        var sw = document.getElementById("syncWhen"); if (sw) sw.textContent = state.lastSync;
        toast("Synced with Airtable", "All projects, tasks, and notes are up to date (demo)");
        return;
      }
      /* wizard */
      if (act==="wizard"){ openWizard(); return; }
      if (act==="wiz-close"){ closeWizard(); return; }
      if (act==="wiz-profile"){ wiz.profile = el.dataset.k; renderWizard(); return; }
      if (act==="wiz-back"){ wiz.step--; renderWizard(); window.scrollTo({top:0}); return; }
      
      if (act==="wiz-next"){
        if (wiz.step===1){
          var pt2 = document.getElementById("wzProgramType");
          if (pt2) wiz.programType = pt2.value;

          var nm2 = document.getElementById("wzName");
          if (nm2) wiz.name = nm2.value;

          if (!wiz.programType){
            wizError("Please select a program type to continue.");
            return;
          }

          if (!wiz.name.trim()){
            wizError("Give the project a name to continue — it's how the site will appear everywhere in the Hub.");
            return;
          }
        }

        wiz.step++;
        renderWizard();
        window.scrollTo({top:0});
        return;
      }

      if (act==="wiz-create"){ createProject(); return; }
      /* demo guide */
      if (act==="guide"){ openGuide(); return; }
      if (act==="guide-close"){ closeGuide(); return; }
      if (act==="guide-projects"){ closeGuide(); go("projects"); return; }
      if (act==="guide-mywork"){ closeGuide(); if (role().can.mywork) go("mywork"); else { toast("Host partners don't have a My Work view", "That's the point of this beat — switch to Dana or Priya to show it"); } return; }
      if (act==="guide-reminders"){ closeGuide(); if (role().can.reminders) go("reminders"); else go("projects"); return; }
      if (act==="guide-assumptions"){ closeGuide(); go("assumptions"); return; }
      if (act==="guide-history"){ closeGuide(); go("history"); return; }
      if (act==="guide-wizard"){ closeGuide(); if (role().can.create) openWizard(); else toast("Only the Program Manager can create projects", "Switch to Dana to run the wizard"); return; }
      if (act==="guide-role-pm"){ setRole("pm"); return; }
      if (act==="guide-role-member"){ setRole("member"); return; }
      if (act==="guide-role-viewer"){ setRole("viewer"); return; }
    });

    /* task check-off — the heart of the prototype */
    document.addEventListener("change", function(ev){
      var el = ev.target.closest("[data-act='toggle-task']");
      if (!el || el.disabled) return;
      var p = findProj(el.dataset.pid), t = findTask(p, el.dataset.tid);
      if (!t) return;
      t.done = el.checked;
      if (t.done){ t.blocked = false; }
      var stageBefore = null;
      /* record actual stage completion when the last open task in a stage closes */
      STAGES.forEach(function(s){
        var st = p.tasks.filter(function(x){return x.stage===s});
        if (st.length && st.every(function(x){return x.done}) && !p.actual[s]) p.actual[s] = iso(TODAY);
        if (st.length && st.some(function(x){return !x.done}) && p.actual[s] && s!=="Complete") { /* keep historical actuals */ }
      });
      logActivity(p, (t.done?"completed":"reopened")+" the task “"+t.title+"”");

      // Save the current scroll position
      var scrollY = window.scrollY;

      // Remove focus from the checkbox before rebuilding the page
      el.blur();

      render();

      // Restore the previous scroll position
      window.scrollTo(0, scrollY);

      if (projComplete(p)) toast(p.name+" is complete", "All tasks done — handoff archived");
      
      else toast(t.done ? "Task completed" : "Task reopened", p.name+" is now at "+projProgress(p)+"% · stage: "+projStage(p));
    });

    document.getElementById("scrim").addEventListener("click", closeGuide);
    document.addEventListener("keydown", function(ev){
      if (ev.key==="Escape"){ closeGuide(); if (state.view==="new-project") closeWizard(); }
    });


    /* ---------- Airtable integration ---------- */
    async function loadAirtableData() {
      try {
        const response = await fetch("/.netlify/functions/getWork");

        if (!response.ok) {
          throw new Error("Airtable request failed");
        }

        const data = await response.json();

        console.log("Airtable connection successful!");
        console.log("Work records:", data.Work?.length);
        console.log("Steps records:", data.Steps?.length);
        console.log("Session records:", data.Session?.length);
        console.log("Site records:", data.Site?.length);
        console.log("Roles records:", data.Roles?.length);

        return data;
      } catch (error) {
        console.error("Unable to load Airtable data:", error.message);
        return null;
      }
    }

    function airtableSessionToProject(session) {
      return P({
        id: session.id,
        name: session.name || "Unnamed Session",
        start: session.start,
        end: session.end,
        cohort: "Airtable session",
        profile: "community",
        owner: "sam",
        launch: session.end || session.start || "2026-12-01",
        atRisk: false,
        note: "Live session and task data from Airtable. Profile, owner, and stages are demo placeholders.",
        docs: [],
        actual: {},
        activity: [],
        tasks: session.tasks.map(function(task) {
          return {
            id: task.id,
            title: task.title,
            stage: "Intake",
            who: "sam",
            assignedRoles: task.assignedRoles || [],
            due: task.due,
            pri: "Medium",
            done: task.done,
            started: false,
            blocked: false,
            note: "Assigned roles: " + task.assignedRoles.join(", "),
            doc: null,
            comments: []
          };
        })
      });
    }

    function mapAirtableData(data) {
      const stepsById = new Map(
        data.Steps.map(record => [record.id, record.fields])
      );

      const rolesById = new Map(
        data.Roles.map(record => [
          record.id,
          record.fields["Role Name"]
        ])
      );

      const workTasks = data.Work.map(record => {
        const fields = record.fields;
        const step = stepsById.get(fields.Steps?.[0]);

        if (fields["Due Date"]?.startsWith("2026-05-2")) {
          console.log("Task:", step?.["Short Description"]);
          console.log("Raw Airtable date:", fields["Due Date"]);
          console.log("Displayed date:", fmt(d(fields["Due Date"])));
        }

        return {
          id: record.id,
          title: step?.["Short Description"] || "Untitled task",
          due: fields["Due Date"]
            ? new Intl.DateTimeFormat("en-CA", {
                timeZone: "America/Los_Angeles",
                year: "numeric",
                month: "2-digit",
                day: "2-digit"
              }).format(new Date(fields["Due Date"] + "T00:00:00Z"))
            : null,
          status: fields.Status || "Not Complete",
          done: (fields.Status || "").trim().toLowerCase() === "complete",
          assignedRoles: (fields.Assignee || []).map(
            id => rolesById.get(id) || "Unknown role"
          )
        };
      });

      console.log("Mapped Airtable tasks:", workTasks.length);

      const sessions = data.Session.map(session => {
      const sessionTasks = workTasks.filter(task =>
        data.Work.some(record =>
          record.id === task.id &&
          (record.fields.Session || []).includes(session.id)
        )
      );

        return {
          id: session.id,
          name: session.fields["Session Name"],
          tasks: sessionTasks,
          start: session.fields["Start Date"] || null,
          end: session.fields["End Date"]
            ? new Intl.DateTimeFormat("en-CA", {
                timeZone: "America/Los_Angeles",
                year: "numeric",
                month: "2-digit",
                day: "2-digit"
              }).format(new Date(session.fields["End Date"] + "T00:00:00Z"))
            : null
        };
      });

      console.log("Mapped sessions:", sessions);

      return { workTasks, sessions };
    }

    loadAirtableData().then(data => {
      if (data) {
        const { sessions } = mapAirtableData(data);

        if (sessions.length > 0) {
          projects = sessions.map(airtableSessionToProject);

          state.selectedProject = projects[0].id;

          renderRolePicker(); // Refresh role cards after Airtable loads
          render();
        }
      }
    });

    /* ---------- boot ---------- */
    renderRolePicker();
    state.role = "pm"; /* sensible defaults behind the picker */
    render();