
"use strict";

let projectDraft = null;
let creatingProject = false;

function projectSites() {
  return airtableCatalog?.Site || [];
}

function projectTemplates() {
  return (airtableCatalog?.["Template List"] || [])
    .filter(record => record.fields.Status === "Active");
}

function selectedProjectSite() {
  return projectSites().find(
    record => record.id === projectDraft.siteId
  );
}

function selectedProjectTemplate() {
  return projectTemplates().find(
    record => record.id === projectDraft.templateId
  );
}

function projectSiteRegion(site) {
  return (airtableCatalog?.Region || []).find(
    record => record.id === site?.fields.Region?.[0]
  );
}

function projectSiteLabel(site) {
  const region = projectSiteRegion(site);

  return [
    site.fields["Program Name"],
    region?.fields.Name
  ].filter(Boolean).join(" — ");
}

function templateName(template) {
  return template?.fields["List Name (Unique)"] ||
    "Unnamed template";
}

function generatedProjectName() {
  const draft = projectDraft;

  const type = draft.programType.includes("(SSS)")
    ? "SSS"
    : draft.programType.includes("(LTS)")
      ? "LTS"
      : "";

  const site = selectedProjectSite();
  const region = projectSiteRegion(site);

  const name = draft.siteMode === "new"
    ? draft.siteName.trim()
    : site?.fields["Program Name"];

  const city = draft.siteMode === "new"
    ? draft.city.trim()
    : region?.fields.City;

  const stateName = draft.siteMode === "new"
    ? draft.stateName.trim().toUpperCase()
    : region?.fields.State;

  const location = [city, stateName]
    .filter(Boolean).join(", ");

  const date = draft.startDate
    ? fmtYr(d(draft.startDate))
    : "";

  return [type, name, location, date]
    .filter(Boolean).join(" — ");
}

function startProjectWizard() {
  if (authenticatedUser?.permission !== "Admin") {
    toast("Only Admins can create projects");
    return;
  }

  projectDraft = {
    step: 1,
    siteMode: "existing",
    siteId: "",
    siteName: "",
    city: "",
    stateName: "",
    programType: "",
    templateId: "",
    startDate: "",
    duration: 5
  };

  state.view = "new-project";
  render();
  window.scrollTo(0, 0);
}

