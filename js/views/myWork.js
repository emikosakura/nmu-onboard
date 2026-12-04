
"use strict";

/* ================================================================
   MY WORK — Assigned tasks across projects
   ================================================================ */

let myWorkFilters = {
  search: "",
  project: "",
  status: "",
  priority: "",
  sort: "due-asc"
};

function resetMyWorkFilters() {
  myWorkFilters = {
    search: "",
    project: "",
    status: "",
    priority: "",
    sort: "due-asc"
  };
}

/* ---------- Assigned tasks ---------- */

function getMyWorkTasks() {
  return allTasks().filter(x => isAssignedToMe(x.t));
}

/* ---------- Filter and sort ---------- */

function filteredMyWorkTasks(mine) {
  const query = myWorkFilters.search.trim().toLowerCase();

  const list = mine.filter(({ p, t }) => {
    if (
      myWorkFilters.project &&
      p.id !== myWorkFilters.project
    ) return false;

    if (
      myWorkFilters.status &&
      detailTaskStatus(t) !== myWorkFilters.status
    ) return false;

    if (myWorkFilters.priority === "none") {
      if (t.pri) return false;
    } else if (
      myWorkFilters.priority &&
      t.pri !== myWorkFilters.priority
    ) return false;

    const searchable = [
      t.title,
      p.name,
      p.site,
      p.programType,
      p.city,
      p.state,
      ...(t.assignedRoles || [])
    ].filter(Boolean).join(" ").toLowerCase();

    return !query || searchable.includes(query);
  });

  const priorityOrder = {
    High: 0,
    Medium: 1,
    Low: 2
  };

  function compareDates(a, b, descending = false) {
    if (!a.t.due && !b.t.due) return 0;
    if (!a.t.due) return 1;
    if (!b.t.due) return -1;

    return descending
      ? b.t.due.localeCompare(a.t.due)
      : a.t.due.localeCompare(b.t.due);
  }

  list.sort((a, b) => {
    switch (myWorkFilters.sort) {
      case "due-desc":
        return compareDates(a, b, true);

      case "priority":
        return (
          (priorityOrder[a.t.pri] ?? 3) -
          (priorityOrder[b.t.pri] ?? 3)
        ) || compareDates(a, b);

      case "name":
        return a.t.title.localeCompare(b.t.title);

      default:
        return compareDates(a, b);
    }
  });

  return list;
}

/* ---------- Task table rows ---------- */

