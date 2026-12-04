"use strict";

function renderHistory() {
  const p = findProj(state.histProject) || projects[0];

  let h = '<div class="page-head"><div>';
  h += '<h1>Project History</h1>';
  h += '<p class="sub">Compare planned deadlines with actual task completion dates.</p>';
  h += '</div></div>';

  if (!p) {
    return h + '<div class="card history-empty">No projects available.</div>';
  }

  h += '<div class="banner-note">';
  h += icon("hist", 17);
  h += '<div>Track task completion and deadline variance to support future onboarding planning and template improvements.</div>';
  h += '</div>';

  // Project selector
  h += '<div class="hist-chips">';

  projects.forEach(function(project) {
    h += '<button class="chip ' +
      (project.id === p.id ? "sel" : "") +
      '" data-act="hist-pick" data-id="' +
      esc(project.id) + '">' +
      esc(project.name) + '</button>';
  });

  h += '</div>';

  const tasks = [...p.tasks].sort(function(a, b) {
    return (a.due || "9999-12-31")
      .localeCompare(b.due || "9999-12-31");
  });

  const completed = tasks.filter(t => t.done).length;

  // Project summary
  h += '<div class="history-summary">';
  h += '<span><b>' + tasks.length + '</b> total tasks</span>';
  h += '<span><b>' + completed + '</b> completed</span>';
  h += '<span><b>' + (tasks.length - completed) + '</b> remaining</span>';
  h += '</div>';

  // Task history table
  h += '<div class="card table-card">';
  h += '<div class="history-table-wrap">';
  h += '<table class="history-table">';
  h += '<thead><tr>';
  h += '<th>Task</th>';
  h += '<th>Assigned Role</th>';
  h += '<th>Calculated Due Date</th>';
  h += '<th>Effective Due Date</th>';
  h += '<th>Actual Completion</th>';
  h += '<th>Variance</th>';
  h += '<th>Status</th>';
  h += '</tr></thead><tbody>';

  if (!tasks.length) {
    h += '<tr class="empty-row">';
    h += '<td colspan="7">No tasks available for this project.</td>';
    h += '</tr>';
  }

  tasks.forEach(function(t) {
    let variance = "—";

    if (t.completedDate && t.due) {
      const difference = Math.round(
        (
          Date.parse(t.completedDate + "T00:00:00Z") -
          Date.parse(t.due + "T00:00:00Z")
        ) / 86400000
      );

      if (difference === 0) {
        variance = '<span class="history-on-time">On time</span>';
      } else if (difference > 0) {
        variance = '<span class="history-late">' +
          difference + 'd late</span>';
      } else {
        variance = '<span class="history-early">' +
          Math.abs(difference) + 'd early</span>';
      }
    }

    const status = taskStatus(t);

    const statusClasses = {
      "Completed": "green",
      "In Progress": "teal",
      "Not Started": "slate",
      "Blocked": "amber",
      "Overdue": "amber"
    };

    const statusClass = statusClasses[status] || "slate";

    h += '<tr>';

    h += '<td class="history-task-title">' +
      esc(t.title) + '</td>';

    h += '<td>' +
      esc((t.assignedRoles || []).join(", ") || "Unassigned") +
      '</td>';

    h += '<td>' +
      historyDate(t.originalDue) +
      '</td>';

    h += '<td>' +
      historyDate(t.due);

    if (t.customDue) {
      h += '<span class="history-custom-date">Custom</span>';
    }

    h += '</td>';

    h += '<td>' +
      historyDate(t.completedDate) +
      '</td>';

    h += '<td>' + variance + '</td>';

    h += '<td><span class="pill ' +
      statusClass + '"><i></i>' +
      esc(status) + '</span></td>';

    h += '</tr>';
  });

  h += '</tbody></table></div></div>';

  h += '<p class="history-footnote">';
  h += 'Variance compares the recorded completion date with the current effective due date. ';
  h += 'Calculated due dates are based on the project schedule and template task offsets.';
  h += '</p>';

  return h;
}

function historyDate(value) {
  return value ? esc(fmtYr(d(value))) : "—";
}