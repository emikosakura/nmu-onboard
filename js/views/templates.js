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

function renderTemplates() {
  const main = document.getElementById("content");

  if (!authenticatedUser ||
      authenticatedUser.permission !== "Admin") {
    return '<div class="page-head">' +
      '<h1>Access denied</h1>' +
      '<p class="sub">Only Admins can manage templates.</p>' +
      '</div>';
  }

  if (templateDraft) {
    return renderTemplateEditor();
  }

  const templates = getTemplates();

  let h = '<div class="page-head">';
  h += '<div><h1>Templates</h1>';
  h += '<p class="sub">Manage reusable onboarding task lists.</p></div>';

  h += '<button class="btn btn-teal" ';
  h += 'data-act="tpl-new">';
  h += icon("plus", 15) + ' New Template</button>';
  h += '</div>';

  h += '<div class="tpl-list">';

  if (!templates.length) {
    h += '<div class="card tpl-empty">';
    h += 'No templates yet. Create a template to get started.';
    h += '</div>';
  }

  templates.forEach(template => {
    const fields = template.fields;
    const active = fields.Status === "Active";
    const taskCount = (fields.Steps || []).length;
    const projectCount = (fields.Session || []).length;

    h += '<div class="card tpl-card">';
    h += '<div class="tpl-card-head">';
    h += '<h2>' + esc(templateDisplayName(template)) + '</h2>';

    h += '<span class="pill ' +
      (active ? "green" : "slate") + '">';
    h += '<i></i>' +
      (active ? "Active" : "Inactive") +
      '</span></div>';

    h += '<div class="tpl-card-meta">';
    h += taskCount + ' tasks · ';
    h += projectCount + ' associated projects';
    h += '</div>';

    h += '<div class="tpl-card-actions">';

    h += '<button class="btn btn-teal btn-sm" ';
    h += 'data-act="tpl-edit" data-id="' +
      esc(template.id) + '">Edit Template</button>';

    h += '<button class="btn btn-ghost btn-sm" ';
    h += 'data-act="tpl-duplicate" data-id="' +
      esc(template.id) + '">Duplicate</button>';

    h += '</div></div>';
  });

  h += '</div>';

  return h;
}

function renderTemplateEditor() {
  const draft = templateDraft;

  let h = '<div class="page-head">';

  h += '<div>';
  h += '<button class="link-btn tpl-back" ';
  h += 'data-act="tpl-cancel">← Back to Templates</button>';

  h += '<h1>' +
    (draft.templateId ? "Edit Template" : "New Template") +
    '</h1>';

  h += '<p class="sub">';
  h += 'Configure the default tasks for future projects.';
  h += '</p></div>';

  h += '<button class="btn btn-teal" ';
  h += 'data-act="tpl-save" ' +
    (savingTemplate ? "disabled" : "") + '>';

  h += savingTemplate ? "Saving..." : "Save Template";
  h += '</button></div>';

  h += '<div class="card tpl-settings">';

  h += '<div class="tpl-field">';
  h += '<label for="tplName">Template Name</label>';
  h += '<input id="tplName" type="text" ';
  h += 'value="' + esc(draft.name) + '" ';
  h += 'placeholder="Enter template name">';
  h += '</div>';

  h += '<div class="tpl-field">';
  h += '<label for="tplStatus">Status</label>';
  h += '<select id="tplStatus" class="select">';

  ["Active", "Inactive"].forEach(status => {
    h += '<option value="' + status + '"' +
      (draft.status === status ? " selected" : "") +
      '>' + status + '</option>';
  });

  h += '</select></div></div>';

  h += '<div id="tplError" class="tpl-error">';
  h += esc(draft.error || "");
  h += '</div>';

  h += '<div class="tpl-section-head">';
  h += '<h2>Template Tasks (' +
    draft.tasks.length + ')</h2>';

  h += '<div class="tpl-card-actions">';

  h += '<button class="btn btn-ghost" ';
  h += 'data-act="tpl-import">Import Tasks</button>';

  h += '<button class="btn btn-teal" ';
  h += 'data-act="tpl-add">';
  h += icon("plus", 15) + ' Add Task</button>';

  h += '</div></div>';

  h += '<input type="search" id="tplSearch" ';
  h += 'class="tpl-search" ';
  h += 'placeholder="Search template tasks..." ';
  h += 'value="' + esc(draft.search || "") + '">';

  h += '<div id="tplTaskList">';
  h += renderTemplateTaskList();
  h += '</div>';

  if (draft.editingTask) {
    h += renderTemplateTaskModal();
  }

  if (draft.importOpen) {
    h += renderTemplateImportModal();
  }

  return h;
}

function renderTemplateTaskList() {
  const draft = templateDraft;
  const search = (draft.search || "").toLowerCase();

  const tasks = draft.tasks
    .filter(task =>
      task.title.toLowerCase().includes(search)
    )
    .sort((a, b) => b.days - a.days);

  let h = '';

  if (!tasks.length) {
    return '<div class="card tpl-empty">' +
      'No matching tasks. Add or import tasks to build your template.' +
      '</div>';
  }

  const roleNames = new Map(
    getTemplateRoles().map(record => [
      record.id,
      record.fields["Role Name"]
    ])
  );

  tasks.forEach(task => {
    const assignedRoles = task.roleIds
      .map(id => roleNames.get(id) || "Unknown role")
      .join(", ");

    let deadline;

    if (task.days > 0) {
      deadline = task.days + " days before program start";
    } else if (task.days < 0) {
      deadline = Math.abs(task.days) +
        " days after program start";
    } else {
      deadline = "On program start date";
    }

    h += '<div class="card tpl-task-row">';

    h += '<div class="tpl-task-info">';
    h += '<div class="tpl-task-title">' +
      esc(task.title) + '</div>';

    h += '<div class="tpl-task-meta">' +
      esc(deadline) + '</div>';

    h += '<div class="tpl-task-meta">' +
      esc(assignedRoles || "Unassigned") +
      '</div>';

    if (task.dependencyKeys.length) {
      h += '<div class="tpl-task-meta">';
      h += task.dependencyKeys.length + ' dependencies';
      h += '</div>';
    }

    h += '</div>';

    h += '<div class="tpl-card-actions">';

    h += '<button class="btn btn-ghost btn-sm" ';
    h += 'data-act="tpl-edit-task" ';
    h += 'data-key="' + esc(task.key) + '">Edit</button>';

    h += '<button class="btn btn-ghost btn-sm tpl-remove" ';
    h += 'data-act="tpl-remove-task" ';
    h += 'data-key="' + esc(task.key) + '">Remove</button>';

    h += '</div></div>';
  });

  return h;
}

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