function renderMyWorkRows(list) {
  const isAdmin =
    authenticatedUser?.permission === "Admin";

  if (!list.length) {
    return `
      <tr class="empty-row">
        <td colspan="${isAdmin ? 7 : 6}">
          No assigned tasks match your filters.
        </td>
      </tr>
    `;
  }

  return list.map(({ p, t }) => {
    const can = canToggle(t);
    const pending = pendingTaskUpdates.has(t.id);

    const subtitle = [
      projectTypeLabel(p),
      projectLocationLabel(p)
    ].filter(Boolean).join(" · ");

    return `
      <tr class="${t.done ? "detail-task-completed" : ""}">

        <td class="detail-checkbox-cell">
          <input
            type="checkbox"
            class="cbx ${pending ? "is-saving" : ""}"
            data-act="toggle-task"
            data-pid="${esc(p.id)}"
            data-tid="${esc(t.id)}"
            ${t.done ? "checked" : ""}
            ${!can || pending ? "disabled" : ""}
            aria-label="${esc(t.title)}"
            title="${pending
              ? "Saving task..."
              : can
                ? (t.done ? "Reopen task" : "Complete task")
                : "Read-only task"}">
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
          <button type="button"
            class="project-name-link"
            data-act="open-project"
            data-id="${esc(p.id)}">
            ${esc(p.site || p.name)}
          </button>

          <div class="psub">
            ${esc(subtitle)}
          </div>

          ${p.start ? `
            <div class="psub">
              ${fmtYr(d(p.start))}
            </div>
          ` : ""}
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

/* ---------- Render My Work ---------- */

function renderMyWork() {
  const mine = getMyWorkTasks();

  const isAdmin =
    authenticatedUser?.permission === "Admin";

  const total = mine.length;

  const completed = mine.filter(
    x => x.t.done
  ).length;

  const remaining = total - completed;

  const overdue = mine.filter(
    x => detailTaskStatus(x.t) === "Overdue"
  ).length;

  const assignedProjects = [
    ...new Map(
      mine.map(x => [x.p.id, x.p])
    ).values()
  ].sort((a, b) =>
    (a.site || a.name).localeCompare(b.site || b.name)
  );

  if (
    myWorkFilters.project &&
    !assignedProjects.some(p => p.id === myWorkFilters.project)
  ) {
    myWorkFilters.project = "";
  }

  const list = filteredMyWorkTasks(mine);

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
    <div class="detail-page mywork-page">

      <div class="page-head">
        <div>
          <h1>My Work</h1>
          <p class="sub">
            View and manage tasks assigned to you across all projects.
          </p>
        </div>
      </div>

      <div class="kpis">

        ${renderProjectKpi(
          total,
          "Assigned Tasks",
          "Across all your projects",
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
          <h2>My Tasks</h2>
          <p>Track your responsibilities across programs.</p>
        </div>
      </div>

      <div class="card all-project-filters">

        <div class="all-project-filter-top">

          <div class="all-project-search">
            ${icon("search", 18)}

            <input type="search"
              id="myWorkSearch"
              placeholder="Search tasks or projects..."
              aria-label="Search assigned tasks"
              value="${esc(myWorkFilters.search)}">
          </div>

          <span id="myWorkResultCount"
            class="all-project-result-count"
            aria-live="polite">
            Showing ${list.length} of ${total} tasks
          </span>

        </div>

        <div class="all-project-filter-row">

          <select class="select"
            id="myWorkProject"
            aria-label="Filter by project">

            <option value="">All projects</option>

            ${assignedProjects.map(p => {
              const label = [
                p.site || p.name,
                projectTypeLabel(p),
                projectLocationLabel(p),
                p.start ? fmtYr(d(p.start)) : ""
              ].filter(Boolean).join(" · ");

              return `
                <option value="${esc(p.id)}"
                  ${myWorkFilters.project === p.id
                    ? "selected" : ""}>
                  ${esc(label)}
                </option>
              `;
            }).join("")}

          </select>

          ${projectFilterSelect(
            "myWorkStatus",
            "All statuses",
            statuses,
            myWorkFilters.status
          )}

          <select class="select"
            id="myWorkPriority"
            aria-label="Filter by priority">

            ${priorities.map(([value, label]) => `
              <option value="${value}"
                ${myWorkFilters.priority === value
                  ? "selected" : ""}>
                ${esc(label)}
              </option>
            `).join("")}

          </select>

          <select class="select"
            id="myWorkSort"
            aria-label="Sort tasks">

            ${sortOptions.map(([value, label]) => `
              <option value="${value}"
                ${myWorkFilters.sort === value
                  ? "selected" : ""}>
                ${esc(label)}
              </option>
            `).join("")}

          </select>

          <button class="link-btn"
            id="myWorkClear">
            Clear filters
          </button>

        </div>

      </div>

      <div class="card table-card">

        <div class="detail-table-scroll">

          <table class="detail-task-table mywork-task-table">

            <thead>
              <tr>
                <th aria-label="Completion"></th>
                <th>Task</th>
                <th>Project</th>
                <th>Due Date</th>
                <th>Priority</th>
                <th>Status</th>
                ${isAdmin ? "<th>Edit</th>" : ""}
              </tr>
            </thead>

            <tbody id="myWorkRows">
              ${renderMyWorkRows(list)}
            </tbody>

          </table>

        </div>

      </div>

    </div>
  `;
}

/* ---------- Task information modal ---------- */

function openMyWorkTaskDetails(projectId, taskId) {
  const p = findProj(projectId);
  if (!p) return;

  const t = findTask(p, taskId);
if (!t || !authenticatedUser) return;

const fromProjectDetail =
  state.view === "project-detail" &&
  state.selectedProject === projectId;

  const fromCalendar = state.view === "calendar";

  if (
    !fromProjectDetail &&
    !fromCalendar &&
    !isAssignedToMe(t)
  ) return;

  const existing = document.getElementById(
    "myWorkTaskDialog"
  );

  if (existing) existing.remove();

  const dialog = document.createElement("dialog");

  dialog.id = "myWorkTaskDialog";
  dialog.className = "mywork-task-dialog";
  dialog.setAttribute("aria-labelledby", "myWorkTaskTitle");

  dialog.innerHTML = `
    <div class="mywork-dialog-header">
      <div>
        <div class="panel-eyebrow">TASK DETAILS</div>
        <h2 id="myWorkTaskTitle">${esc(t.title)}</h2>
      </div>

      <button type="button"
        class="icon-btn"
        id="myWorkDialogClose"
        aria-label="Close task details">
        ${icon("x", 18)}
      </button>
    </div>

    <div class="mywork-dialog-meta">

      <div>
        <span>Project</span>
        <strong>${esc(p.site || p.name)}</strong>
      </div>

      <div>
        <span>Due Date</span>
        <strong>${t.due ? fmtYr(d(t.due)) : "—"}</strong>
      </div>

      <div>
        <span>Assigned Roles</span>
        <strong>
          ${esc((t.assignedRoles || []).join(", ") || "Unassigned")}
        </strong>
      </div>

      <div>
        <span>Priority</span>
        ${detailPriorityPill(t)}
      </div>

      <div>
        <span>Status</span>
        ${detailStatusPill(t)}
      </div>

      <div>
        <span>Completed Date</span>
        <strong>
          ${t.completedDate
            ? fmtYr(d(t.completedDate))
            : "—"}
        </strong>
      </div>

    </div>

    <div class="mywork-dialog-notes">
      <h3>Notes</h3>
      <p>${esc(t.note || "No additional notes.")}</p>
    </div>

    <div id="taskDocumentsSection">
        ${renderTaskDocuments(t)}
    </div>

    <div class="mywork-dialog-footer">
      <button type="button"
        class="btn btn-ghost"
        id="myWorkDialogDone">
        Close
      </button>

      ${!fromProjectDetail ? `
        <button type="button"
          class="btn btn-teal"
          id="myWorkDialogProject">
          View Project
        </button>
      ` : ""}
    </div>
  `;

  document.body.appendChild(dialog);

  dialog.addEventListener("close", () => dialog.remove());

  dialog.querySelector("#myWorkDialogClose")
    .addEventListener("click", () => dialog.close());

  dialog.querySelector("#myWorkDialogDone")
    .addEventListener("click", () => dialog.close());

    dialog.querySelector("#myWorkDialogProject")
    ?.addEventListener("click", () => {
      dialog.close();

      state.selectedProject = p.id;
      state.selectedTask = null;
      resetDetailFilters(p.id);
      go("project-detail");
    });

    bindTaskDocuments(dialog, t);

    dialog.showModal();
}

/* ---------- Update filtered results ---------- */

function refreshMyWorkRows() {
  if (state.view !== "mywork") return;

  const mine = getMyWorkTasks();
  const list = filteredMyWorkTasks(mine);

  const rows = document.getElementById("myWorkRows");
  const count = document.getElementById("myWorkResultCount");

  if (rows) {
    rows.innerHTML = renderMyWorkRows(list);
  }

  if (count) {
    count.textContent =
      "Showing " + list.length +
      " of " + mine.length + " tasks";
  }
}

/* ---------- Filter interactions ---------- */

document.addEventListener("input", function(event) {
  if (event.target.id !== "myWorkSearch") return;

  myWorkFilters.search = event.target.value;

  refreshMyWorkRows();
});

document.addEventListener("change", function(event) {
  const id = event.target.id;
  const value = event.target.value;

  switch (id) {
    case "myWorkProject":
      myWorkFilters.project = value;
      break;

    case "myWorkStatus":
      myWorkFilters.status = value;
      break;

    case "myWorkPriority":
      myWorkFilters.priority = value;
      break;

    case "myWorkSort":
      myWorkFilters.sort = value;
      break;

    default:
      return;
  }

  refreshMyWorkRows();
});

document.addEventListener("click", function(event) {
  const taskLink = event.target.closest("[data-mywork-task]");

  if (taskLink) {
    openMyWorkTaskDetails(
      taskLink.dataset.myworkProject,
      taskLink.dataset.myworkTask
    );
    return;
  }

  if (!event.target.closest("#myWorkClear")) return;

  resetMyWorkFilters();

  const fields = {
    myWorkSearch: "",
    myWorkProject: "",
    myWorkStatus: "",
    myWorkPriority: "",
    myWorkSort: "due-asc"
  };

  Object.entries(fields).forEach(([id, value]) => {
    const field = document.getElementById(id);
    if (field) field.value = value;
  });

  refreshMyWorkRows();
});
