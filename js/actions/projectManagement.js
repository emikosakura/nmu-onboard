
"use strict";

let managingProject = false;

function closeEditProjectModal() {
  if (managingProject) return;

  document.getElementById(
    "editProjectDialog"
  )?.remove();
}

function openEditProjectModal(projectId) {
  if (authenticatedUser?.permission !== "Admin") {
    return;
  }

  const project = findProj(projectId);

  const session = airtableCatalog?.Session?.find(
    record => record.id === projectId
  );

  if (!project || !session) {
    toast("Project not found");
    return;
  }

  closeEditProjectModal();

  const fields = session.fields;

  const programTypes = [
    "Swim Safely Series (SSS)",
    "Learn to Swim (LTS)"
  ];

  const dialog = document.createElement("dialog");

  dialog.id = "editProjectDialog";
  dialog.className = "project-edit-dialog";

  dialog.innerHTML = `
    <div class="project-edit-header">
      <h2>Edit Project</h2>
      <button type="button"
        class="btn btn-ghost btn-sm"
        data-act="pm-cancel"
        aria-label="Close">
        ${icon("x", 20)}
      </button>
    </div>

    <p class="project-edit-description">
      Manage program information and scheduling.
    </p>

    <label for="epSite">Program Site</label>
    <input id="epSite"
      value="${esc(project.site || "")}"
      readonly>

    <label for="epType">Program Type</label>
    <select id="epType">
      <option value="">Select program type</option>
      ${programTypes.map(type => `
        <option value="${esc(type)}"
          ${fields["Program Type"] === type
            ? "selected" : ""}>
          ${esc(type)}
        </option>
      `).join("")}
    </select>

    <div class="project-edit-grid">
      <div>
        <label for="epStart">
          Program Start Date
        </label>
        <input type="date" id="epStart"
          value="${esc(
            normalizeAirtableDate(
              fields["Start Date"]
            ) || ""
          )}">
      </div>

      <div>
        <label for="epDuration">
          Duration (Days)
        </label>
        <input type="number" id="epDuration"
          min="1" max="365" step="1"
          value="${esc(
            fields["Duration (Days)"] ?? ""
          )}">
      </div>
    </div>

    <div class="project-edit-notice">
      ${icon("info", 18)}
      <span>
        Changing the start date recalculates task
        deadlines. Custom deadlines and recorded
        completion dates are preserved.
      </span>
    </div>

    <div id="epOverdueWarning" aria-live="polite"></div>

    <div class="project-delete-section">
    <div>
        <strong>Delete Project</strong>
        <p>
        Permanently remove this project and all
        associated tasks.
        </p>
    </div>

    <button type="button"
        class="btn project-delete-btn"
        data-act="pm-delete"
        data-id="${esc(projectId)}">
        Delete Project
    </button>
    </div>

    <p id="epError"
      class="project-edit-error"
      role="alert" hidden></p>

    <div class="project-edit-actions">
      <button type="button"
        class="btn btn-ghost"
        data-act="pm-cancel">
        Cancel
      </button>

      <button type="button"
        class="btn btn-teal"
        data-act="pm-save"
        data-id="${esc(projectId)}">
        Save Changes
      </button>
    </div>
  `;

  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    closeEditProjectModal();
  });

  document.body.appendChild(dialog);

    const startInput = dialog.querySelector("#epStart");

    startInput.addEventListener("input", () => {
    updateEditedProjectOverdueWarning(project);
    });

    startInput.addEventListener("change", () => {
    updateEditedProjectOverdueWarning(project);
    });

    dialog.showModal(); 
}

function projectEditError(message) {
  const error = document.getElementById("epError");

  if (!error) return;

  error.textContent = message;
  error.hidden = !message;
}

async function handleProjectManagementAction(act, el) {
  if (managingProject) return;

  if (authenticatedUser?.permission !== "Admin") {
    toast("Only Admins can manage projects");
    return;
  }

  if (act === "pm-edit") {
    openEditProjectModal(el.dataset.id);
    return;
  }

  if (act === "pm-cancel") {
    closeEditProjectModal();
    return;
  }

  if (act === "pm-delete") {
    await deleteProject(el.dataset.id, el);
    return;
  }
  if (act !== "pm-save") return;

  const projectId = el.dataset.id;

  const programType =
    document.getElementById("epType").value;

  const startDate =
    document.getElementById("epStart").value;

  const duration = Number(
    document.getElementById("epDuration").value
  );

  if (!programType || !startDate) {
    projectEditError(
      "Select a program type and start date."
    );
    return;
  }

  if (
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 365
  ) {
    projectEditError(
      "Enter a duration between 1 and 365 days."
    );
    return;
  }

  managingProject = true;
  projectEditError("");

  const dialog = document.getElementById(
    "editProjectDialog"
  );

  const controls = dialog.querySelectorAll(
    "input, select, button"
  );

  controls.forEach(control => {
    control.disabled = true;
  });

  el.textContent = "Saving...";

  let saved = false;

  try {
    const response = await fetch(
      "/.netlify/functions/updateProject",
      {
        method: "PATCH",
        headers: {
          Authorization: "Bearer " + googleCredential,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          projectId,
          programType,
          startDate,
          duration
        })
      }
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(
        result.error || "Unable to update project."
      );
    }

    saved = true;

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

    managingProject = false;

    closeEditProjectModal();
    render();

    toast("Project updated successfully");

  } catch (error) {
    managingProject = false;

    if (saved) {
      closeEditProjectModal();

      toast(
        "Project saved",
        "Refresh the page to retrieve updated dates."
      );

    } else {
      projectEditError(error.message);

      controls.forEach(control => {
        control.disabled = false;
      });

      el.textContent = "Save Changes";
    }

  } finally {
    managingProject = false;
  }
}