function renderNewProject() {
  if (!projectDraft) {
    state.view = "projects";
    render();
    return;
  }

  const draft = projectDraft;

  const labels = [
    "Project details",
    "Select template",
    "Program dates",
    "Review & create"
  ];

  let h = `
    <div class="page-head">
      <div>
        <h1>New Project</h1>
        <p class="sub">
          Create a program with tasks generated
          from an onboarding template.
        </p>
      </div>
    </div>

    <div class="card np-wizard">
      <div class="np-steps">
  `;

  labels.forEach((label, index) => {
    h += `
      <div class="np-step ${
        draft.step === index + 1 ? "active" : ""
      } ${
        draft.step > index + 1 ? "finished" : ""
      }">
        <span class="np-step-number">
          ${draft.step > index + 1 ? "✓" : index + 1}
        </span>
        <span>${label}</span>
      </div>
    `;
  });

  h += '</div><div class="np-body">';

  // STEP 1 — Project details
  if (draft.step === 1) {
    h += `
      <label for="npProgramType">Program Type *</label>

      <select id="npProgramType" class="select">
        <option value="">Select a program type</option>
    `;

    [
      "Swim Safely Series (SSS)",
      "Learn to Swim (LTS)"
    ].forEach(type => {
      h += `
        <option value="${esc(type)}"
          ${draft.programType === type ? "selected" : ""}>
          ${esc(type)}
        </option>
      `;
    });

    h += `
      </select>

      <label>Program Site *</label>

      <div class="np-site-options">
        <label class="np-site-option">
          <input
            type="radio"
            name="npSiteMode"
            value="existing"
            ${draft.siteMode === "existing" ? "checked" : ""}
          >
          Use an existing site
        </label>

        <label class="np-site-option">
          <input
            type="radio"
            name="npSiteMode"
            value="new"
            ${draft.siteMode === "new" ? "checked" : ""}
          >
          Create a new site
        </label>
      </div>
    `;

    if (draft.siteMode === "existing") {
      h += `
        <label for="npSite">Select Site *</label>

        <select id="npSite" class="select">
          <option value="">Select an existing site</option>
      `;

      projectSites()
        .slice()
        .sort((a, b) =>
          projectSiteLabel(a).localeCompare(
            projectSiteLabel(b)
          )
        )
        .forEach(site => {
          h += `
            <option value="${esc(site.id)}"
              ${draft.siteId === site.id ? "selected" : ""}>
              ${esc(projectSiteLabel(site))}
            </option>
          `;
        });

      h += `
        </select>

        <p class="np-help">
          City and state are inherited from the selected site.
        </p>
      `;

    } else {
      h += `
        <label for="npSiteName">Site Name *</label>

        <input
          type="text"
          id="npSiteName"
          class="select"
          placeholder="e.g. San Jose Community Pool"
          value="${esc(draft.siteName)}"
          maxlength="150"
        >

        <div class="np-location-grid">
          <div class="np-field">
            <label for="npCity">City *</label>

            <input
              type="text"
              id="npCity"
              class="select"
              placeholder="e.g. San Jose"
              value="${esc(draft.city)}"
              maxlength="100"
            >
          </div>

          <div class="np-field">
            <label for="npState">State *</label>

            <select id="npState" class="select">
              <option value="">Select state</option>
      `;

      const states = [
        "AL","AK","AZ","AR","CA","CO","CT","DE",
        "DC","FL","GA","HI","ID","IL","IN","IA",
        "KS","KY","LA","ME","MD","MA","MI","MN",
        "MS","MO","MT","NE","NV","NH","NJ","NM",
        "NY","NC","ND","OH","OK","OR","PA","RI",
        "SC","SD","TN","TX","UT","VT","VA","WA",
        "WV","WI","WY"
      ];

      states.forEach(code => {
        h += `
          <option value="${code}"
            ${draft.stateName === code ? "selected" : ""}>
            ${code}
          </option>
        `;
      });

      h += `
            </select>
          </div>
        </div>

        <p class="np-help">
          New sites and regions will be saved to Airtable
          when the project is created.
        </p>
      `;
    }

    h += `
      <div class="np-summary">
        <span class="np-preview-label">
          Automatically generated project name
        </span>

        <p id="npNamePreview" class="np-name-preview">
          ${esc(generatedProjectName() || "Enter project details")}
        </p>

        <p class="np-help">
          The program start date will be added to the final name.
        </p>
      </div>
    `;
  }

  // STEP 2 — Template selection
  if (draft.step === 2) {
    h += `
      <h2>Select an onboarding template</h2>

      <p class="sub">
        Tasks and assigned roles will be generated
        from the selected template.
      </p>

      <div class="np-template-list">
    `;

    const templates = projectTemplates();

    if (!templates.length) {
      h += '<p>No active templates are available.</p>';
    }

    templates.forEach(template => {
      const count = new Set(
        template.fields.Steps || []
      ).size;

      h += `
        <label class="np-template ${
          draft.templateId === template.id
            ? "selected" : ""
        }">
          <input
            type="radio"
            name="npTemplate"
            value="${esc(template.id)}"
            ${draft.templateId === template.id
              ? "checked" : ""}
            ${count === 0 ? "disabled" : ""}
          >

          <div>
            <strong>${esc(templateName(template))}</strong>

            <p class="np-help">
              ${count} tasks
              ${count === 0
                ? " — No tasks configured yet"
                : ""}
            </p>
          </div>
        </label>
      `;
    });

    h += "</div>";
  }

  // STEP 3 — Program dates
  if (draft.step === 3) {
    h += `
      <label for="npStartDate">Program Start Date *</label>

      <input
        type="date"
        id="npStartDate"
        class="select"
        value="${esc(draft.startDate)}"
      >

      <label for="npDuration">Duration (Days) *</label>

      <input
        type="number"
        id="npDuration"
        class="select"
        min="1"
        max="365"
        value="${esc(draft.duration)}"
      >

      <div class="np-summary">
        <strong>Estimated Program End Date</strong>
        <p id="npEndDate">Select a start date</p>
      </div>
      <div id="npOverdueWarning" aria-live="polite"></div>

      <p class="np-help">
        Task deadlines are calculated backward
        from the program start date using the
        template's Airtable day offsets.
      </p>
    `;
  }

  // STEP 4 — Review and create
  if (draft.step === 4) {
    const site = selectedProjectSite();
    const template = selectedProjectTemplate();

    const siteLabel = draft.siteMode === "new"
      ? `${draft.siteName} — ${draft.city}, ${draft.stateName}`
      : site ? projectSiteLabel(site) : "";

    const count = new Set(
      template?.fields.Steps || []
    ).size;

    const endDate = addDays(
      d(draft.startDate),
      draft.duration - 1
    );

    h += `
      <h2>Review your new project</h2>

      <div class="np-summary">
        <span class="np-preview-label">Project Name</span>

        <p class="np-name-preview">
          ${esc(generatedProjectName())}
        </p>
      </div>

      <div class="np-summary">
        <dl class="np-review">
          <dt>Program Type</dt>
          <dd>${esc(draft.programType)}</dd>

          <dt>Site</dt>
          <dd>${esc(siteLabel)}</dd>

          <dt>Site Type</dt>
          <dd>
            ${draft.siteMode === "new"
              ? "New site"
              : "Existing site"}
          </dd>

          <dt>Template</dt>
          <dd>${esc(templateName(template))}</dd>

          <dt>Start Date</dt>
          <dd>${esc(fmtYr(d(draft.startDate)))}</dd>

          <dt>End Date</dt>
          <dd>${esc(fmtYr(endDate))}</dd>

          <dt>Duration</dt>
          <dd>${draft.duration} days</dd>

          <dt>Tasks to Generate</dt>
          <dd>${count}</dd>
        </dl>
      </div>

      ${renderProjectOverdueWarning(
        countNewProjectOverdueTasks(draft.startDate)
      )}

      <p class="np-help">
        Creating this project will save a Session
        and its associated Work records in Airtable.
      </p>
    `;
  }

  h += `
    <div id="npError" class="np-error" role="alert"></div>
    </div>

    <div class="np-footer">
      <div>
        <button
          class="btn btn-ghost"
          data-act="np-cancel"
          ${creatingProject ? "disabled" : ""}
        >Cancel</button>

        ${draft.step > 1 ? `
          <button
            class="btn btn-ghost"
            data-act="np-back"
            ${creatingProject ? "disabled" : ""}
          >Back</button>
        ` : ""}
      </div>

      <button
        class="btn btn-teal"
        data-act="${
          draft.step === 4 ? "np-create" : "np-next"
        }"
        ${creatingProject ? "disabled" : ""}
      >
        ${
          creatingProject
            ? "Creating project..."
            : draft.step === 4
              ? "Create Project"
              : "Continue →"
        }
      </button>
    </div>
    </div>
  `;

  document.getElementById("content").innerHTML = h;

  if (draft.step === 1) {
    document.querySelectorAll(
      'input[name="npSiteMode"]'
    ).forEach(input => {
      input.addEventListener("change", function() {
        captureProjectDraft();
        draft.siteMode = this.value;
        renderNewProject();
      });
    });

    [
      "npProgramType",
      "npSite",
      "npSiteName",
      "npCity",
      "npState"
    ].forEach(id => {
      const input = document.getElementById(id);

      if (input) {
        input.addEventListener(
          "input",
          updateProjectNamePreview
        );

        input.addEventListener(
          "change",
          updateProjectNamePreview
        );
      }
    });
  }

  if (draft.step === 3) {
    const start = document.getElementById("npStartDate");
    const duration = document.getElementById("npDuration");

    start.addEventListener("input", updateProjectEndDate);
    duration.addEventListener("input", updateProjectEndDate);

    updateProjectEndDate();
  }
}

