
"use strict";

/* ================================================================
   PROJECT HISTORY — Project records and completion performance
   ================================================================ */

let historySelectedProject = null;

let historyProjectFilters = {
  search: "",
  programType: "",
  stateName: "",
  city: "",
  status: "",
  sort: "start-desc"
};

let historyTaskFilters = {
  search: "",
  role: "",
  status: "",
  timing: "",
  sort: "due-asc"
};

function resetHistoryProjectFilters() {
  historyProjectFilters = {
    search: "",
    programType: "",
    stateName: "",
    city: "",
    status: "",
    sort: "start-desc"
  };
}

function resetHistoryTaskFilters() {
  historyTaskFilters = {
    search: "",
    role: "",
    status: "",
    timing: "",
    sort: "due-asc"
  };
}

/* ---------- Date and completion helpers ---------- */

function historyDate(value) {
  return value ? esc(fmtYr(d(value))) : "—";
}

function historyCompletionDifference(t) {
  if (!t.done || !t.completedDate || !t.due) {
    return null;
  }

  const difference = Math.round(
    (
      Date.parse(t.completedDate + "T00:00:00Z") -
      Date.parse(t.due + "T00:00:00Z")
    ) / 86400000
  );

  return Number.isFinite(difference)
    ? difference
    : null;
}

function historyCompletionCategory(t) {
  const difference = historyCompletionDifference(t);

  if (difference === null) return "";
  if (difference < 0) return "Early";
  if (difference === 0) return "On Time";

  return "Late";
}

function historyCompletionTiming(t) {
  const difference = historyCompletionDifference(t);

  if (difference === null) {
    return '<span class="history-no-timing">—</span>';
  }

  if (difference === 0) {
    return '<span class="history-on-time">On time</span>';
  }

  const days = Math.abs(difference);
  const unit = days === 1 ? "day" : "days";

  if (difference < 0) {
    return `
      <span class="history-early">
        ${days} ${unit} early
      </span>
    `;
  }

  return `
    <span class="history-late">
      ${days} ${unit} late
    </span>
  `;
}

/* ---------- Shared filter controls ---------- */

function historySelect(id, options, selected) {
  return `
    <select class="select"
      id="${esc(id)}"
      aria-label="${esc(options[0][1])}">

      ${options.map(([value, label]) => `
        <option value="${esc(value)}"
          ${selected === value ? "selected" : ""}>
          ${esc(label)}
        </option>
      `).join("")}

    </select>
  `;
}

function historySearch(id, placeholder, value) {
  return `
    <div class="all-project-search">
      ${icon("search", 18)}

      <input type="search"
        id="${esc(id)}"
        placeholder="${esc(placeholder)}"
        aria-label="${esc(placeholder)}"
        value="${esc(value)}">
    </div>
  `;
}

/* ---------- Project list filtering ---------- */

function filteredHistoryProjects() {
  const f = historyProjectFilters;
  const query = f.search.trim().toLowerCase();

  const list = projects.filter(p => {
    if (
      f.status === "active" &&
      projComplete(p)
    ) return false;

    if (
      f.status === "completed" &&
      !projComplete(p)
    ) return false;

    if (
      f.programType &&
      p.programType !== f.programType
    ) return false;

    if (
      f.stateName &&
      p.state !== f.stateName
    ) return false;

    if (
      f.city &&
      p.city !== f.city
    ) return false;

    const searchable = [
      p.name,
      p.site,
      p.programType,
      projectTypeLabel(p),
      projectLocationLabel(p),
      p.start ? fmtYr(d(p.start)) : ""
    ].filter(Boolean).join(" ").toLowerCase();

    return !query || searchable.includes(query);
  });

  list.sort((a, b) => {
    if (f.sort === "name") {
      return (a.site || a.name)
        .localeCompare(b.site || b.name);
    }

    if (!a.start && !b.start) return 0;
    if (!a.start) return 1;
    if (!b.start) return -1;

    return f.sort === "start-asc"
      ? a.start.localeCompare(b.start)
      : b.start.localeCompare(a.start);
  });

  return list;
}

