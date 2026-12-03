
"use strict";

/* ================================================================
   RENDER — My Work
   ================================================================ */

function renderMyWork() {
  var mine = allTasks().filter(function(x) {
    return isAssignedToMe(x.t);
  });

  mine.sort(function(a, b) {
    return (a.t.due || "").localeCompare(b.t.due || "");
  });

  var open = mine.filter(function(x) {
    return !x.t.done;
  });

  var dueWeek = open.filter(function(x) {
    var days = daysBetween(TODAY, d(x.t.due));
    return days >= 0 && days <= 7;
  }).length;

  var doneCount = mine.filter(function(x) {
    return x.t.done;
  }).length;

  var activeProjects = new Set(open.map(function(x) {
    return x.p.id;
  })).size;

  var shown = mine.filter(function(x) {
    if (state.myFilter === "Open") return !x.t.done;
    if (state.myFilter === "Completed") return x.t.done;
    if (state.myFilter === "Overdue") {
      return !x.t.done && d(x.t.due) < TODAY;
    }
    return true;
  });

  var sel = state.selectedTask
    ? mine.filter(function(x) {
        return x.t.id === state.selectedTask;
      })[0]
    : shown[0] || mine[0];

  var h = '';

  h += '<div class="page-head"><div><h1>My Work</h1><p class="sub">Everything assigned to you, in one place.</p></div>';

  h += '<div class="head-actions"><select class="select" id="myFilter" aria-label="Filter my tasks">';

  ["All", "Open", "Overdue", "Completed"].forEach(function(f) {
    h += '<option ' +
      (state.myFilter === f ? "selected" : "") +
      '>' + f + '</option>';
  });

  h += '</select>';

  if (role().can.addTask) {
    h += '<button class="btn btn-teal" data-act="my-new-task">' +
      icon("plus", 15) + ' New Task</button>';
  }

  h += '</div></div>';

  h += '<div class="kpis">';

  h += '<div class="kpi"><div class="kpi-ic teal">' +
    icon("clock", 21) +
    '</div><div><div class="num">' +
    dueWeek +
    '</div><div class="lbl">Due this week</div><div class="note"><b>' +
    open.filter(function(x) {
      return daysBetween(TODAY, d(x.t.due)) >= 0 &&
        daysBetween(TODAY, d(x.t.due)) <= 2;
    }).length +
    '</b> due in the next 48 hours</div></div></div>';

  h += '<div class="kpi"><div class="kpi-ic amber">' +
    icon("bell", 21) +
    '</div><div><div class="num">' +
    overdueCount() +
    '</div><div class="lbl">Open reminders</div><div class="note">Across all projects</div></div></div>';

  h += '<div class="kpi"><div class="kpi-ic green">' +
    icon("checkc", 21) +
    '</div><div><div class="num">' +
    doneCount +
    '</div><div class="lbl">Completed</div><div class="note">Of ' +
    mine.length +
    ' tasks assigned to you</div></div></div>';

  h += '<div class="kpi"><div class="kpi-ic slate">' +
    icon("grid", 21) +
    '</div><div><div class="num">' +
    activeProjects +
    '</div><div class="lbl">Active projects</div><div class="note">With open work for you</div></div></div>';

  h += '</div>';

  h += '<div class="split"><div class="card table-card"><div style="overflow-x:auto"><table><thead><tr><th style="width:40px"></th><th>Task</th><th>Project</th><th>Due Date</th><th>Status</th></tr></thead><tbody>';

  if (!shown.length) {
    h += '<tr class="empty-row"><td colspan="5">Nothing here — no tasks match this filter.</td></tr>';
  }

  shown.forEach(function(x) {
    var t = x.t;
    var st = taskStatus(t);

    var stPill = st === "Completed"
      ? '<span class="pill green"><i></i>Completed</span>'
      : st === "Blocked"
      ? '<span class="pill red"><i></i>Blocked</span>'
      : st === "Overdue"
      ? '<span class="pill red"><i></i>Overdue</span>'
      : st === "In Progress"
      ? '<span class="pill teal"><i></i>In Progress</span>'
      : '<span class="pill slate"><i></i>Not Started</span>';

    h += '<tr class="row-click ' +
      (sel && sel.t.id === t.id ? "sel" : "") +
      '" data-act="select-task" data-tid="' +
      esc(t.id) + '">';

    h += '<td><input type="checkbox" class="cbx" ' +
      'data-act="toggle-task" ' +
      'data-pid="' + esc(x.p.id) + '" ' +
      'data-tid="' + esc(t.id) + '" ' +
      (t.done ? 'checked ' : '') +
      (canToggle(t) ? '' : 'disabled ') +
      'aria-label="' + esc(t.title) + '"></td>';

    h += '<td><span class="pname" style="font-size:14px;' +
      (t.done
        ? "color:var(--muted);text-decoration:line-through;font-weight:500"
        : "") +
      '">' + esc(t.title) + '</span></td>';

    h += '<td style="color:var(--ink-2)">' +
      esc(x.p.name) + '</td>';

    h += '<td style="white-space:nowrap">' +
      fmtFull(d(t.due)) +
      '</td><td style="width:150px;min-width:150px;white-space:nowrap;">' +
      stPill + '</td></tr>';
  });

  h += '</tbody></table></div></div>';

  h += sel
    ? renderTaskPanel(sel.p, sel.t)
    : '<div class="card panel"><p style="color:var(--muted)">Select a task to see its detail.</p></div>';

  h += '</div>';

  return h;
}


