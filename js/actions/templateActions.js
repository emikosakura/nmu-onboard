"use strict";

function createTemplateDraft(templateId = null, duplicate = false) {
  const source = getTemplates().find(
    record => record.id === templateId
  );

  const tasks = source
    ? getTemplateSteps(source.id).map(stepToTemplateTask)
    : [];

  remapTemplateDependencies(tasks);

  templateDraft = {
    templateId: duplicate ? null : source?.id || null,
    name: source
      ? templateDisplayName(source) + (duplicate ? " Copy" : "")
      : "",
    status: duplicate
      ? "Inactive"
      : source?.fields.Status || "Active",
    tasks: tasks,
    search: "",
    error: "",
    editingTask: null,
    importOpen: false,
    importSourceId: "",
    importSearch: "",
    importSelected: new Set()
  };

  render();
}

function captureTemplateSettings() {
  if (!templateDraft) return;

  const name = document.getElementById("tplName");
  const status = document.getElementById("tplStatus");

  if (name) templateDraft.name = name.value;
  if (status) templateDraft.status = status.value;
}

function templateErrorMessage(message) {
  if (!templateDraft) return;

  templateDraft.error = message;

  const errorBox = document.getElementById("tplError");

  if (errorBox) {
    errorBox.textContent = message;
  }
}

function openTemplateTask(key = null) {
  const existing = templateDraft.tasks.find(
    task => task.key === key
  );

  templateDraft.editingTask = existing
    ? {
        ...existing,
        roleIds: [...existing.roleIds],
        dependencyKeys: [...existing.dependencyKeys],
        isNew: false
      }
    : {
        key: nextTemplateTaskKey(),
        sourceStepId: null,
        title: "",
        description: "",
        days: 0,
        roleIds: [],
        dependencyKeys: [],
        sourceDependencyIds: [],
        isNew: true
      };

  render();
}

function saveTemplateTask() {
  const task = templateDraft.editingTask;

  if (!task) return;

  const title = document
    .getElementById("tplTaskTitle")
    .value.trim();

  const description = document
    .getElementById("tplTaskDescription")
    .value;

  const daysValue = document
    .getElementById("tplTaskDays")
    .value;

  const days = Number(daysValue);

  const errorBox = document
    .getElementById("tplTaskError");

  if (!title) {
    errorBox.textContent = "Enter a task title.";
    return;
  }

  if (
    daysValue === "" ||
    !Number.isInteger(days) ||
    Math.abs(days) > 3650
  ) {
    errorBox.textContent =
      "Enter a valid whole-number deadline offset.";
    return;
  }

  const roleIds = Array.from(
    document.querySelectorAll(
      'input[name="tplTaskRoles"]:checked'
    )
  ).map(input => input.value);

  const dependencyKeys = Array.from(
    document.querySelectorAll(
      'input[name="tplTaskDependencies"]:checked'
    )
  ).map(input => input.value);

  const savedTask = {
    key: task.key,
    sourceStepId: task.sourceStepId,
    sourceDependencyIds: task.sourceDependencyIds || [],
    title,
    description,
    days,
    roleIds,
    dependencyKeys
  };

  if (task.isNew) {
    templateDraft.tasks.push(savedTask);
  } else {
    templateDraft.tasks = templateDraft.tasks.map(
      existing => existing.key === task.key
        ? savedTask
        : existing
    );
  }

  templateDraft.editingTask = null;
  templateDraft.error = "";

  render();
}

function removeTemplateTask(key) {
  const task = templateDraft.tasks.find(
    item => item.key === key
  );

  if (!task) return;

  const dependentTasks = templateDraft.tasks.filter(
    item => item.dependencyKeys.includes(key)
  );

  let message =
    `Remove "${task.title}" from this template?`;

  if (dependentTasks.length) {
    message +=
      "\n\nThis will also remove its dependency links " +
      "from other tasks in this template.";
  }

  message +=
    "\n\nExisting project tasks will not be deleted.";

  if (!window.confirm(message)) return;

  templateDraft.tasks = templateDraft.tasks.filter(
    item => item.key !== key
  );

  templateDraft.tasks.forEach(item => {
    item.dependencyKeys = item.dependencyKeys.filter(
      dependency => dependency !== key
    );
  });

  render();
}

