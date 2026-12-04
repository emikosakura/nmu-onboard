
"use strict";

/* ---------- All Projects filters ---------- */

let allProjectFilters = {
  programType: "",
  stateName: "",
  city: "",
  sort: "start-asc"
};

function projectTypeLabel(p) {
  if (p.programType?.includes("(SSS)")) return "SSS";
  if (p.programType?.includes("(LTS)")) return "LTS";

  return p.programType || "";
}

function projectLocationLabel(p) {
  return [p.city, p.state]
    .filter(Boolean)
    .join(", ");
}

function projectFilterOptions(values) {
  return [...new Set(values.filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
}

function projectFilterSelect(
  id, placeholder, options, selected
) {
  return `
    <select class="select"
      id="${esc(id)}"
      aria-label="${esc(placeholder)}">

      <option value="">
        ${esc(placeholder)}
      </option>

      ${options.map(value => `
        <option value="${esc(value)}"
          ${value === selected ? "selected" : ""}>
          ${esc(value)}
        </option>
      `).join("")}

    </select>
  `;
}

/* ---------- Filter and sort projects ---------- */

function filteredProjects() {
  const query = state.search.trim().toLowerCase();

  const list = projects.filter(p => {
    if (
      state.statusFilter !== "All statuses" &&
      projStatus(p) !== state.statusFilter
    ) return false;

    if (
      allProjectFilters.programType &&
      p.programType !== allProjectFilters.programType
    ) return false;

    if (
      allProjectFilters.stateName &&
      p.state !== allProjectFilters.stateName
    ) return false;

    if (
      allProjectFilters.city &&
      p.city !== allProjectFilters.city
    ) return false;

    const searchable = [
      p.name,
      p.site,
      p.programType,
      p.city,
      p.state
    ].filter(Boolean).join(" ").toLowerCase();

    return !query || searchable.includes(query);
  });

  function compareDates(a, b, descending = false) {
    if (!a.start && !b.start) return 0;
    if (!a.start) return 1;
    if (!b.start) return -1;

    return descending
      ? b.start.localeCompare(a.start)
      : a.start.localeCompare(b.start);
  }

  list.sort((a, b) => {
    switch (allProjectFilters.sort) {
      case "start-desc":
        return compareDates(a, b, true);

      case "name":
        return (a.site || a.name).localeCompare(
          b.site || b.name
        );

      case "progress":
        return projProgress(b) - projProgress(a);

      case "overdue":
        return projectOverdueCount(b) -
          projectOverdueCount(a);

      default:
        return compareDates(a, b);
    }
  });

  return list;
}

/* ---------- Project summary cards ---------- */

function renderProjectKpi(
  count, label, description, color, iconName
) {
  return `
    <div class="kpi">
      <div class="kpi-ic ${color}">
        ${icon(iconName, 21)}
      </div>

      <div>
        <div class="num">${count}</div>
        <div class="lbl">${esc(label)}</div>
        <div class="note">
          ${esc(description)}
        </div>
      </div>
    </div>
  `;
}

/* ---------- Project table rows ---------- */


function renderAllProjectRows(list) {
    if (!list.length) {
      return `
        <tr class="empty-row">
          <td colspan="4">
            No projects match your filters.
          </td>
        </tr>
      `;
    }
  
    return list.map(p => {
      const status = projStatus(p);
      const progress = projProgress(p);
      const overdue = projectOverdueCount(p);
  
      const blocked = p.tasks.filter(
        t => !t.done && t.blocked
      ).length;
  
      const completed = p.tasks.filter(
        t => t.done
      ).length;
  
      const statusDetails = [
        overdue > 0
          ? `${overdue} overdue ${overdue === 1 ? "task" : "tasks"}`
          : "",
        blocked > 0
          ? `${blocked} blocked ${blocked === 1 ? "task" : "tasks"}`
          : ""
      ].filter(Boolean);
  
      const barClass =
        status === "Needs Attention" ? "amber" :
        status === "Completed" ? "green" : "";
  
      const subtitle = [
        projectTypeLabel(p),
        projectLocationLabel(p)
      ].filter(Boolean).join(" · ");
  
      return `
        <tr class="row-click"
          data-act="open-project"
          data-id="${esc(p.id)}">
  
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
          </td>
  
          <td class="project-dates">
            <div>
              ${p.start ? fmtYr(d(p.start)) : "—"}
            </div>
  
            <div class="psub">
              to ${p.end ? fmtYr(d(p.end)) : "—"}
            </div>
          </td>
  
          <td>
            <div class="prog">
              <span class="track">
                <progress
                  class="project-progress ${barClass}"
                  value="${progress}"
                  max="100">
                </progress>
              </span>
  
              <span class="pct">
                ${progress}%
              </span>
            </div>
  
            <div class="psub project-task-count">
              ${completed} of ${p.tasks.length} tasks
            </div>
          </td>
  
          <td>
            <div class="project-status-cell">
              ${statusPill(status)}
  
              ${status === "Needs Attention"
                ? statusDetails.map(detail => `
                    <div class="project-status-detail">
                      ${esc(detail)}
                    </div>
                  `).join("")
                : ""}
            </div>
          </td>
  
        </tr>
      `;
    }).join("");
  }
  

/* ---------- Render All Projects ---------- */

function renderProjects() {
  const total = projects.length;

  const onTrack = projects.filter(
    p => projStatus(p) === "On Track"
  ).length;

  const needsAttention = projects.filter(
    p => projStatus(p) === "Needs Attention"
  ).length;

  const completed = projects.filter(
    p => projStatus(p) === "Completed"
  ).length;

  const list = filteredProjects();

  const programTypes = projectFilterOptions(
    projects.map(p => p.programType)
  );

  const states = projectFilterOptions(
    projects.map(p => p.state)
  );

  const cities = projectFilterOptions(
    projects.filter(p =>
      !allProjectFilters.stateName ||
      p.state === allProjectFilters.stateName
    ).map(p => p.city)
  );

  const statuses = [
    "All statuses",
    "On Track",
    "Needs Attention",
    "Completed"
  ];

  const sortOptions = [
    ["start-asc", "Start date: earliest"],
    ["start-desc", "Start date: latest"],
    ["name", "Project name: A–Z"],
    ["progress", "Progress: highest"],
    ["overdue", "Most overdue tasks"]
  ];

  return `
    <div class="page-head">
      <div>
        <h1>All Projects</h1>
        <p class="sub">
          Track and manage program onboarding.
        </p>
      </div>

      <div class="head-actions">
        ${authenticatedUser?.permission === "Admin"
          ? `
            <button class="btn btn-teal"
              data-act="wizard">
              ${icon("plus", 15)} New Project
            </button>
          `
          : ""}
      </div>
    </div>

    ${authenticatedUser?.permission === "Viewer"
      ? `
        <div class="perm-note">
          ${icon("info", 17)}
          <div>
            <b>Read-only view.</b>
            You can view projects and track progress.
          </div>
        </div>
      `
      : ""}

    <div class="kpis">

      ${renderProjectKpi(
        total,
        "Total Projects",
        "All programs",
        "slate",
        "grid"
      )}

      ${renderProjectKpi(
        onTrack,
        "On Track",
        "No overdue or blocked tasks",
        "teal",
        "trend"
      )}

      ${renderProjectKpi(
        needsAttention,
        "Needs Attention",
        "Overdue or blocked tasks",
        "amber",
        "warn"
      )}

      ${renderProjectKpi(
        completed,
        "Completed",
        "All tasks completed",
        "green",
        "checkc"
      )}

    </div>

    <div class="card all-project-filters">

      <div class="all-project-filter-top">

        <div class="all-project-search">
          ${icon("search", 18)}

          <input type="search"
            id="allProjectSearch"
            placeholder="Search projects..."
            aria-label="Search projects"
            value="${esc(state.search)}">
        </div>

        <span id="allProjectResultCount"
          class="all-project-result-count"
          aria-live="polite">
          Showing ${list.length} of ${total} projects
        </span>

      </div>

      <div class="all-project-filter-row">

        ${projectFilterSelect(
          "allProjectType",
          "All program types",
          programTypes,
          allProjectFilters.programType
        )}

        ${projectFilterSelect(
          "allProjectState",
          "All states",
          states,
          allProjectFilters.stateName
        )}

        ${projectFilterSelect(
          "allProjectCity",
          "All cities",
          cities,
          allProjectFilters.city
        )}

        <select class="select"
          id="statusFilter"
          aria-label="Filter by status">

          ${statuses.map(status => `
            <option
              ${state.statusFilter === status
                ? "selected" : ""}>
              ${esc(status)}
            </option>
          `).join("")}

        </select>

        <select class="select"
          id="allProjectSort"
          aria-label="Sort projects">

          ${sortOptions.map(([value, label]) => `
            <option value="${value}"
              ${allProjectFilters.sort === value
                ? "selected" : ""}>
              ${esc(label)}
            </option>
          `).join("")}

        </select>

        <button class="link-btn"
          id="allProjectClear">
          Clear filters
        </button>

      </div>
    </div>

    <div class="projects-full">
      <div class="card table-card">
        <div class="all-project-table-scroll">

          <table class="all-project-table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Dates</th>
                <th>Progress</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody id="allProjectRows">
              ${renderAllProjectRows(list)}
            </tbody>
          </table>

        </div>
      </div>
    </div>
  `;
}

/* ---------- Filter interactions ---------- */

document.addEventListener("input", function(event) {
  if (event.target.id !== "allProjectSearch") return;

  state.search = event.target.value;

  const list = filteredProjects();

  const rows = document.getElementById(
    "allProjectRows"
  );

  const count = document.getElementById(
    "allProjectResultCount"
  );

  if (rows) {
    rows.innerHTML = renderAllProjectRows(list);
  }

  if (count) {
    count.textContent =
      "Showing " + list.length +
      " of " + projects.length + " projects";
  }
});

document.addEventListener("change", function(event) {
  const id = event.target.id;
  const value = event.target.value;

  switch (id) {
    case "allProjectType":
      allProjectFilters.programType = value;
      break;

    case "allProjectState":
      allProjectFilters.stateName = value;
      allProjectFilters.city = "";
      break;

    case "allProjectCity":
      allProjectFilters.city = value;
      break;

    case "allProjectSort":
      allProjectFilters.sort = value;
      break;

    default:
      return;
  }

  renderMain(false);
});

document.addEventListener("click", function(event) {
  if (!event.target.closest("#allProjectClear")) {
    return;
  }

  allProjectFilters = {
    programType: "",
    stateName: "",
    city: "",
    sort: "start-asc"
  };

  state.search = "";
  state.statusFilter = "All statuses";

  renderMain(false);
});
