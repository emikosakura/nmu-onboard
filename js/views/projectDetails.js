
"use strict";

/* ---------- Project Details filters ---------- */

let detailFilters = {
  projectId: null,
  search: "",
  role: "",
  status: "",
  priority: "",
  sort: "due-asc"
};

function resetDetailFilters(projectId) {
  detailFilters = {
    projectId: projectId,
    search: "",
    role: "",
    status: "",
    priority: "",
    sort: "due-asc"
  };
}

/* ---------- Task display helpers ---------- */

function detailTaskStatus(t) {
    if (t.done) return "Completed";
    if (t.blocked) return "Blocked";
    if (t.started) return "In Progress";
    if (t.due && d(t.due) < TODAY) return "Overdue";
    return "Not Started";
}

function detailStatusPill(t) {
  const status = detailTaskStatus(t);

  const colors = {
    "Completed": "green",
    "Overdue": "red",
    "Blocked": "amber",
    "In Progress": "detail-blue",
    "Not Started": "slate"
  };

  return `
    <span class="pill ${colors[status]}">
      <i></i>${esc(status)}
    </span>
  `;
}

function detailPriorityPill(t) {
  const colors = {
    "High": "pri-high",
    "Medium": "pri-med",
    "Low": "pri-low"
  };

  if (!t.pri) {
    return '<span class="detail-muted">—</span>';
  }

  return `
    <span class="pill ${colors[t.pri] || "slate"}">
      ${esc(t.pri)}
    </span>
  `;
}

/* ---------- Filter and sort tasks ---------- */

function filteredDetailTasks(p) {
  const query = detailFilters.search
    .trim().toLowerCase();

  const list = p.tasks.filter(t => {
    const roles = t.assignedRoles || [];

    if (
      detailFilters.role &&
      !roles.includes(detailFilters.role)
    ) return false;

    if (
      detailFilters.status &&
      detailTaskStatus(t) !== detailFilters.status
    ) return false;

    if (detailFilters.priority === "none") {
      if (t.pri) return false;
    } else if (
      detailFilters.priority &&
      t.pri !== detailFilters.priority
    ) return false;

    const searchable = [
      t.title,
      ...roles
    ].join(" ").toLowerCase();

    return !query || searchable.includes(query);
  });

  const priorityOrder = {
    High: 0,
    Medium: 1,
    Low: 2
  };

  function compareDueDates(a, b, descending = false) {
    if (!a.due && !b.due) return 0;
    if (!a.due) return 1;
    if (!b.due) return -1;

    return descending
      ? b.due.localeCompare(a.due)
      : a.due.localeCompare(b.due);
  }

  list.sort((a, b) => {
    switch (detailFilters.sort) {
      case "due-desc":
        return compareDueDates(a, b, true);

      case "priority":
        return (
          (priorityOrder[a.pri] ?? 3) -
          (priorityOrder[b.pri] ?? 3)
        ) || compareDueDates(a, b);

      case "name":
        return a.title.localeCompare(b.title);

      default:
        return compareDueDates(a, b);
    }
  });

  return list;
}

/* ---------- Task table rows ---------- */

