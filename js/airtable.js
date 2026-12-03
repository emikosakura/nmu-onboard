
"use strict";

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

  return data;
}

/* ---------- Calendar date normalization ---------- */

function normalizeAirtableDate(value) {
  if (typeof value !== "string") {
    return null;
  }

  const match = value.match(/^\d{4}-\d{2}-\d{2}(?=$|T)/);

  return match ? match[0] : null;
}

/* ---------- Convert Airtable session to project ---------- */

function airtableSessionToProject(session) {
  return P({
    id: session.id,
    name: session.name || "Unnamed Session",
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

    tasks: session.tasks.map(function (task) {
      return {
        id: task.id,
        title: task.title,
        stage: "Intake",
        who: "sam",

        assignedRoles: task.assignedRoles,
        assignedRoleIds: task.assignedRoleIds,

        due: task.due,
        originalDue: task.originalDue,
        customDue: task.customDue,
        completedDate: task.completedDate,

        pri: task.priority,
        done: task.done,
        started: false,
        blocked: false,

        note: task.notes,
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
    const step = stepsById.get(fields.Steps?.[0]);

    const assignedRoleIds = fields.Assignee || [];

    return {
      id: record.id,

      title: step?.["Short Description"] ||
        "Untitled task",

      due: normalizeAirtableDate(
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

      status: fields.Status || "Not Complete",

      done: (fields.Status || "")
        .trim()
        .toLowerCase() === "complete",

      notes: fields.Notes || "",

      assignedRoleIds: assignedRoleIds,

      assignedRoles: assignedRoleIds.map(
        id => rolesById.get(id) || "Unknown role"
      ),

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
      name: session.fields["Session Name"],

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
