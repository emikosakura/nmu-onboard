"use strict";

let templateDraft = null;
let savingTemplate = false;
let templateTaskCounter = 0;

function getTemplates() {
  return (airtableCatalog?.["Template List"] || [])
    .slice()
    .sort((a, b) =>
      templateDisplayName(a).localeCompare(
        templateDisplayName(b)
      )
    );
}

function templateDisplayName(record) {
  return record.fields["List Name (Unique)"] ||
    "Unnamed Template";
}

function getTemplateSteps(templateId) {
  const template = getTemplates().find(
    record => record.id === templateId
  );

  const stepIds = new Set(
    template?.fields.Steps || []
  );

  return (airtableCatalog?.Steps || [])
    .filter(record => stepIds.has(record.id))
    .sort((a, b) =>
      (b.fields.Days || 0) -
      (a.fields.Days || 0)
    );
}

function getTemplateRoles() {
  return (airtableCatalog?.Roles || [])
    .slice()
    .sort((a, b) =>
      (a.fields["Role Name"] || "").localeCompare(
        b.fields["Role Name"] || ""
      )
    );
}

function nextTemplateTaskKey() {
  return "template-task-" + (++templateTaskCounter);
}

function stepToTemplateTask(record) {
  const fields = record.fields;

  return {
    key: nextTemplateTaskKey(),
    sourceStepId: record.id,
    title: fields["Short Description"] || "",
    description: fields["Long Description"] || "",
    days: Number(fields.Days || 0),
    roleIds: [...(fields.Roles || [])],
    sourceDependencyIds: [
      ...(fields.Dependancies || [])
    ],
    dependencyKeys: []
  };
}

function remapTemplateDependencies(tasks) {
  const keysBySourceId = new Map();

  tasks.forEach(task => {
    if (task.sourceStepId) {
      keysBySourceId.set(
        task.sourceStepId,
        task.key
      );
    }
  });

  tasks.forEach(task => {
    task.dependencyKeys = (
      task.sourceDependencyIds || []
    )
      .map(id => keysBySourceId.get(id))
      .filter(Boolean);
  });
}