function renderDetailTaskRows(p, list) {
  const isAdmin =
    authenticatedUser?.permission === "Admin";

  if (!list.length) {
    return `
      <tr class="empty-row">
        <td colspan="${isAdmin ? 7 : 6}">
          No tasks match your filters.
        </td>
      </tr>
    `;
  }

  return list.map(t => {
    const can = canToggle(t);

    const pending = pendingTaskUpdates.has(t.id);

    const roles = t.assignedRoles || [];

    const checkboxTitle = pending
      ? "Saving task..."
      : can
        ? (t.done ? "Reopen task" : "Complete task")
        : "You do not have permission to update this task";

    return `
      <tr class="${t.done ? "detail-task-completed" : ""}">

        <td class="detail-checkbox-cell">
          <input
            type="checkbox"
            class="cbx"
            data-act="toggle-task"
            data-pid="${esc(p.id)}"
            data-tid="${esc(t.id)}"
            ${t.done ? "checked" : ""}
            ${!can || pending ? "disabled" : ""}
            aria-label="${esc(t.title)}"
            title="${esc(checkboxTitle)}">
        </td>

        <td>
            <button type="button"
                class="detail-task-title mywork-task-link"
                data-mywork-task="${esc(t.id)}"
                data-mywork-project="${esc(p.id)}">
                ${esc(t.title)}
            </button>
        </td>

        <td>
          <div class="detail-task-roles">
            ${roles.length
              ? roles.map(roleName => `
                  <span>${esc(roleName)}</span>
                `).join("")
              : '<span class="detail-muted">Unassigned</span>'}
          </div>
        </td>

        <td class="detail-due-date">
          ${t.due ? fmtYr(d(t.due)) : "—"}
        </td>

        <td>
          ${detailPriorityPill(t)}
        </td>

        <td>
          ${detailStatusPill(t)}
        </td>

        ${isAdmin ? `
          <td class="detail-edit-cell">
            <button type="button"
              class="task-edit-btn"
              data-act="edit-task"
              data-pid="${esc(p.id)}"
              data-tid="${esc(t.id)}"
              title="Edit task"
              aria-label="Edit ${esc(t.title)}">

              <svg width="17" height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round">

                <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M16 5l3 3"/>
                <path d="M21 3a2.1 2.1 0 0 0-3 0L9 12l-1 4 4-1 9-9a2.1 2.1 0 0 0 0-3z"/>

              </svg>
            </button>
          </td>
        ` : ""}

      </tr>
    `;
  }).join("");
}

/* ---------- New Task form ---------- */

function renderDetailNewTask(p) {
  if (
    !state.addTaskOpen ||
    authenticatedUser?.permission !== "Admin"
  ) return "";

  const taskRoles = Array.from(
    airtableRolesById.entries()
  ).sort((a, b) => a[1].localeCompare(b[1]));

  return `
    <div class="add-task-form detail-new-task">

      <h3>Create a new task</h3>

      <label for="ntTitle">Task Title</label>

      <input id="ntTitle"
        type="text"
        placeholder="Enter task title"
        maxlength="500">

      <label>Assigned Roles</label>

      <div class="nt-role-list">

        ${taskRoles.map(([roleId, roleName]) => `
          <label class="nt-role-option">
            <input type="checkbox"
              name="ntRoles"
              value="${esc(roleId)}">
            <span>${esc(roleName)}</span>
          </label>
        `).join("")}

      </div>

      <div class="detail-new-task-fields">

        <div>
          <label for="ntDue">Due Date</label>
          <input type="date" id="ntDue">
        </div>

        <div>
          <label for="ntPriority">Priority</label>

          <select id="ntPriority">
            <option value="">No priority</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>

      </div>

      <div class="nt-actions">

        <button class="btn btn-ghost btn-sm"
          data-act="toggle-add-task">
          Cancel
        </button>

        <button class="btn btn-teal btn-sm"
          data-act="add-task"
          data-id="${esc(p.id)}">
          Add Task
        </button>

      </div>

    </div>
  `;
}

/* ---------- Render Project Details ---------- */

