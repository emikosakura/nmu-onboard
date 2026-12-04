
"use strict";

let airtableCatalog = null;

function parseDocumentLinks(value) {
    try {
      const links = JSON.parse(value || "[]");
  
      if (!Array.isArray(links)) return [];
  
      return links.filter(link => {
        try {
          if (
            !link ||
            typeof link.name !== "string" ||
            typeof link.url !== "string"
          ) return false;
  
          const url = new URL(link.url);
  
          return (
            url.protocol === "https:" &&
            ["drive.google.com", "docs.google.com"]
              .includes(url.hostname) &&
            !url.username &&
            !url.password &&
            !url.port
          );
        } catch {
          return false;
        }
      });
    } catch {
      return [];
    }
  }

/* ---------- Airtable integration ---------- */

async function loadAirtableData() {
  if (!googleCredential) {
    throw new Error("Sign-in required.");
  }

  const response = await fetch(
    "/.netlify/functions/getWork",
    {
      headers: {
        Authorization: "Bearer " + googleCredential
      },
      cache: "no-store"
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error || "Unable to retrieve Airtable data."
    );
  }

  airtableCatalog = data;
  return data;
}

/* ---------- Calendar date normalization ---------- */

function normalizeAirtableDate(value) {
  if (typeof value !== "string") {
    return null;
  }

  const match = value.match(
    /^\d{4}-\d{2}-\d{2}(?=$|T)/
  );

  return match ? match[0] : null;
}

/* ---------- Task status and assignment helpers ---------- */

function getAirtableTaskStatus(fields) {
  const validStatuses = [
    "Not Started",
    "In Progress",
    "Blocked",
    "Complete"
  ];

  if (validStatuses.includes(fields.Status)) {
    return fields.Status;
  }

  return fields["Completed Date"]
    ? "Complete"
    : "Not Started";
}

function getEffectiveAssignedRoleIds(fields) {
  return fields["Use Custom Assignee"]
    ? fields["Custom Assignee"] || []
    : fields.Assignee || [];
}

/* ---------- Convert Airtable session to project ---------- */

function airtableSessionToProject(session) {
  return P({
    id: session.id,
    name: session.name || "Unnamed Session",
    programType: session.programType || "",
    region: session.region,
    city: session.city,
    state: session.state,
    site: session.site,
    programLocation: session.programLocation,
    start: session.start,
    end: session.end,
    cohort: "Airtable session",
    profile: "community",
    owner: "sam",
    launch: session.end || session.start,
    atRisk: false,
    note: "",
    docs: [],
    actual: {},
    activity: [],

    tasks: session.tasks.map(function(task) {
      return {
        id: task.id,
        title: task.title,
        stage: "Intake",
        who: "sam",

        assignedRoles: task.assignedRoles,
        assignedRoleIds: task.assignedRoleIds,
        defaultAssignedRoleIds:
          task.defaultAssignedRoleIds,
        useCustomAssignee: task.useCustomAssignee,

        due: task.due,
        originalDue: task.originalDue,
        customDue: task.customDue,
        completedDate: task.completedDate,

        pri: task.priority,
        status: task.status,
        done: task.done,
        started: task.status === "In Progress",
        blocked: task.status === "Blocked",

        note: task.notes,
        documentLinks: task.documentLinks || [],
        doc: null,
        comments: []
      };
    })
  });
}

/* ---------- Map Airtable records ---------- */

function mapAirtableData(data) {

  const stepsById = new Map(
    data.Steps.map(record => [
      record.id,
      record.fields
    ])
  );

  const rolesById = new Map(
    data.Roles.map(record => [
      record.id,
      record.fields["Role Name"]
    ])
  );

  const sitesById = new Map(
    (data.Site || []).map(record => [
      record.id,
      record.fields
    ])
  );

  const regionsById = new Map(
    (data.Region || []).map(record => [
      record.id,
      record.fields
    ])
  );

  /* ---------- Map Work records ---------- */

  const workTasks = data.Work.map(record => {
    const fields = record.fields;

    const step = stepsById.get(
      fields.Steps?.[0]
    );

    const assignedRoleIds =
      getEffectiveAssignedRoleIds(fields);

    const status = getAirtableTaskStatus(fields);

    return {
      id: record.id,

      title: step?.["Short Description"] ||
        "Untitled task",

      due: normalizeAirtableDate(
        fields["Custom Due Date"] ||
        fields["Effective Due Date"] ||
        fields["Due Date"]
      ),

      originalDue: normalizeAirtableDate(
        fields["Due Date"]
      ),

      customDue: normalizeAirtableDate(
        fields["Custom Due Date"]
      ),

      completedDate: normalizeAirtableDate(
        fields["Completed Date"]
      ),

      priority: fields.Priority || "",

      status: status,
      done: status === "Complete",

      notes: fields.Notes || "",

      documentLinks: parseDocumentLinks(
        fields["Document Links"]
      ),

      assignedRoleIds: assignedRoleIds,

      assignedRoles: assignedRoleIds.map(
        id => rolesById.get(id) || "Unknown role"
      ),

      defaultAssignedRoleIds:
        fields.Assignee || [],

      useCustomAssignee:
        Boolean(fields["Use Custom Assignee"]),

      sessionIds: fields.Session || []
    };
  });

  /* ---------- Map Sessions, Sites, and Regions ---------- */

  const sessions = data.Session.map(session => {

    const site = sitesById.get(
      session.fields.Site?.[0]
    );

    const region = regionsById.get(
      site?.Region?.[0]
    );

    const sessionTasks = workTasks.filter(task =>
      task.sessionIds.includes(session.id)
    );

    return {
      id: session.id,

      name: buildAirtableProjectName(
        session.fields,
        site,
        region
      ),

      programType:
        session.fields["Program Type"] || "",

      templateId:
        session.fields.Template?.[0] || null,

      region: region?.Name || "",
      city: region?.City || "",
      state: region?.State || "",
      site: site?.["Program Name"] || "",

      programLocation:
        site?.["Program Location"] || "",

      tasks: sessionTasks,

      start: normalizeAirtableDate(
        session.fields["Start Date"]
      ),

      end: normalizeAirtableDate(
        session.fields["End Date"]
      )
    };
  });

  return {
    workTasks,
    sessions,
    rolesById
  };
}