/* ---------- Project metadata and progress ---------- */

function renderHistoryMetadata(p) {
  return `
    <div class="detail-metadata">

      <div>
        <span>Program Type</span>
        <strong>
          ${esc(projectTypeLabel(p) || "—")}
        </strong>
      </div>

      <div>
        <span>Location</span>
        <strong>
          ${esc(projectLocationLabel(p) || "—")}
        </strong>
      </div>

      <div>
        <span>Program Start</span>
        <strong>${historyDate(p.start)}</strong>
      </div>

      <div>
        <span>Program End</span>
        <strong>${historyDate(p.end)}</strong>
      </div>

    </div>
  `;
}

function renderHistoryProgress(p) {
  const completed = p.tasks.filter(t => t.done).length;
  const percentage = projProgress(p);

  const progressClass = projComplete(p)
    ? "green"
    : projStatus(p) === "Needs Attention"
      ? "amber"
      : "";

  return `
    <div class="detail-progress-section">

      <div class="detail-progress-label">
        <strong>Overall completion</strong>

        <span>
          ${completed} of ${p.tasks.length} tasks
          · ${percentage}%
        </span>
      </div>

      <progress
        class="project-progress ${progressClass}"
        value="${percentage}"
        max="100"
        aria-label="Project completion">
      </progress>

    </div>
  `;
}

/* ---------- Project record cards ---------- */

function renderHistoryProjectCards(list) {
  if (!list.length) {
    return `
      <div class="card history-empty">
        No projects match your filters.
      </div>
    `;
  }

  return list.map(p => `
    <button type="button"
      class="card history-project-card"
      data-history-open="${esc(p.id)}"
      aria-label="View history for ${esc(p.name)}">

      <div class="detail-overview-top">

        <div>
          <div class="panel-eyebrow">
            PROJECT RECORD
          </div>

          <h2>${esc(p.site || p.name)}</h2>
        </div>

        ${statusPill(projStatus(p))}

      </div>

      ${renderHistoryMetadata(p)}

      ${renderHistoryProgress(p)}

      <div class="history-card-footer">
        <span>View project record</span>

        <svg width="16" height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round">

          <path d="m9 18 6-6-6-6"/>

        </svg>
      </div>

    </button>
  `).join("");
}

/* ---------- Project History main page ---------- */

function renderHistoryList() {
  const total = projects.length;

  const completed = projects.filter(
    p => projComplete(p)
  ).length;

  const active = total - completed;

  const list = filteredHistoryProjects();

  const programTypes = projectFilterOptions(
    projects.map(p => p.programType)
  );

  const states = projectFilterOptions(
    projects.map(p => p.state)
  );

  const cities = projectFilterOptions(
    projects.map(p => p.city)
  );

  return `
    <div class="detail-page history-page">

      <div class="page-head">
        <div>
          <h1>Project History</h1>

          <p class="sub">
            Browse active and completed project records.
          </p>
        </div>
      </div>

      <div class="kpis history-project-kpis">

        ${renderProjectKpi(
          total,
          "Total Projects",
          "All project records",
          "slate",
          "grid"
        )}

        ${renderProjectKpi(
          active,
          "Active Projects",
          "Projects with remaining work",
          "teal",
          "clock"
        )}

        ${renderProjectKpi(
          completed,
          "Completed Projects",
          "All tasks completed",
          "green",
          "checkc"
        )}

      </div>

      <div class="card all-project-filters">

        <div class="all-project-filter-top">

          ${historySearch(
            "historyProjectSearch",
            "Search projects...",
            historyProjectFilters.search
          )}

          <span class="all-project-result-count"
            id="historyProjectCount"
            aria-live="polite">
            Showing ${list.length} of ${total} projects
          </span>

        </div>

        <div class="all-project-filter-row">

          ${projectFilterSelect(
            "historyProgramType",
            "All program types",
            programTypes,
            historyProjectFilters.programType
          )}

          ${projectFilterSelect(
            "historyState",
            "All states",
            states,
            historyProjectFilters.stateName
          )}

          ${projectFilterSelect(
            "historyCity",
            "All cities",
            cities,
            historyProjectFilters.city
          )}

          ${historySelect(
            "historyProjectStatus",
            [
              ["", "All projects"],
              ["active", "Active"],
              ["completed", "Completed"]
            ],
            historyProjectFilters.status
          )}

          ${historySelect(
            "historyProjectSort",
            [
              ["start-desc", "Program date: latest"],
              ["start-asc", "Program date: earliest"],
              ["name", "Project name: A–Z"]
            ],
            historyProjectFilters.sort
          )}

          <button type="button"
            class="link-btn"
            id="historyProjectClear">
            Clear filters
          </button>

        </div>

      </div>

      <div class="history-project-list"
        id="historyProjectCards">

        ${renderHistoryProjectCards(list)}

      </div>

    </div>
  `;
}