function renderProjectDetail() {
  const p = findProj(state.selectedProject);

  if (!p) {
    return `
      <div class="page-head">
        <h1>Project not found</h1>
      </div>
      <button class="link-btn"
        data-act="back-projects">
        ← All Projects
      </button>
    `;
  }

  if (detailFilters.projectId !== p.id) {
    resetDetailFilters(p.id);
  }

  const isAdmin =
    authenticatedUser?.permission === "Admin";

  const total = p.tasks.length;
  const completed = p.tasks.filter(t => t.done).length;
  const remaining = total - completed;
  const overdue = projectOverdueCount(p);
  const progress = projProgress(p);
  const status = projStatus(p);

  const barClass =
    status === "Needs Attention" ? "amber" :
    status === "Completed" ? "green" : "";

  const roles = projectFilterOptions(
    p.tasks.flatMap(t => t.assignedRoles || [])
  );

  if (
    detailFilters.role &&
    !roles.includes(detailFilters.role)
  ) {
    detailFilters.role = "";
  }

  const list = filteredDetailTasks(p);

  const location = projectLocationLabel(p);

  const dates = [
    p.start ? fmtYr(d(p.start)) : "Not set",
    p.end ? fmtYr(d(p.end)) : "Not set"
  ].join(" – ");

  const statuses = [
    "Not Started",
    "In Progress",
    "Blocked",
    "Overdue",
    "Completed"
  ];

  const priorities = [
    ["", "All priorities"],
    ["High", "High"],
    ["Medium", "Medium"],
    ["Low", "Low"],
    ["none", "No priority"]
  ];

  const sortOptions = [
    ["due-asc", "Due date: earliest"],
    ["due-desc", "Due date: latest"],
    ["priority", "Priority: highest"],
    ["name", "Task name: A–Z"]
  ];

  return `
    <div class="detail-page">

      <div class="page-head detail-navigation">

        <button class="link-btn"
          data-act="back-projects">
          ← All Projects
        </button>

        <div class="head-actions">

          ${isAdmin ? `
            <button class="btn btn-teal"
              data-act="pm-edit"
              data-id="${esc(p.id)}">
              Edit Project
            </button>
          ` : ""}

        </div>
      </div>

      <div class="card detail-overview">

        <div class="detail-overview-top">

          <div>
            <div class="panel-eyebrow">
              PROJECT DETAILS
            </div>

            <h1>${esc(p.site || p.name)}</h1>
          </div>

          ${statusPill(status)}

        </div>

        <div class="detail-metadata">

          <div>
            <span>Program Type</span>
            <strong>
              ${esc(p.programType || "Not specified")}
            </strong>
          </div>

          <div>
            <span>Location</span>
            <strong>
              ${esc(location || "Not specified")}
            </strong>
          </div>

          <div>
            <span>Program Dates</span>
            <strong>${esc(dates)}</strong>
          </div>

        </div>

        <div class="detail-progress-section">

          <div class="detail-progress-label">
            <strong>Overall Progress</strong>
            <span>${completed} of ${total} tasks completed</span>
          </div>

          <div class="prog">

            <span class="track">
              <progress
                class="project-progress ${barClass}"
                value="${progress}"
                max="100"
                aria-label="Overall project progress">
              </progress>
            </span>

            <span class="pct">${progress}%</span>

          </div>

        </div>

      </div>

      <div class="kpis">

        ${renderProjectKpi(
          total,
          "Total Tasks",
          "All project tasks",
          "slate",
          "grid"
        )}

        ${renderProjectKpi(
          completed,
          "Completed",
          "Finished tasks",
          "green",
          "checkc"
        )}

        ${renderProjectKpi(
          remaining,
          "Remaining",
          "Tasks still open",
          "teal",
          "clock"
        )}

        ${renderProjectKpi(
          overdue,
          "Overdue",
          "Past their due date",
          "amber",
          "warn"
        )}

      </div>

      <div class="detail-task-heading">

        <div>
          <h2>Tasks</h2>
          <p>Track and manage program onboarding tasks.</p>
        </div>

        ${isAdmin ? `
          <button class="btn btn-teal"
            data-act="toggle-add-task">
            ${icon("plus", 15)} New Task
          </button>
        ` : ""}

      </div>

      ${renderDetailNewTask(p)}

      ${authenticatedUser?.permission === "Contributor"
        ? `
          <div class="perm-note">
            ${icon("info", 17)}
            <div>
              You can update completion for tasks
              assigned to your roles.
            </div>
          </div>
        ` : ""}

      ${authenticatedUser?.permission === "Viewer"
        ? `
          <div class="perm-note">
            ${icon("info", 17)}
            <div>
              <b>Read-only view.</b>
              You can view tasks and track progress.
            </div>
          </div>
        ` : ""}

      <div class="card all-project-filters">

        <div class="all-project-filter-top">

          <div class="all-project-search">

            ${icon("search", 18)}

            <input type="search"
              id="detailTaskSearch"
              placeholder="Search tasks..."
              aria-label="Search tasks"
              value="${esc(detailFilters.search)}">

          </div>

          <span id="detailResultCount"
            class="all-project-result-count"
            aria-live="polite">

            Showing ${list.length} of ${total} tasks

          </span>

        </div>

        <div class="all-project-filter-row">

          ${projectFilterSelect(
            "detailRoleFilter",
            "All roles",
            roles,
            detailFilters.role
          )}

          ${projectFilterSelect(
            "detailStatusFilter",
            "All statuses",
            statuses,
            detailFilters.status
          )}

          <select class="select"
            id="detailPriorityFilter"
            aria-label="Filter by priority">

            ${priorities.map(([value, label]) => `
              <option value="${value}"
                ${detailFilters.priority === value
                  ? "selected" : ""}>
                ${esc(label)}
              </option>
            `).join("")}

          </select>

          <select class="select"
            id="detailSort"
            aria-label="Sort tasks">

            ${sortOptions.map(([value, label]) => `
              <option value="${value}"
                ${detailFilters.sort === value
                  ? "selected" : ""}>
                ${esc(label)}
              </option>
            `).join("")}

          </select>

          <button class="link-btn"
            id="detailClearFilters">
            Clear filters
          </button>

        </div>

      </div>

      <div class="card table-card">

        <div class="detail-table-scroll">

          <table class="detail-task-table">

            <thead>
              <tr>
                <th aria-label="Completion"></th>
                <th>Task</th>
                <th>Assigned Role</th>
                <th>Due Date</th>
                <th>Priority</th>
                <th>Status</th>
                ${isAdmin ? "<th>Edit</th>" : ""}
              </tr>
            </thead>

            <tbody id="detailTaskRows">
              ${renderDetailTaskRows(p, list)}
            </tbody>

          </table>

        </div>

      </div>

    </div>
  `;
}

