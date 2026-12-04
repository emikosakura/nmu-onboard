"use strict";

let managingProjectTask = false;

async function projectTaskRequest(endpoint, method, payload) {
  if (authenticatedUser?.permission !== "Admin") {
    throw new Error("Only Admins can manage project tasks.");
  }

  if (!googleCredential) {
    throw new Error("Sign-in required.");
  }

  const response = await fetch(
    "/.netlify/functions/" + endpoint,
    {
      method,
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
      result.error || "Unable to save task changes."
    );
  }

  return result;
}

async function refreshProjectTasks(projectId) {
  const data = await loadAirtableData();

  const {
    sessions,
    rolesById
  } = mapAirtableData(data);

  airtableRolesById = rolesById;

  projects = sessions.map(
    airtableSessionToProject
  );

  state.selectedProject = projectId;
  state.selectedTask = null;
  state.addTaskOpen = false;
  state.lastSync = new Date().toLocaleString();
  state.view = "project-detail";

  render();
}

async function handleCreateProjectTask(el) {
  if (managingProjectTask) return;

  if (authenticatedUser?.permission !== "Admin") {
    toast("Only Admins can create tasks");
    return;
  }

  const projectId = el.dataset.id;
  const project = findProj(projectId);

  if (!project) return;

  const title = document
    .getElementById("ntTitle")
    .value.trim();

  const dueDate = document
    .getElementById("ntDue")
    .value;

  const assignedRoleIds = Array.from(
    document.querySelectorAll(
      'input[name="ntRoles"]:checked'
    )
  ).map(input => input.value);

  const priority =
    document.getElementById("ntPriority")?.value ||
    null;

  if (!title) {
    toast("Enter a task title");
    return;
  }

  if (!dueDate) {
    toast("Please select a due date");
    return;
  }

  managingProjectTask = true;

  el.disabled = true;
  el.textContent = "Adding...";

  let saved = false;

  try {
    await projectTaskRequest(
      "createTask",
      "POST",
      {
        projectId,
        title,
        assignedRoleIds,
        dueDate,
        priority
      }
    );

    saved = true;

    await refreshProjectTasks(projectId);

    toast(
      "Task added successfully",
      "Saved to Airtable"
    );

  } catch (error) {
    if (saved) {
      state.addTaskOpen = false;
      render();

      toast(
        "Task saved",
        "Refresh the page to retrieve the new task."
      );
    } else {
      toast("Unable to add task", error.message);
    }

  } finally {
    managingProjectTask = false;

    el.disabled = false;
    el.textContent = "Add task";
  }
}

async function handleDeleteProjectTask(el) {
  if (managingProjectTask) return;

  if (authenticatedUser?.permission !== "Admin") {
    toast("Only Admins can delete tasks");
    return;
  }

  const project = findProj(el.dataset.pid);

  if (!project) return;

  const task = findTask(
    project,
    el.dataset.tid
  );

  if (!task) return;

  const confirmed = window.confirm(
    'Are you sure you want to delete "' +
    task.title +
    '"?\n\nThis permanently removes the task from ' +
    'this project. Other projects and templates ' +
    'will not be affected.'
  );

  if (!confirmed) return;

  managingProjectTask = true;

  el.disabled = true;
  el.textContent = "Deleting...";

  let deleted = false;

  try {
    await projectTaskRequest(
      "deleteTask",
      "DELETE",
      {
        projectId: project.id,
        taskId: task.id
      }
    );

    deleted = true;

    document
      .getElementById("editTaskOverlay")
      ?.remove();

    await refreshProjectTasks(project.id);

    toast(
      "Task deleted successfully",
      "Removed from Airtable"
    );

  } catch (error) {
    if (deleted) {
      toast(
        "Task deleted",
        "Refresh the page to update the task list."
      );
    } else {
      toast("Unable to delete task", error.message);
    }

  } finally {
    managingProjectTask = false;

    el.disabled = false;
    el.textContent = "Delete Task";
  }
}