/* ---------- Historical task filtering ---------- */

function filteredHistoryTasks(p) {
  const f = historyTaskFilters;
  const query = f.search.trim().toLowerCase();

  const list = p.tasks.filter(t => {
    const roles = t.assignedRoles || [];

    if (f.role && !roles.includes(f.role)) {
      return false;
    }

    if (
      f.status &&
      detailTaskStatus(t) !== f.status
    ) return false;

    if (
      f.timing &&
      historyCompletionCategory(t) !== f.timing
    ) return false;

    const searchable = [
      t.title,
      ...roles
    ].join(" ").toLowerCase();

    return !query || searchable.includes(query);
  });

  list.sort((a, b) => {
    if (f.sort === "name") {
      return a.title.localeCompare(b.title);
    }

    if (f.sort === "completion-desc") {
      if (!a.completedDate && !b.completedDate) return 0;
      if (!a.completedDate) return 1;
      if (!b.completedDate) return -1;

      return b.completedDate.localeCompare(
        a.completedDate
      );
    }

    if (f.sort === "timing-desc") {
      const ad = historyCompletionDifference(a);
      const bd = historyCompletionDifference(b);

      if (ad === null && bd === null) return 0;
      if (ad === null) return 1;
      if (bd === null) return -1;

      return bd - ad;
    }

    if (!a.due && !b.due) return 0;
    if (!a.due) return 1;
    if (!b.due) return -1;

    return f.sort === "due-desc"
      ? b.due.localeCompare(a.due)
      : a.due.localeCompare(b.due);
  });

  return list;
}

/* ---------- Historical task table ---------- */

function renderHistoryTaskRows(list) {
  if (!list.length) {
    return `
      <tr class="empty-row">
        <td colspan="7">
          No tasks match your filters.
        </td>
      </tr>
    `;
  }

  return list.map(t => `
    <tr class="${t.done ? "detail-task-completed" : ""}">

      <td>
        <span class="detail-task-title">
          ${esc(t.title)}
        </span>
      </td>

      <td>
        ${(t.assignedRoles || []).length
          ? t.assignedRoles.map(role => `
              <div class="history-role">
                ${esc(role)}
              </div>
            `).join("")
          : "Unassigned"}
      </td>

      <td class="detail-due-date">
        ${historyDate(t.originalDue)}
      </td>

      <td class="detail-due-date">
        ${historyDate(t.due)}

        ${t.customDue ? `
          <span class="history-custom-date">
            Custom deadline
          </span>
        ` : ""}
      </td>

      <td class="detail-due-date">
        ${historyDate(t.completedDate)}
      </td>

      <td class="history-timing-cell">
        ${historyCompletionTiming(t)}
      </td>

      <td>
        ${detailStatusPill(t)}
      </td>

    </tr>
  `).join("");
}

/* ---------- Individual project history ---------- */