/* ---------- Update filtered results ---------- */

function refreshDetailTaskRows() {
  if (state.view !== "project-detail") return;

  const p = findProj(state.selectedProject);
  if (!p) return;

  const list = filteredDetailTasks(p);

  const rows = document.getElementById(
    "detailTaskRows"
  );

  const count = document.getElementById(
    "detailResultCount"
  );

  if (rows) {
    rows.innerHTML = renderDetailTaskRows(p, list);
  }

  if (count) {
    count.textContent =
      "Showing " + list.length +
      " of " + p.tasks.length + " tasks";
  }
}

/* ---------- Filter interactions ---------- */

document.addEventListener("input", function(event) {
  if (event.target.id !== "detailTaskSearch") return;

  detailFilters.search = event.target.value;

  refreshDetailTaskRows();
});

document.addEventListener("change", function(event) {
  const id = event.target.id;
  const value = event.target.value;

  switch (id) {
    case "detailRoleFilter":
      detailFilters.role = value;
      break;

    case "detailStatusFilter":
      detailFilters.status = value;
      break;

    case "detailPriorityFilter":
      detailFilters.priority = value;
      break;

    case "detailSort":
      detailFilters.sort = value;
      break;

    default:
      return;
  }

  refreshDetailTaskRows();
});

document.addEventListener("click", function(event) {
  if (!event.target.closest("#detailClearFilters")) {
    return;
  }

  resetDetailFilters(state.selectedProject);

  const search = document.getElementById("detailTaskSearch");
  const role = document.getElementById("detailRoleFilter");
  const status = document.getElementById("detailStatusFilter");
  const priority = document.getElementById("detailPriorityFilter");
  const sort = document.getElementById("detailSort");

  if (search) search.value = "";
  if (role) role.value = "";
  if (status) status.value = "";
  if (priority) priority.value = "";
  if (sort) sort.value = "due-asc";

  refreshDetailTaskRows();
});