/* ================================================================
   TEMPLATE LIST AND EDITOR
   ================================================================ */

   let templateListFilters = {
    search: "",
    status: ""
  };
  
  /* ---------- Shared filter helpers ---------- */
  
  function templateFilterSelect(id, options, selected) {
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
  
  function templateSearchField(id, placeholder, value) {
    return `
      <div class="all-project-search">
  
        ${icon("search", 18)}
  
        <input type="search"
          id="${esc(id)}"
          placeholder="${esc(placeholder)}"
          aria-label="${esc(placeholder)}"
          value="${esc(value || "")}">
  
      </div>
    `;
  }
  
  /* ---------- Template list filtering ---------- */
  
  function filteredTemplates() {
    const query = templateListFilters.search
      .trim()
      .toLowerCase();
  
    return getTemplates().filter(template => {
      const name = templateDisplayName(template)
        .toLowerCase();
  
      const status = template.fields.Status === "Active"
        ? "Active"
        : "Inactive";
  
      if (
        templateListFilters.status &&
        status !== templateListFilters.status
      ) return false;
  
      return !query || name.includes(query);
    });
  }
  
  /* ---------- Template cards ---------- */
  
  function renderTemplateCards(templates) {
    if (!templates.length) {
      return `
        <div class="card tpl-empty">
          ${getTemplates().length
            ? "No templates match your filters."
            : "No templates yet. Create a template to get started."}
        </div>
      `;
    }
  
    return templates.map(template => {
      const fields = template.fields;
      const active = fields.Status === "Active";
      const taskCount = (fields.Steps || []).length;
      const projectCount = (fields.Session || []).length;
  
      return `
        <div class="card tpl-card">
  
          <div class="tpl-card-head">
  
            <h2>
              ${esc(templateDisplayName(template))}
            </h2>
  
            <span class="pill ${active ? "green" : "slate"}">
              <i></i>
              ${active ? "Active" : "Inactive"}
            </span>
  
          </div>
  
          <div class="tpl-card-stats">
  
            <div>
              <strong>${taskCount}</strong>
              <span>
                ${taskCount === 1 ? "Template task" : "Template tasks"}
              </span>
            </div>
  
            <div>
              <strong>${projectCount}</strong>
              <span>
                ${projectCount === 1
                  ? "Associated project"
                  : "Associated projects"}
              </span>
            </div>
  
          </div>
  
          <div class="tpl-card-actions tpl-card-footer">
  
            <button type="button"
              class="btn btn-teal btn-sm"
              data-act="tpl-edit"
              data-id="${esc(template.id)}">
              Edit Template
            </button>
  
            <button type="button"
              class="btn btn-ghost btn-sm"
              data-act="tpl-duplicate"
              data-id="${esc(template.id)}">
              Duplicate
            </button>
  
          </div>
  
        </div>
      `;
    }).join("");
  }
  
  /* ---------- Templates main page ---------- */
  
  function renderTemplates() {
    if (
      !authenticatedUser ||
      authenticatedUser.permission !== "Admin"
    ) {
      return `
        <div class="page-head">
          <div>
            <h1>Access denied</h1>
            <p class="sub">
              Only Admins can manage templates.
            </p>
          </div>
        </div>
      `;
    }
  
    if (templateDraft) {
      return renderTemplateEditor();
    }
  
    const templates = getTemplates();
    const list = filteredTemplates();
  
    const active = templates.filter(
      template => template.fields.Status === "Active"
    ).length;
  
    const inactive = templates.length - active;
  
    return `
      <div class="detail-page templates-page">
  
        <div class="page-head">
  
          <div>
            <h1>Templates</h1>
  
            <p class="sub">
              Manage reusable onboarding task lists.
            </p>
          </div>
  
          <div class="head-actions">
  
            <button type="button"
              class="btn btn-teal"
              data-act="tpl-new">
  
              ${icon("plus", 15)}
              New Template
  
            </button>
  
          </div>
  
        </div>
  
        <div class="kpis tpl-kpis">
  
          ${renderProjectKpi(
            templates.length,
            "Total Templates",
            "All reusable task lists",
            "slate",
            "grid"
          )}
  
          ${renderProjectKpi(
            active,
            "Active Templates",
            "Enabled for new projects",
            "green",
            "checkc"
          )}
  
          ${renderProjectKpi(
            inactive,
            "Inactive Templates",
            "Unavailable for new projects",
            "slate",
            "book"
          )}
  
        </div>
  
        <div class="card all-project-filters">
  
          <div class="all-project-filter-top">
  
            ${templateSearchField(
              "tplListSearch",
              "Search templates...",
              templateListFilters.search
            )}
  
            <span class="all-project-result-count"
              id="tplListCount"
              aria-live="polite">
  
              Showing ${list.length} of
              ${templates.length} templates
  
            </span>
  
          </div>
  
          <div class="all-project-filter-row">
  
            ${templateFilterSelect(
              "tplListStatus",
              [
                ["", "All statuses"],
                ["Active", "Active"],
                ["Inactive", "Inactive"]
              ],
              templateListFilters.status
            )}
  
            <button type="button"
              class="link-btn"
              id="tplListClear">
              Clear filters
            </button>
  
          </div>
  
        </div>
  
        <div class="tpl-list" id="tplCards">
  
          ${renderTemplateCards(list)}
  
        </div>
  
      </div>
    `;
  }
  
  /* ---------- Template task filtering ---------- */
  
  function filteredTemplateTasks() {
    if (!templateDraft) return [];
  
    const draft = templateDraft;
    const query = (draft.search || "")
      .trim()
      .toLowerCase();
  
    const roleFilter = draft.roleFilter || "";
    const sort = draft.taskSort || "deadline-asc";
  
    const roleNames = new Map(
      getTemplateRoles().map(record => [
        record.id,
        record.fields["Role Name"]
      ])
    );
  
    const tasks = draft.tasks.filter(task => {
      if (
        roleFilter &&
        !task.roleIds.includes(roleFilter)
      ) return false;
  
      const searchable = [
        task.title,
        ...task.roleIds.map(id => roleNames.get(id) || "")
      ].join(" ").toLowerCase();
  
      return !query || searchable.includes(query);
    });
  
    tasks.sort((a, b) => {
      if (sort === "name") {
        return a.title.localeCompare(b.title);
      }
  
      if (sort === "deadline-desc") {
        return a.days - b.days;
      }
  
      return b.days - a.days;
    });
  
    return tasks;
  }
  
  /* ---------- Deadline formatting ---------- */
  
  function templateDeadlineLabel(days) {
    if (days === 0) {
      return "On program start date";
    }
  
    const amount = Math.abs(days);
    const unit = amount === 1 ? "day" : "days";
  
    return amount + " " + unit +
      (days > 0 ? " before start" : " after start");
  }
  
  /* ---------- Template task table ---------- */
  
  function renderTemplateTaskList() {
    const tasks = filteredTemplateTasks();
  
    if (!tasks.length) {
      return `
        <tr class="empty-row">
          <td colspan="4">
            ${templateDraft.tasks.length
              ? "No tasks match your filters."
              : "No tasks yet. Add or import tasks to build your template."}
          </td>
        </tr>
      `;
    }
  
    const roleNames = new Map(
      getTemplateRoles().map(record => [
        record.id,
        record.fields["Role Name"]
      ])
    );
  
    return tasks.map(task => {
      const roles = task.roleIds.map(
        id => roleNames.get(id) || "Unknown role"
      );
  
      return `
        <tr>
  
          <td>
            <span class="detail-task-title">
              ${esc(task.title)}
            </span>
          </td>
  
          <td>
  
            ${roles.length
              ? roles.map(role => `
                  <div class="tpl-table-role">
                    ${esc(role)}
                  </div>
                `).join("")
              : '<span class="tpl-table-muted">Unassigned</span>'}
  
          </td>
  
          <td class="tpl-deadline-cell">
  
            ${esc(templateDeadlineLabel(task.days))}
  
          </td>
  
          <td>
  
            <div class="tpl-table-actions">
  
              <button type="button"
                class="tpl-table-action tpl-table-edit"
                data-act="tpl-edit-task"
                data-key="${esc(task.key)}"
                title="Edit task"
                aria-label="Edit ${esc(task.title)}">
  
                <svg width="17" height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round">
  
                  <path d="M12 20H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7"/>
                  <path d="m16 3 5 5"/>
                  <path d="m10 14 2-5 6-6a2.1 2.1 0 0 1 3 3l-6 6-5 2z"/>
  
                </svg>
  
              </button>
  
              <button type="button"
                class="tpl-table-action tpl-table-remove"
                data-act="tpl-remove-task"
                data-key="${esc(task.key)}"
                title="Remove task"
                aria-label="Remove ${esc(task.title)}">
  
                <svg width="17" height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round">
  
                  <path d="M3 6h18"/>
                  <path d="M8 6V4h8v2"/>
                  <path d="m5 6 1 14h12l1-14"/>
                  <path d="M10 10v6M14 10v6"/>
  
                </svg>
  
              </button>
  
            </div>
  
          </td>
  
        </tr>
      `;
    }).join("");
  }
  
  /* ---------- Template editor ---------- */
  
  function renderTemplateEditor() {
    const draft = templateDraft;
    const tasks = filteredTemplateTasks();
  
    const roleOptions = [
      ["", "All roles"],
      ...getTemplateRoles().map(record => [
        record.id,
        record.fields["Role Name"] || "Unnamed role"
      ])
    ];
  
    return `
      <div class="detail-page templates-page">
  
        <div class="page-head">
  
          <div>
  
            <button type="button"
              class="link-btn tpl-back"
              data-act="tpl-cancel">
  
              ← Back to Templates
  
            </button>
  
            <h1>
              ${draft.templateId
                ? "Edit Template"
                : "New Template"}
            </h1>
  
            <p class="sub">
              Configure the default tasks for future projects.
            </p>
  
          </div>
  
          <div class="head-actions">
  
            <button type="button"
              class="btn btn-teal"
              data-act="tpl-save"
              ${savingTemplate ? "disabled" : ""}>
  
              ${savingTemplate
                ? "Saving..."
                : "Save Template"}
  
            </button>
  
          </div>
  
        </div>
  
        <div class="card tpl-settings">
  
          <div class="tpl-field">
  
            <label for="tplName">Template Name</label>
  
            <input type="text"
              id="tplName"
              value="${esc(draft.name)}"
              placeholder="Enter template name">
  
          </div>
  
          <div class="tpl-field">
  
            <label for="tplStatus">Status</label>
  
            <select id="tplStatus" class="select">
  
              ${["Active", "Inactive"].map(status => `
                <option value="${status}"
                  ${draft.status === status ? "selected" : ""}>
  
                  ${status}
  
                </option>
              `).join("")}
  
            </select>
  
          </div>
  
        </div>
  
        <div id="tplError"
          class="tpl-error"
          aria-live="polite">
  
          ${esc(draft.error || "")}
  
        </div>
  
        <div class="banner-note">
  
          ${icon("info", 17)}
  
          <div>
            Template task changes apply to future projects.
            Existing project tasks are preserved.
          </div>
  
        </div>
  
        <div class="detail-task-heading">
  
          <div>
  
            <h2>Template Tasks</h2>
  
            <p>
              Configure task deadlines, assigned roles and dependencies.
            </p>
  
          </div>
  
          <div class="tpl-card-actions">
  
            <button type="button"
              class="btn btn-ghost"
              data-act="tpl-import">
  
              Import Tasks
  
            </button>
  
            <button type="button"
              class="btn btn-teal"
              data-act="tpl-add">
  
              ${icon("plus", 15)}
              Add Task
  
            </button>
  
          </div>
  
        </div>
  
        <div class="card all-project-filters">
  
          <div class="all-project-filter-top">
  
            ${templateSearchField(
              "tplSearch",
              "Search template tasks...",
              draft.search
            )}
  
            <span class="all-project-result-count"
              id="tplTaskCount"
              aria-live="polite">
  
              Showing ${tasks.length} of
              ${draft.tasks.length} tasks
  
            </span>
  
          </div>
  
          <div class="all-project-filter-row">
  
            ${templateFilterSelect(
              "tplRoleFilter",
              roleOptions,
              draft.roleFilter || ""
            )}
  
            ${templateFilterSelect(
              "tplTaskSort",
              [
                ["deadline-asc", "Deadline: earliest"],
                ["deadline-desc", "Deadline: latest"],
                ["name", "Task name: A–Z"]
              ],
              draft.taskSort || "deadline-asc"
            )}
  
            <button type="button"
              class="link-btn"
              id="tplTaskClear">
  
              Clear filters
  
            </button>
  
          </div>
  
        </div>
  
        <div class="card table-card">
  
          <div class="detail-table-scroll">
  
            <table class="detail-task-table tpl-task-table">
  
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Assigned Roles</th>
                  <th>Deadline Offset</th>
                  <th>Actions</th>
                </tr>
              </thead>
  
              <tbody id="tplTaskList">
  
                ${renderTemplateTaskList()}
  
              </tbody>
  
            </table>
  
          </div>
  
        </div>
  
        ${draft.editingTask
          ? renderTemplateTaskModal()
          : ""}
  
        ${draft.importOpen
          ? renderTemplateImportModal()
          : ""}
  
      </div>
    `;
  }
  
  /* ---------- Refresh filtered results ---------- */
  
  function refreshTemplateCards() {
    const cards = document.getElementById("tplCards");
    const count = document.getElementById("tplListCount");
  
    if (!cards) return;
  
    const list = filteredTemplates();
  
    cards.innerHTML = renderTemplateCards(list);
  
    if (count) {
      count.textContent =
        "Showing " + list.length +
        " of " + getTemplates().length +
        " templates";
    }
  }
  
  function refreshTemplateTaskRows() {
    if (!templateDraft) return;
  
    const rows = document.getElementById("tplTaskList");
    const count = document.getElementById("tplTaskCount");
  
    if (!rows) return;
  
    rows.innerHTML = renderTemplateTaskList();
  
    if (count) {
      count.textContent =
        "Showing " + filteredTemplateTasks().length +
        " of " + templateDraft.tasks.length +
        " tasks";
    }
  }
  
  /* ---------- Template filter interactions ---------- */
  
  document.addEventListener("input", function(event) {
    if (savingTemplate) return;
  
    if (event.target.id === "tplListSearch") {
      templateListFilters.search = event.target.value;
      refreshTemplateCards();
    }
  });
  
  document.addEventListener("change", function(event) {
    if (savingTemplate) return;
  
    const el = event.target;
  
    if (el.id === "tplListStatus") {
      templateListFilters.status = el.value;
      refreshTemplateCards();
    }
  
    if (!templateDraft) return;
  
    if (el.id === "tplRoleFilter") {
      templateDraft.roleFilter = el.value;
      refreshTemplateTaskRows();
    }
  
    if (el.id === "tplTaskSort") {
      templateDraft.taskSort = el.value;
      refreshTemplateTaskRows();
    }
  });
  
  document.addEventListener("click", function(event) {
    if (savingTemplate) return;
  
    if (event.target.closest("#tplListClear")) {
      templateListFilters.search = "";
      templateListFilters.status = "";
  
      document.getElementById("tplListSearch").value = "";
      document.getElementById("tplListStatus").value = "";
  
      refreshTemplateCards();
    }
  
    if (
      templateDraft &&
      event.target.closest("#tplTaskClear")
    ) {
      templateDraft.search = "";
      templateDraft.roleFilter = "";
      templateDraft.taskSort = "deadline-asc";
  
      document.getElementById("tplSearch").value = "";
      document.getElementById("tplRoleFilter").value = "";
      document.getElementById("tplTaskSort").value =
        "deadline-asc";
  
      refreshTemplateTaskRows();
    }
  });
  

function renderTemplateTaskModal() {
  const task = templateDraft.editingTask;

  let h = '<div class="tpl-overlay">';
  h += '<div class="card tpl-modal">';

  h += '<div class="tpl-section-head">';
  h += '<h2>' +
    (task.isNew ? "Add Task" : "Edit Task") +
    '</h2>';

  h += '<button class="icon-btn" ';
  h += 'data-act="tpl-close-task" aria-label="Close">';
  h += icon("x", 18) + '</button></div>';

  h += '<div class="tpl-field">';
  h += '<label for="tplTaskTitle">Task Title</label>';
  h += '<input id="tplTaskTitle" type="text" ';
  h += 'value="' + esc(task.title) + '">';
  h += '</div>';

  h += '<div class="tpl-field">';
  h += '<label for="tplTaskDescription">Description</label>';
  h += '<textarea id="tplTaskDescription" rows="4">';
  h += esc(task.description);
  h += '</textarea></div>';

  h += '<div class="tpl-field">';
  h += '<label for="tplTaskDays">Days Before Program Start</label>';
  h += '<input id="tplTaskDays" type="number" ';
  h += 'step="1" min="-3650" max="3650" ';
  h += 'value="' + task.days + '">';

  h += '<p class="tpl-help">';
  h += 'Use 0 for the start date or a negative number ';
  h += 'for a deadline after the start date.';
  h += '</p></div>';

  h += '<div class="tpl-field">';
  h += '<label>Assigned Roles</label>';
  h += '<div class="tpl-checkbox-list">';

  getTemplateRoles().forEach(record => {
    h += '<label class="tpl-checkbox">';
    h += '<input type="checkbox" name="tplTaskRoles" ';
    h += 'value="' + esc(record.id) + '" ';

    if (task.roleIds.includes(record.id)) {
      h += 'checked ';
    }

    h += '>';
    h += esc(record.fields["Role Name"]);
    h += '</label>';
  });

  h += '</div></div>';

  h += '<div class="tpl-field">';
  h += '<label>Dependencies</label>';
  h += '<div class="tpl-checkbox-list">';

  const otherTasks = templateDraft.tasks.filter(
    other => other.key !== task.key
  );

  if (!otherTasks.length) {
    h += '<p class="tpl-help">No other tasks available.</p>';
  }

  otherTasks.forEach(other => {
    h += '<label class="tpl-checkbox">';
    h += '<input type="checkbox" ';
    h += 'name="tplTaskDependencies" ';
    h += 'value="' + esc(other.key) + '" ';

    if (task.dependencyKeys.includes(other.key)) {
      h += 'checked ';
    }

    h += '>';
    h += esc(other.title);
    h += '</label>';
  });

  h += '</div></div>';

  h += '<div id="tplTaskError" class="tpl-error"></div>';

  h += '<div class="tpl-modal-footer">';

  h += '<button class="btn btn-ghost" ';
  h += 'data-act="tpl-close-task">Cancel</button>';

  h += '<button class="btn btn-teal" ';
  h += 'data-act="tpl-save-task">Save Task</button>';

  h += '</div></div></div>';

  return h;
}

function renderTemplateImportModal() {
  const draft = templateDraft;

  const availableTemplates = getTemplates().filter(
    record => record.id !== draft.templateId
  );

  let h = '<div class="tpl-overlay">';
  h += '<div class="card tpl-modal tpl-import-modal">';

  h += '<div class="tpl-section-head">';
  h += '<h2>Import Existing Tasks</h2>';

  h += '<button class="icon-btn" ';
  h += 'data-act="tpl-close-import" aria-label="Close">';
  h += icon("x", 18) + '</button></div>';

  h += '<p class="tpl-help">';
  h += 'Select tasks from another template. ';
  h += 'Independent copies will be added to this template.';
  h += '</p>';

  h += '<div class="tpl-field">';
  h += '<label for="tplImportSource">Source Template</label>';
  h += '<select id="tplImportSource" class="select">';
  h += '<option value="">Select a template</option>';

  availableTemplates.forEach(record => {
    h += '<option value="' + esc(record.id) + '"' +
      (draft.importSourceId === record.id
        ? " selected"
        : "") +
      '>' + esc(templateDisplayName(record)) +
      '</option>';
  });

  h += '</select></div>';

  if (draft.importSourceId) {
    h += '<input type="search" id="tplImportSearch" ';
    h += 'class="tpl-search" ';
    h += 'placeholder="Search available tasks..." ';
    h += 'value="' + esc(draft.importSearch || "") + '">';

    h += '<div class="tpl-card-actions">';

    h += '<button class="btn btn-ghost btn-sm" ';
    h += 'data-act="tpl-select-all">Select All</button>';

    h += '<button class="btn btn-ghost btn-sm" ';
    h += 'data-act="tpl-clear-selection">Clear Selection</button>';

    h += '</div>';

    h += '<div id="tplImportList">';
    h += renderTemplateImportList();
    h += '</div>';
  }

  h += '<div class="tpl-modal-footer">';

  h += '<button class="btn btn-ghost" ';
  h += 'data-act="tpl-close-import">Cancel</button>';

  h += '<button class="btn btn-teal" ';
  h += 'data-act="tpl-confirm-import">';
  h += 'Import Selected Tasks</button>';

  h += '</div></div></div>';

  return h;
}

function renderTemplateImportList() {
  const draft = templateDraft;
  const search = (draft.importSearch || "").toLowerCase();

  const existingSourceIds = new Set(
    draft.tasks.map(task => task.sourceStepId)
  );

  const steps = getTemplateSteps(draft.importSourceId)
    .filter(record =>
      !existingSourceIds.has(record.id)
    )
    .filter(record =>
      (record.fields["Short Description"] || "")
        .toLowerCase()
        .includes(search)
    );

  let h = '<div class="tpl-import-list">';

  if (!steps.length) {
    h += '<p class="tpl-help">No available matching tasks.</p>';
  }

  steps.forEach(record => {
    const fields = record.fields;

    h += '<label class="tpl-import-row">';
    h += '<input type="checkbox" ';
    h += 'name="tplImportTask" ';
    h += 'value="' + esc(record.id) + '" ';

    if (draft.importSelected.has(record.id)) {
      h += 'checked ';
    }

    h += '><span>';

    h += '<strong>' +
      esc(fields["Short Description"] || "Untitled task") +
      '</strong>';

    h += '<small>Deadline offset: ' +
      esc(fields.Days ?? 0) + ' days</small>';

    h += '</span></label>';
  });

  h += '</div>';

  return h;
}