function renderHistoryDetail(p) {
  const total = p.tasks.length;

  const completed = p.tasks.filter(
    t => t.done
  ).length;

  const onTime = p.tasks.filter(t => {
    const difference = historyCompletionDifference(t);

    return difference !== null && difference <= 0;
  }).length;

  const late = p.tasks.filter(t => {
    const difference = historyCompletionDifference(t);

    return difference !== null && difference > 0;
  }).length;

  const unknownTiming = completed - onTime - late;

  const roles = projectFilterOptions(
    p.tasks.flatMap(t => t.assignedRoles || [])
  );

  const list = filteredHistoryTasks(p);

  return `
    <div class="detail-page history-page">

      <div class="page-head">

        <button type="button"
          class="btn btn-ghost"
          id="historyBack">

          <svg width="16" height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round">

            <path d="m12 19-7-7 7-7"/>
            <path d="M5 12h14"/>

          </svg>

          Back to Project History

        </button>

      </div>

      <div class="card detail-overview">

        <div class="detail-overview-top">

          <div>
            <div class="panel-eyebrow">
              PROJECT RECORD
            </div>

            <h1>${esc(p.site || p.name)}</h1>
          </div>

          ${statusPill(projStatus(p))}

        </div>

        ${renderHistoryMetadata(p)}

        ${renderHistoryProgress(p)}

      </div>

      <div class="kpis">

        ${renderProjectKpi(
          total,
          "Total Tasks",
          "All tasks in this project",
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
          onTime,
          "Completed On Time",
          "Finished by assigned deadline",
          "teal",
          "clock"
        )}

        ${renderProjectKpi(
          late,
          "Completed Late",
          "Finished after assigned deadline",
          "amber",
          "warn"
        )}

      </div>

      ${unknownTiming > 0 ? `
        <div class="banner-note">
          ${icon("info", 17)}
          <div>
            ${unknownTiming} completed
            ${unknownTiming === 1 ? "task has" : "tasks have"}
            insufficient date information to calculate
            completion timing.
          </div>
        </div>
      ` : ""}

      <div class="detail-task-heading">

        <div>
          <h2>Task Completion Records</h2>

          <p>
            Review planned deadlines and recorded completion dates.
          </p>
        </div>

      </div>

      <div class="card all-project-filters">

        <div class="all-project-filter-top">

          ${historySearch(
            "historyTaskSearch",
            "Search tasks...",
            historyTaskFilters.search
          )}

          <span class="all-project-result-count"
            id="historyTaskCount"
            aria-live="polite">
            Showing ${list.length} of ${total} tasks
          </span>

        </div>

        <div class="all-project-filter-row">

          ${projectFilterSelect(
            "historyTaskRole",
            "All roles",
            roles,
            historyTaskFilters.role
          )}

          ${projectFilterSelect(
            "historyTaskStatus",
            "All statuses",
            [
              "Not Started",
              "In Progress",
              "Blocked",
              "Overdue",
              "Completed"
            ],
            historyTaskFilters.status
          )}

          ${historySelect(
            "historyTaskTiming",
            [
              ["", "All completion timings"],
              ["Early", "Completed early"],
              ["On Time", "Completed on deadline"],
              ["Late", "Completed late"]
            ],
            historyTaskFilters.timing
          )}

          ${historySelect(
            "historyTaskSort",
            [
              ["due-asc", "Due date: earliest"],
              ["due-desc", "Due date: latest"],
              ["completion-desc", "Completion: latest"],
              ["timing-desc", "Most days late"],
              ["name", "Task name: A–Z"]
            ],
            historyTaskFilters.sort
          )}

          <button type="button"
            class="link-btn"
            id="historyTaskClear">
            Clear filters
          </button>

        </div>

      </div>

      <div class="card table-card">

        <div class="detail-table-scroll">

          <table class="detail-task-table history-record-table">

            <thead>
              <tr>
                <th>Task</th>
                <th>Assigned Role</th>
                <th>Template Due Date</th>
                <th>Assigned Due Date</th>
                <th>Completion Date</th>
                <th>Completion Timing</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody id="historyTaskRows">
              ${renderHistoryTaskRows(list)}
            </tbody>

          </table>

        </div>

      </div>

      <p class="history-footnote">
        Completion timing compares the recorded completion date
        with the current assigned due date. Template due dates
        are calculated from the program schedule and template
        task offsets. These records can support future planning
        and manual template improvements.
      </p>

    </div>
  `;
}