function updateProjectNamePreview() {
  captureProjectDraft();

  const preview = document.getElementById("npNamePreview");

  if (preview) {
    preview.textContent =
      generatedProjectName() || "Enter project details";
  }
}

function updateProjectEndDate() {
    const start = document.getElementById(
      "npStartDate"
    ).value;
  
    const duration = Number(
      document.getElementById("npDuration").value
    );
  
    const output = document.getElementById(
      "npEndDate"
    );
  
    updateNewProjectOverdueWarning(start);
  
    if (
      !start ||
      !Number.isInteger(duration) ||
      duration < 1 ||
      duration > 365
    ) {
      output.textContent = "Enter valid program dates";
      return;
    }
  
    output.textContent = fmtYr(
      addDays(d(start), duration - 1)
    );
  }

function newProjectError(message) {
  const box = document.getElementById("npError");

  if (box) box.textContent = message;
}

function captureProjectDraft() {
  if (projectDraft.step === 1) {
    projectDraft.programType =
      document.getElementById("npProgramType").value;

    if (projectDraft.siteMode === "existing") {
      projectDraft.siteId =
        document.getElementById("npSite")?.value || "";

    } else {
      projectDraft.siteName =
        document.getElementById("npSiteName")?.value || "";

      projectDraft.city =
        document.getElementById("npCity")?.value || "";

      projectDraft.stateName =
        document.getElementById("npState")?.value || "";
    }
  }

  if (projectDraft.step === 2) {
    projectDraft.templateId =
      document.querySelector(
        'input[name="npTemplate"]:checked'
      )?.value || "";
  }

  if (projectDraft.step === 3) {
    projectDraft.startDate =
      document.getElementById("npStartDate").value;

    projectDraft.duration = Number(
      document.getElementById("npDuration").value
    );
  }
}