function availableImportSteps() {
  const existingIds = new Set(
    templateDraft.tasks.map(task => task.sourceStepId)
  );

  return getTemplateSteps(
    templateDraft.importSourceId
  ).filter(record => !existingIds.has(record.id));
}

function refreshTemplateImportList() {
  const list = document.getElementById("tplImportList");

  if (list) {
    list.innerHTML = renderTemplateImportList();
  }
}

function confirmTemplateImport() {
  const selected = availableImportSteps().filter(
    record => templateDraft.importSelected.has(record.id)
  );

  if (!selected.length) {
    toast("Select at least one task");
    return;
  }

  const importedTasks = selected.map(
    stepToTemplateTask
  );

  const allDraftTasks = [
    ...templateDraft.tasks,
    ...importedTasks
  ];

  const keysBySourceId = new Map();

  allDraftTasks.forEach(task => {
    if (task.sourceStepId) {
      keysBySourceId.set(
        task.sourceStepId,
        task.key
      );
    }
  });

  let omittedDependencies = 0;

  // Remap dependencies only for newly imported tasks.
  // Preserve any manual edits to existing draft tasks.
  importedTasks.forEach(task => {
    const sourceIds = task.sourceDependencyIds || [];

    task.dependencyKeys = sourceIds
      .map(id => keysBySourceId.get(id))
      .filter(Boolean);

    omittedDependencies +=
      sourceIds.length - task.dependencyKeys.length;
  });

  templateDraft.tasks.push(...importedTasks);

  templateDraft.importOpen = false;
  templateDraft.importSourceId = "";
  templateDraft.importSearch = "";
  templateDraft.importSelected = new Set();

  render();

  toast(
    importedTasks.length + " tasks imported",
    omittedDependencies
      ? "Some dependencies were omitted because their tasks were not selected."
      : "Save the template to apply these changes."
  );
}

function validateTemplateDraft() {
  if (!templateDraft.name.trim()) {
    return "Enter a template name.";
  }

  if (templateDraft.name.trim().length > 150) {
    return "Template names must be 150 characters or fewer.";
  }

  const duplicate = getTemplates().some(record =>
    record.id !== templateDraft.templateId &&
    templateDisplayName(record)
      .trim()
      .toLowerCase() ===
      templateDraft.name.trim().toLowerCase()
  );

  if (duplicate) {
    return "A template with this name already exists.";
  }

  if (templateDraft.tasks.length > 500) {
    return "A template cannot contain more than 500 tasks.";
  }

  const tasksByKey = new Map(
    templateDraft.tasks.map(task => [task.key, task])
  );

  const visiting = new Set();
  const visited = new Set();

  function checkDependencies(key) {
    if (visiting.has(key)) return false;
    if (visited.has(key)) return true;

    const task = tasksByKey.get(key);

    if (!task) return false;

    visiting.add(key);

    for (const dependency of task.dependencyKeys) {
      if (!checkDependencies(dependency)) {
        return false;
      }
    }

    visiting.delete(key);
    visited.add(key);

    return true;
  }

  for (const task of templateDraft.tasks) {
    if (!checkDependencies(task.key)) {
      return "Check task dependencies for missing or circular relationships.";
    }
  }

  return null;
}

async function saveTemplateDraft() {
  if (savingTemplate || !templateDraft) return;

  captureTemplateSettings();

  const validationError = validateTemplateDraft();

  if (validationError) {
    templateErrorMessage(validationError);
    return;
  }

  if (!googleCredential) {
    templateErrorMessage("Sign-in required.");
    return;
  }

  if (
    templateDraft.status === "Active" &&
    templateDraft.tasks.length === 0
  ) {
    const proceed = window.confirm(
      "This template has no tasks. " +
      "Projects cannot be created from it until tasks are added. " +
      "Save anyway?"
    );

    if (!proceed) return;
  }

  const payload = {
    templateId: templateDraft.templateId,
    name: templateDraft.name.trim(),
    status: templateDraft.status,
    tasks: templateDraft.tasks.map(task => ({
      key: task.key,
      sourceStepId: task.sourceStepId,
      title: task.title,
      description: task.description,
      days: task.days,
      roleIds: task.roleIds,
      dependencyKeys: task.dependencyKeys
    }))
  };

  savingTemplate = true;
  templateDraft.error = "";

  render();

  const content = document.getElementById("content");

  if (content) {
    content.querySelectorAll(
      "input, select, textarea, button"
    ).forEach(control => {
      control.disabled = true;
    });
  }

  let saved = false;

  try {
    const response = await fetch(
      "/.netlify/functions/saveTemplate",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + googleCredential,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      }
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(
        result.error || "Unable to save template."
      );
    }

    saved = true;

    // Refresh Airtable catalog and existing projects.
    const data = await loadAirtableData();

    const {
      sessions,
      rolesById
    } = mapAirtableData(data);

    airtableRolesById = rolesById;

    projects = sessions.map(
      airtableSessionToProject
    );

    state.lastSync = new Date().toLocaleString();

    templateDraft = null;
    savingTemplate = false;

    render();

    toast(
      "Template saved successfully",
      result.taskCount + " tasks saved to Airtable"
    );

  } catch (error) {
    savingTemplate = false;

    if (saved) {
      templateDraft = null;

      render();

      toast(
        "Template saved",
        "Refresh the page to retrieve the updated template."
      );

      return;
    }

    templateDraft.error = error.message;

    render();
  }
}

