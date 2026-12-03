
"use strict";

async function handleNewProjectAction(act) {
  if (!act.startsWith("np-")) return false;

  if (creatingProject) return true;

  if (authenticatedUser?.permission !== "Admin") {
    toast("Only Admins can create projects");
    return true;
  }

  if (!projectDraft) return true;

  // Cancel project creation.
  if (act === "np-cancel") {
    projectDraft = null;
    state.view = "projects";
    render();
    return true;
  }

  // Return to the previous step.
  if (act === "np-back") {
    captureProjectDraft();

    projectDraft.step = Math.max(
      1, projectDraft.step - 1
    );

    renderNewProject();
    return true;
  }

  // Validate the current step and continue.
  if (act === "np-next") {
    captureProjectDraft();

    if (projectDraft.step === 1) {
      if (!projectDraft.programType) {
        newProjectError(
          "Please select a program type."
        );
        return true;
      }

      if (projectDraft.siteMode === "existing") {
        if (!selectedProjectSite()) {
          newProjectError(
            "Please select an existing program site."
          );
          return true;
        }

      } else {
        if (!projectDraft.siteName.trim()) {
          newProjectError(
            "Please enter a site name."
          );
          return true;
        }

        if (!projectDraft.city.trim()) {
          newProjectError(
            "Please enter a city."
          );
          return true;
        }

        if (
          !/^[A-Z]{2}$/.test(projectDraft.stateName)
        ) {
          newProjectError(
            "Please select a state."
          );
          return true;
        }
      }
    }

    if (projectDraft.step === 2) {
      const template = selectedProjectTemplate();

      if (!template?.fields.Steps?.length) {
        newProjectError(
          "Please select a template containing tasks."
        );
        return true;
      }
    }

    if (projectDraft.step === 3) {
      if (!projectDraft.startDate) {
        newProjectError(
          "Please select a start date."
        );
        return true;
      }

      if (
        !Number.isInteger(projectDraft.duration) ||
        projectDraft.duration < 1 ||
        projectDraft.duration > 365
      ) {
        newProjectError(
          "Enter a duration between 1 and 365 days."
        );
        return true;
      }
    }

    projectDraft.step = Math.min(
      4, projectDraft.step + 1
    );

    renderNewProject();
    window.scrollTo(0, 0);

    return true;
  }

  // Create the project.
  if (act === "np-create") {
    if (projectDraft.step !== 4) return true;

    await saveNewProject();

    return true;
  }

  return true;
}

async function saveNewProject() {
  if (creatingProject) return;

  if (!projectDraft || projectDraft.step !== 4) return;

  if (authenticatedUser?.permission !== "Admin") {
    toast("Only Admins can create projects");
    return;
  }

  creatingProject = true;
  renderNewProject();

  let saved = false;

  try {
    const payload = {
      templateId: projectDraft.templateId,
      programType: projectDraft.programType,
      startDate: projectDraft.startDate,
      duration: projectDraft.duration
    };

    // Either reuse an existing site or create a new one.
    if (projectDraft.siteMode === "existing") {
      payload.siteId = projectDraft.siteId;

    } else {
      payload.newSite = {
        name: projectDraft.siteName.trim(),
        city: projectDraft.city.trim(),
        state: projectDraft.stateName
          .trim()
          .toUpperCase()
      };
    }

    const response = await fetch(
      "/.netlify/functions/createProject",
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
        result.error || "Unable to create project."
      );
    }

    saved = true;

    // Reload Airtable after successful project creation.
    const data = await loadAirtableData();

    const {
      sessions,
      rolesById
    } = mapAirtableData(data);

    airtableRolesById = rolesById;

    projects = sessions.map(
      airtableSessionToProject
    );

    // Open the newly created project.
    state.selectedProject = result.projectId;
    state.selectedTask = null;
    state.projectRoleFilter = "All Roles";
    state.statusFilter = "All statuses";
    state.search = "";
    state.addTaskOpen = false;
    state.lastSync = new Date().toLocaleString();

    state.view = "project-detail";

    projectDraft = null;
    creatingProject = false;

    render();
    window.scrollTo(0, 0);

    toast(
      "Project created successfully",
      result.taskCount + " tasks saved to Airtable"
    );

  } catch (error) {
    creatingProject = false;

    console.error(
      "Project creation error:",
      error
    );

    if (saved) {
      projectDraft = null;
      state.view = "projects";
      render();

      toast(
        "Project saved",
        "Refresh the page to retrieve the new project."
      );

    } else {
      renderNewProject();

      newProjectError(
        error.message ||
        "Unable to create project."
      );
    }
  }
}