/* ---------- Overdue task warnings ---------- */

function countNewProjectOverdueTasks(startDate) {
    if (!startDate || !projectDraft) return 0;
  
    const start = d(startDate);
  
    if (!Number.isFinite(start.getTime())) return 0;
  
    const template = selectedProjectTemplate();
  
    if (!template) return 0;
  
    const stepIds = new Set(
      template.fields.Steps || []
    );
  
    const today = iso(new Date());
  
    return (airtableCatalog?.Steps || []).filter(step => {
      if (!stepIds.has(step.id)) return false;
  
      const rawDays = step.fields.Days;
  
      if (rawDays == null || rawDays === "") return false;
  
      const days = Number(rawDays);
  
      if (!Number.isFinite(days)) return false;
  
      const dueDate = iso(
        addDays(d(startDate), -days)
      );
  
      return dueDate < today;
    }).length;
  }
  
  function renderProjectOverdueWarning(count, editing = false) {
    if (!count) return "";
  
    const taskLabel = count === 1 ? "task" : "tasks";
  
    return `
      <div class="project-overdue-warning">
        <div class="project-overdue-icon">
          ${icon("warn", 20)}
        </div>
  
        <div>
          <strong>Overdue Task Warning</strong>
  
          <p>
            Based on the selected start date,
            <b>${count} ${taskLabel}</b>
            will be overdue
            ${editing
              ? "after updating this project."
              : "when this project is created."}
          </p>
  
          <p>
            Consider selecting a later start date
            to allow sufficient time for onboarding.
            You may still continue with the selected date.
          </p>
        </div>
      </div>
    `;
  }
  
  function updateNewProjectOverdueWarning(startDate) {
    const warning = document.getElementById(
      "npOverdueWarning"
    );
  
    if (!warning) return;
  
    warning.innerHTML = renderProjectOverdueWarning(
      countNewProjectOverdueTasks(startDate)
    );
  }