/* ---------- Airtable task write-back ---------- */

let airtableRolesById = new Map();

const pendingTaskUpdates = new Set();

async function updateAirtableTask(taskId, updates) {
  if (!googleCredential) {
    throw new Error("Sign-in required.");
  }

  const response = await fetch(
    "/.netlify/functions/updateTask",
    {
      method: "PATCH",
      headers: {
        Authorization: "Bearer " + googleCredential,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        taskId: taskId,
        updates: updates
      })
    }
  );

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(
      data.error || "Unable to save task changes."
    );
  }

  return data.task;
}

/* ---------- Apply confirmed saved task values ---------- */

function applySavedTask(savedTask) {
  const fields = savedTask.fields;

  // Keep the cached Airtable record synchronized.
  const cachedRecord = airtableCatalog?.Work?.find(
    record => record.id === savedTask.id
  );

  if (cachedRecord) {
    Object.assign(cachedRecord.fields, fields);
  }

  // Update every occurrence of this task.
  allTasks().forEach(function(x) {
    const t = x.t;

    if (t.id !== savedTask.id) return;

    t.completedDate = normalizeAirtableDate(
      fields["Completed Date"]
    );

    t.status = getAirtableTaskStatus(fields);

    t.done = t.status === "Complete";
    t.started = t.status === "In Progress";
    t.blocked = t.status === "Blocked";

    t.originalDue = normalizeAirtableDate(
      fields["Due Date"]
    );

    t.customDue = normalizeAirtableDate(
      fields["Custom Due Date"]
    );

    t.due = normalizeAirtableDate(
      fields["Custom Due Date"] ||
      fields["Effective Due Date"] ||
      fields["Due Date"]
    );

    t.pri = fields.Priority || "";

    if ("Document Links" in fields) {
        t.documentLinks = parseDocumentLinks(
          fields["Document Links"]
        );
      }

    t.assignedRoleIds =
      getEffectiveAssignedRoleIds(fields);

    t.assignedRoles = t.assignedRoleIds.map(
      id => airtableRolesById.get(id) ||
        "Unknown role"
    );

    t.defaultAssignedRoleIds =
      fields.Assignee || [];

    t.useCustomAssignee =
      Boolean(fields["Use Custom Assignee"]);
  });

  state.lastSync = new Date().toLocaleString();
}

/* ---------- Persist task updates ---------- */

async function persistTaskUpdate(taskId, updates) {
  if (pendingTaskUpdates.has(taskId)) {
    throw new Error("This task is already being saved.");
  }

  pendingTaskUpdates.add(taskId);

  try {
    const savedTask = await updateAirtableTask(
      taskId,
      updates
    );

    applySavedTask(savedTask);

    return savedTask;

  } finally {
    pendingTaskUpdates.delete(taskId);
  }
}

/* ---------- Automatic project naming ---------- */

function buildAirtableProjectName(
  sessionFields,
  site,
  region
) {
  const programType =
    sessionFields["Program Type"] || "";

  // Preserve original names for existing sessions
  // that do not yet have a program type.
  if (!programType) {
    return sessionFields["Session Name"] ||
      "Unnamed Project";
  }

  const type = programType.includes("(SSS)")
    ? "SSS"
    : programType.includes("(LTS)")
      ? "LTS"
      : programType;

  const siteName =
    site?.["Program Name"] || "";

  const location = [
    region?.City,
    region?.State
  ].filter(Boolean).join(", ");

  const startDate = normalizeAirtableDate(
    sessionFields["Start Date"]
  );

  const dateLabel = startDate
    ? fmtYr(d(startDate))
    : "";

  return [
    type,
    siteName,
    location,
    dateLabel
  ].filter(Boolean).join(" — ");
}
