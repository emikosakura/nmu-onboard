"use strict";

/* ================================================================
   CALENDAR — Project milestones and task deadlines
   ================================================================ */

let calendarMonth = new Date();
calendarMonth.setDate(1);

let calendarSelectedDate = "";
let calendarProject = "";
let calendarRole = "";
let calendarStatus = "";
let calendarPriority = "";

function getCalendarEvents() {
  const events = {};

  function addEvent(date, event) {
    if (!date || !Number.isFinite(d(date).getTime())) return;

    const key = iso(d(date));

    if (!events[key]) events[key] = [];
    events[key].push(event);
  }

  projects.forEach(p => {
    if (calendarProject && p.id !== calendarProject) return;

    addEvent(p.start, { type: "start", p });
    addEvent(p.end, { type: "end", p });

    p.tasks.forEach(t => {
      if (calendarStatus === "Overdue") {
        if (
          t.done ||
          !t.due ||
          !(iso(d(t.due)) < iso(new Date()))
        ) return;
      } else if (
        calendarStatus &&
        detailTaskStatus(t) !== calendarStatus
      ) {
        return;
      }

      if (calendarPriority === "none") {
        if (t.pri) return;
      } else if (
        calendarPriority &&
        t.pri !== calendarPriority
      ) {
        return;
      }

      if (
        calendarRole &&
        !(t.assignedRoles || []).includes(calendarRole)
      ) return;

      addEvent(t.due, { type: "task", p, t });
    });
  });

  return events;
}

function calendarProjectLabel(p) {
  return [
    p.site || p.name,
    projectTypeLabel(p),
    projectLocationLabel(p),
    p.start ? fmtYr(d(p.start)) : ""
  ].filter(Boolean).join(" · ");
}

function renderCalendarDayDetails(events) {
  const items = events[calendarSelectedDate] || [];

  const milestones = items.filter(e => e.type !== "task");
  const tasks = items.filter(e => e.type === "task");

  const dateLabel = d(calendarSelectedDate).toLocaleDateString(
    "en-US",
    {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric"
    }
  );

  return `
    <div class="card calendar-details">

      <div class="calendar-details-heading">
        <h2>${esc(dateLabel)}</h2>
        <p>
          ${tasks.length} task deadline${tasks.length === 1 ? "" : "s"}
          · ${milestones.length} milestone${milestones.length === 1 ? "" : "s"}
        </p>
      </div>

      ${!items.length ? `
        <div class="calendar-empty">
          No deadlines or milestones on this date.
        </div>
      ` : ""}

      ${milestones.map(({ type, p }) => `
        <div class="calendar-event-row">

          <span class="calendar-event-tag calendar-${type}">
            ${type === "start" ? "Program Start" : "Program End"}
          </span>

          <div class="calendar-event-info">
            <button type="button"
              class="project-name-link"
              data-act="open-project"
              data-id="${esc(p.id)}">
              ${esc(p.site || p.name)}
            </button>

            <div class="psub">
              ${esc(calendarProjectLabel(p))}
            </div>
          </div>

        </div>
      `).join("")}

      ${tasks.map(({ p, t }) => `
        <div class="calendar-event-row">

          <span class="calendar-event-tag calendar-task">
            Task
          </span>

          <div class="calendar-event-info">

            <button type="button"
              class="detail-task-title mywork-task-link"
              data-mywork-task="${esc(t.id)}"
              data-mywork-project="${esc(p.id)}">
              ${esc(t.title)}
            </button>

            <div class="psub">
              ${esc(calendarProjectLabel(p))}
            </div>

            <div class="psub">
              ${esc(
                (t.assignedRoles || []).join(", ") || "Unassigned"
              )}
            </div>

          </div>

          <div class="calendar-event-status">
            ${detailStatusPill(t)}
          </div>

        </div>
      `).join("")}

    </div>
  `;
}