/* ---------- Main history renderer ---------- */

function renderHistory() {
  const p = historySelectedProject
    ? findProj(historySelectedProject)
    : null;

  if (p) {
    return renderHistoryDetail(p);
  }

  historySelectedProject = null;

  return renderHistoryList();
}

/* ---------- Refresh filtered results ---------- */

function refreshHistoryProjectCards() {
  if (state.view !== "history") return;

  const cards = document.getElementById(
    "historyProjectCards"
  );

  const count = document.getElementById(
    "historyProjectCount"
  );

  if (!cards) return;

  const list = filteredHistoryProjects();

  cards.innerHTML = renderHistoryProjectCards(list);

  if (count) {
    count.textContent =
      "Showing " + list.length +
      " of " + projects.length + " projects";
  }
}

function refreshHistoryTaskRows() {
  if (state.view !== "history") return;

  const p = findProj(historySelectedProject);
  if (!p) return;

  const rows = document.getElementById(
    "historyTaskRows"
  );

  const count = document.getElementById(
    "historyTaskCount"
  );

  if (!rows) return;

  const list = filteredHistoryTasks(p);

  rows.innerHTML = renderHistoryTaskRows(list);

  if (count) {
    count.textContent =
      "Showing " + list.length +
      " of " + p.tasks.length + " tasks";
  }
}

/* ---------- Search interactions ---------- */

document.addEventListener("input", function(event) {
  if (event.target.id === "historyProjectSearch") {
    historyProjectFilters.search = event.target.value;

    refreshHistoryProjectCards();
  }

  if (event.target.id === "historyTaskSearch") {
    historyTaskFilters.search = event.target.value;

    refreshHistoryTaskRows();
  }
});

/* ---------- Filter interactions ---------- */

document.addEventListener("change", function(event) {
  const id = event.target.id;
  const value = event.target.value;

  const projectFields = {
    historyProgramType: "programType",
    historyState: "stateName",
    historyCity: "city",
    historyProjectStatus: "status",
    historyProjectSort: "sort"
  };

  const taskFields = {
    historyTaskRole: "role",
    historyTaskStatus: "status",
    historyTaskTiming: "timing",
    historyTaskSort: "sort"
  };

  if (projectFields[id]) {
    historyProjectFilters[projectFields[id]] = value;

    refreshHistoryProjectCards();
  }

  if (taskFields[id]) {
    historyTaskFilters[taskFields[id]] = value;

    refreshHistoryTaskRows();
  }
});

/* ---------- Navigation and clear filters ---------- */

document.addEventListener("click", function(event) {
  if (state.view !== "history") return;

  const projectCard = event.target.closest(
    "[data-history-open]"
  );

  if (projectCard) {
    const projectId = projectCard.dataset.historyOpen;

    if (!findProj(projectId)) return;

    historySelectedProject = projectId;

    resetHistoryTaskFilters();

    renderMain(false);
    window.scrollTo(0, 0);

    return;
  }

  if (event.target.closest("#historyBack")) {
    historySelectedProject = null;

    renderMain(false);
    window.scrollTo(0, 0);

    return;
  }

  if (event.target.closest("#historyProjectClear")) {
    resetHistoryProjectFilters();

    renderMain(false);

    return;
  }

  if (event.target.closest("#historyTaskClear")) {
    resetHistoryTaskFilters();

    renderMain(false);
  }
});