async function handleTemplateAction(act, el) {
  if (
    !authenticatedUser ||
    authenticatedUser.permission !== "Admin"
  ) {
    toast("Only Admins can manage templates");
    return;
  }

  if (savingTemplate) return;

  captureTemplateSettings();

  if (act === "tpl-new") {
    createTemplateDraft();
    return;
  }

  if (act === "tpl-edit") {
    createTemplateDraft(el.dataset.id);
    return;
  }

  if (act === "tpl-duplicate") {
    createTemplateDraft(el.dataset.id, true);
    return;
  }

  if (!templateDraft) return;

  if (act === "tpl-cancel") {
    if (!window.confirm("Discard unsaved template changes?")) {
      return;
    }

    templateDraft = null;
    render();
    return;
  }

  if (act === "tpl-save") {
    await saveTemplateDraft();
    return;
  }

  if (act === "tpl-add") {
    openTemplateTask();
    return;
  }

  if (act === "tpl-edit-task") {
    openTemplateTask(el.dataset.key);
    return;
  }

  if (act === "tpl-close-task") {
    templateDraft.editingTask = null;
    render();
    return;
  }

  if (act === "tpl-save-task") {
    saveTemplateTask();
    return;
  }

  if (act === "tpl-remove-task") {
    removeTemplateTask(el.dataset.key);
    return;
  }

  if (act === "tpl-import") {
    templateDraft.importOpen = true;
    templateDraft.importSourceId = "";
    templateDraft.importSearch = "";
    templateDraft.importSelected = new Set();

    render();
    return;
  }

  if (act === "tpl-close-import") {
    templateDraft.importOpen = false;
    render();
    return;
  }

  if (act === "tpl-select-all") {
    availableImportSteps().forEach(record => {
      templateDraft.importSelected.add(record.id);
    });

    refreshTemplateImportList();
    return;
  }

  if (act === "tpl-clear-selection") {
    templateDraft.importSelected.clear();
    refreshTemplateImportList();
    return;
  }

  if (act === "tpl-confirm-import") {
    confirmTemplateImport();
    return;
  }
}

// Handle template search fields.
document.addEventListener("input", function(event) {
  if (!templateDraft || savingTemplate) return;

  const el = event.target;

  if (el.id === "tplName") {
    templateDraft.name = el.value;
    return;
  }

  if (el.id === "tplSearch") {
    templateDraft.search = el.value;

    const list = document.getElementById("tplTaskList");

    if (list) {
      list.innerHTML = renderTemplateTaskList();
    }

    return;
  }

  if (el.id === "tplImportSearch") {
    templateDraft.importSearch = el.value;
    refreshTemplateImportList();
  }
});

// Handle template selections.
document.addEventListener("change", function(event) {
  if (!templateDraft || savingTemplate) return;

  const el = event.target;

  if (el.id === "tplStatus") {
    templateDraft.status = el.value;
    return;
  }

  if (el.id === "tplImportSource") {
    captureTemplateSettings();

    templateDraft.importSourceId = el.value;
    templateDraft.importSearch = "";
    templateDraft.importSelected = new Set();

    render();
    return;
  }

  if (el.name === "tplImportTask") {
    if (el.checked) {
      templateDraft.importSelected.add(el.value);
    } else {
      templateDraft.importSelected.delete(el.value);
    }
  }
});