function renderCalendar() {
  if (!authenticatedUser) return "";

  const today = iso(new Date());

  if (!calendarSelectedDate) {
    calendarSelectedDate = today;
  }

  if (
    calendarProject &&
    !projects.some(p => p.id === calendarProject)
  ) {
    calendarProject = "";
  }

  const roles = [...new Set(
    allTasks().flatMap(({ t }) => t.assignedRoles || [])
  )].sort((a, b) => a.localeCompare(b));

  if (calendarRole && !roles.includes(calendarRole)) {
    calendarRole = "";
  }

  const events = getCalendarEvents();

  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();

  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const offset = firstDay.getDay();

  const cellCount =
    Math.ceil((offset + daysInMonth) / 7) * 7;

  const monthLabel = firstDay.toLocaleDateString(
    "en-US",
    { month: "long", year: "numeric" }
  );

  const cells = Array.from(
    { length: cellCount },
    (_, i) => {

      const date = new Date(year, month, i - offset + 1);
      const key = iso(date);

      const items = events[key] || [];

      const tasks = items.filter(e => e.type === "task");
      const starts = items.filter(e => e.type === "start");
      const ends = items.filter(e => e.type === "end");

      const overdue = tasks.some(
        e => !e.t.done && key < today
      );

      const classes = [
        "calendar-day",
        date.getMonth() !== month ? "outside-month" : "",
        key === today ? "calendar-today" : "",
        key === calendarSelectedDate ? "calendar-selected" : ""
      ].filter(Boolean).join(" ");

      return `
        <button type="button"
          class="${classes}"
          data-calendar-date="${key}"
          aria-label="${esc(fmtYr(date))}, ${tasks.length} tasks"
          aria-pressed="${key === calendarSelectedDate}">

          <span class="calendar-day-number">
            ${date.getDate()}
          </span>

          ${tasks.length ? `
            <span class="calendar-chip calendar-task
              ${overdue ? "calendar-overdue" : ""}">
              ${tasks.length} task${tasks.length === 1 ? "" : "s"}
            </span>
          ` : ""}

          ${starts.length ? `
            <span class="calendar-chip calendar-start">
              ${starts.length > 1 ? starts.length + " starts" : "Start"}
            </span>
          ` : ""}

          ${ends.length ? `
            <span class="calendar-chip calendar-end">
              ${ends.length > 1 ? ends.length + " ends" : "End"}
            </span>
          ` : ""}

        </button>
      `;
    }
  ).join("");

  return `
    <div class="calendar-page">

      <div class="page-head">
        <div>
          <h1>Calendar</h1>
          <p class="sub">
            View task deadlines and program milestones
            across all projects.
          </p>
        </div>
      </div>

      <div class="card all-project-filters">

        <div class="all-project-filter-row">

          <select class="select"
            id="calendarProject"
            aria-label="Filter by project">

            <option value="">All projects</option>

            ${projects.map(p => `
              <option value="${esc(p.id)}"
                ${calendarProject === p.id ? "selected" : ""}>
                ${esc(calendarProjectLabel(p))}
              </option>
            `).join("")}

          </select>

          <select class="select"
            id="calendarRole"
            aria-label="Filter by assigned role">

            <option value="">All roles</option>

            ${roles.map(role => `
              <option value="${esc(role)}"
                ${calendarRole === role ? "selected" : ""}>
                ${esc(role)}
              </option>
            `).join("")}

          </select>

          ${projectFilterSelect(
            "calendarStatus",
            "All statuses",
            [
              "Not Started",
              "In Progress",
              "Blocked",
              "Overdue",
              "Completed"
            ],
            calendarStatus
          )}

          <select class="select"
            id="calendarPriority"
            aria-label="Filter by priority">

            ${[
              ["", "All priorities"],
              ["High", "High"],
              ["Medium", "Medium"],
              ["Low", "Low"],
              ["none", "No priority"]
            ].map(([value, label]) => `
              <option value="${value}"
                ${calendarPriority === value ? "selected" : ""}>
                ${esc(label)}
              </option>
            `).join("")}

          </select>

          <button type="button"
            class="link-btn"
            data-calendar-action="clear">
            Clear filters
          </button>

        </div>

      </div>

      <div class="card calendar-card">

        <div class="calendar-toolbar">

          <h2>${esc(monthLabel)}</h2>

          <div class="calendar-navigation">

            <button type="button"
              class="btn btn-ghost"
              data-calendar-action="previous"
              aria-label="Previous month">
              &#8249;
            </button>

            <button type="button"
              class="btn btn-ghost"
              data-calendar-action="today">
              Today
            </button>

            <button type="button"
              class="btn btn-ghost"
              data-calendar-action="next"
              aria-label="Next month">
              &#8250;
            </button>

          </div>
        </div>

        <div class="calendar-grid">

          ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
            .map(day => `
              <div class="calendar-weekday">${day}</div>
            `).join("")}

          ${cells}

        </div>

        <div class="calendar-legend">

          <span>
            <i class="calendar-task"></i>
            Task deadlines
          </span>

          <span>
            <i class="calendar-overdue"></i>
            Overdue tasks
          </span>

          <span>
            <i class="calendar-start"></i>
            Program start
          </span>

          <span>
            <i class="calendar-end"></i>
            Program end
          </span>

        </div>

      </div>

      ${renderCalendarDayDetails(events)}

    </div>
  `;
}

/* ---------- Calendar interactions ---------- */

document.addEventListener("click", function(event) {
  if (state.view !== "calendar") return;

  const day = event.target.closest("[data-calendar-date]");

  if (day) {
    calendarSelectedDate = day.dataset.calendarDate;

    const selected = d(calendarSelectedDate);

    calendarMonth = new Date(
      selected.getFullYear(),
      selected.getMonth(),
      1
    );

    renderMain(false);
    return;
  }

  const button = event.target.closest("[data-calendar-action]");

  if (!button) return;

  switch (button.dataset.calendarAction) {

    case "previous":
      calendarMonth.setMonth(calendarMonth.getMonth() - 1);
      calendarSelectedDate = iso(calendarMonth);
      break;

    case "next":
      calendarMonth.setMonth(calendarMonth.getMonth() + 1);
      calendarSelectedDate = iso(calendarMonth);
      break;

    case "today":
      calendarMonth = new Date();
      calendarSelectedDate = iso(calendarMonth);
      calendarMonth.setDate(1);
      break;

    case "clear":
      calendarProject = "";
      calendarRole = "";
      calendarStatus = "";
      calendarPriority = "";
      break;

    default:
      return;
  }

  renderMain(false);
});

document.addEventListener("change", function(event) {
  if (state.view !== "calendar") return;

  switch (event.target.id) {

    case "calendarProject":
      calendarProject = event.target.value;
      break;

    case "calendarRole":
      calendarRole = event.target.value;
      break;

    case "calendarStatus":
      calendarStatus = event.target.value;
      break;

    case "calendarPriority":
      calendarPriority = event.target.value;
      break;

    default:
      return;
  }

  renderMain(false);
});