/* ================================================================
   RENDER — Task Detail Panel
   ================================================================ */

function renderTaskPanel(p, t) {
  var h = '<div class="card panel">';

  h += '<div class="panel-eyebrow">TASK DETAIL</div><h2 style="font-size:18px">' +
    esc(t.title) + '</h2>';

  h += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px 18px;margin-top:14px">';

  var ownerDisplay = t.assignedRoles && t.assignedRoles.length
    ? t.assignedRoles.join(", ")
    : "Unassigned";

  h += '<div><div class="panel-eyebrow">ASSIGNED ROLES</div><div style="margin-top:5px;font-size:13.5px;font-weight:700">' +
    esc(ownerDisplay) + '</div></div>';

  h += '<div><div class="panel-eyebrow">DUE DATE</div><div style="font-weight:700;margin-top:7px;font-size:13.5px">' +
    fmtFull(d(t.due)) + '</div></div>';

  h += '<div><div class="panel-eyebrow">PROJECT</div><div style="margin-top:5px"><button class="link-btn" data-act="open-project" data-id="' +
    esc(p.id) +
    '" style="font-size:13.5px;color:var(--navy);font-weight:700">' +
    esc(p.name) + '</button></div></div>';

  h += '</div>';

  if (t.note) {
    h += '<div class="panel-sec"><h3>NOTES</h3><p style="margin:8px 0 0;color:var(--ink-2);line-height:1.6;font-size:13.5px">' +
      esc(t.note) + '</p></div>';
  }

  if (t.doc) {
    h += '<div class="panel-sec"><h3>LINKED DOCUMENT</h3><div class="doc-row" style="margin-top:9px"><span class="doc-ic">GD</span><div><div class="d-name">' +
      esc(t.doc.name) +
      '</div><div class="d-meta">' +
      esc(t.doc.meta) +
      '</div></div><button class="open" data-act="open-doc" data-name="' +
      esc(t.doc.name) + '">Open ↗</button></div></div>';
  }

  h += '<div class="panel-sec"><h3>COMMENTS</h3><div style="margin-top:10px">';

  if (!t.comments.length) {
    h += '<p style="color:var(--muted);font-size:13px;margin:0 0 10px">No comments yet.</p>';
  }

  t.comments.forEach(function(c) {
    h += '<div class="comment">' +
      avatar(PEOPLE[c.who], "sm") +
      '<div class="bubble"><div class="c-head"><b>' +
      esc(PEOPLE[c.who].name) +
      '</b><span>' +
      esc(c.when) +
      '</span></div><p>' +
      esc(c.text) +
      '</p></div></div>';
  });

  h += '<div class="comment-add"><input id="commentInput" type="text" placeholder="Add a comment…" aria-label="Add a comment"><button class="btn btn-ghost btn-sm" data-act="add-comment" data-pid="' +
    esc(p.id) +
    '" data-tid="' +
    esc(t.id) +
    '">Post</button></div>';

  h += '</div></div>';

  h += '<div style="display:flex;gap:10px;margin-top:22px;flex-wrap:wrap">';

  /* Admin task editing */

  if (role().can.editAll) {
    h += '<button class="btn btn-ghost" ' +
      'data-act="reassign" ' +
      'data-pid="' + esc(p.id) + '" ' +
      'data-tid="' + esc(t.id) + '">' +
      'Edit Task</button>';
  }

  /* Task status dropdown */

  h += '<div style="width:100%;margin-top:8px;">';

  h += '<div class="panel-eyebrow" style="margin-bottom:6px;">TASK STATUS</div>';

  h += '<select class="select" ' +
    'style="width:100%;" ' +
    'aria-label="Task status" ' +
    'data-act="update-task-status" ' +
    'data-pid="' + esc(p.id) + '" ' +
    'data-tid="' + esc(t.id) + '" ' +
    (canToggle(t) ? '' : 'disabled ') +
    '>';

  [
    "Not Started",
    "In Progress",
    "Blocked",
    "Complete"
  ].forEach(function(status) {
    h += '<option value="' + esc(status) + '"' +
      (t.status === status ? ' selected' : '') +
      '>' + esc(status) + '</option>';
  });

  h += '</select></div>';

  h += '</div></div>';

  return h;
}