/* ---------- Delete project ---------- */

async function deleteProject(projectId, button) {
    if (managingProject) return;
  
    if (authenticatedUser?.permission !== "Admin") {
      return;
    }
  
    const project = findProj(projectId);
  
    if (!project) {
      projectEditError("Project not found.");
      return;
    }
  
    const taskCount = project.tasks.length;
  
    const confirmed = window.confirm(
      "Permanently delete this project?\n\n" +
      project.name + "\n\n" +
      "This will delete the project and all " +
      taskCount + " associated tasks, including " +
      "their completion records.\n\n" +
      "The original template and site will be preserved.\n\n" +
      "This action cannot be undone."
    );
  
    if (!confirmed) return;
  
    const dialog = document.getElementById(
      "editProjectDialog"
    );
  
    if (!dialog) return;
  
    managingProject = true;
    projectEditError("");
  
    const controls = dialog.querySelectorAll(
      "input, select, button"
    );
  
    controls.forEach(control => {
      control.disabled = true;
    });
  
    button.textContent = "Deleting...";
  
    let deleted = false;
  
    try {
      const response = await fetch(
        "/.netlify/functions/deleteProject",
        {
          method: "DELETE",
          headers: {
            Authorization: "Bearer " + googleCredential,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            projectId,
            expectedTaskCount: taskCount
          })
        }
      );
  
      const result = await response.json();
  
      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to delete project."
        );
      }
  
      deleted = true;
  
      // Remove the confirmed deleted project locally.
  
      projects = projects.filter(
        p => p.id !== projectId
      );
  
      state.selectedProject = null;
      state.selectedTask = null;
      state.addTaskOpen = false;
      state.view = "projects";
  
      // Reload the current Airtable data.
  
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
  
      managingProject = false;
  
      closeEditProjectModal();
      render();
  
      window.scrollTo(0, 0);
  
      toast(
        "Project deleted",
        result.deletedTaskCount + " tasks removed."
      );
  
    } catch (error) {
      managingProject = false;
  
      if (deleted) {
        closeEditProjectModal();
        render();
  
        toast(
          "Project deleted",
          "Refresh to retrieve the latest Airtable data."
        );
  
      } else {
        projectEditError(
          error.message +
          " Refresh before attempting deletion again."
        );
  
        controls.forEach(control => {
          control.disabled = false;
        });
  
        // Require a refresh before another deletion attempt.
        button.disabled = true;
        button.textContent = "Delete Project";
      }
  
    } finally {
      managingProject = false;
    }
  }
  
  /* ---------- Project scheduling warnings ---------- */

function countEditedProjectOverdueTasks(
    project,
    newStartDate
  ) {
    if (
      !project ||
      !project.start ||
      !newStartDate
    ) return 0;
  
    const oldStart = d(project.start);
    const newStart = d(newStartDate);
  
    if (
      !Number.isFinite(oldStart.getTime()) ||
      !Number.isFinite(newStart.getTime())
    ) return 0;
  
    const dateShift = Math.round(
      (newStart.getTime() - oldStart.getTime()) /
      86400000
    );
  
    const today = iso(new Date());
  
    return project.tasks.filter(task => {
      if (task.done) return false;
  
      let dueDate = "";
  
      // Preserve manually assigned deadlines.
      if (task.customDue) {
        dueDate = task.customDue;
  
      } else {
        const originalDue =
          task.originalDue || task.due;
  
        if (!originalDue) return false;
  
        const originalDate = d(originalDue);
  
        if (
          !Number.isFinite(originalDate.getTime())
        ) return false;
  
        dueDate = iso(
          addDays(originalDate, dateShift)
        );
      }
  
      return dueDate && dueDate < today;
    }).length;
  }
  
  function updateEditedProjectOverdueWarning(project) {
    const start = document.getElementById("epStart");
  
    const warning = document.getElementById(
      "epOverdueWarning"
    );
  
    if (!start || !warning) return;
  
    // Only show the warning when the date changes.
    if (
      !start.value ||
      start.value === project.start
    ) {
      warning.innerHTML = "";
      return;
    }
  
    warning.innerHTML = renderProjectOverdueWarning(
      countEditedProjectOverdueTasks(
        project,
        start.value
      ),
      true
    );
  }
