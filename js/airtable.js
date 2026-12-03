"use strict";

/* ---------- Airtable integration ---------- */

async function loadAirtableData() {
  try {
    const response = await fetch("/.netlify/functions/getWork");

    if (!response.ok) {
      throw new Error("Airtable request failed");
    }

    const data = await response.json();

    console.log("Airtable connection successful!");
    console.log("Work records:", data.Work?.length);
    console.log("Steps records:", data.Steps?.length);
    console.log("Session records:", data.Session?.length);
    console.log("Site records:", data.Site?.length);
    console.log("Region records:", data.Region?.length);
    console.log("Roles records:", data.Roles?.length);

    return data;
  } catch (error) {
    console.error("Unable to load Airtable data:", error.message);
    return null;
  }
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
    launch: session.end || session.start || "2026-12-01",
    atRisk: false,
    note: "Live session and task data from Airtable. Profile, owner, and stages are demo placeholders.",
    docs: [],
    actual: {},
    activity: [],
    tasks: session.tasks.map(function(task) {
      return {
        id: task.id,
        title: task.title,
        stage: "Intake",
        who: "sam",
        assignedRoles: task.assignedRoles || [],
        due: task.due,
        pri: "Medium",
        done: task.done,
        started: false,
        blocked: false,
        note: "Assigned roles: " + task.assignedRoles.join(", "),
        doc: null,
        comments: []
      };
    })
  });
}

/* ---------- Map Airtable records ---------- */

function mapAirtableData(data) {

  // Create lookup maps for linked Airtable records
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

  /* ---------- Map work records to tasks ---------- */

  const workTasks = data.Work.map(record => {
    const fields = record.fields;
    const step = stepsById.get(fields.Steps?.[0]);

    return {
      id: record.id,
      title: step?.["Short Description"] || "Untitled task",
      due: fields["Due Date"]
        ? new Intl.DateTimeFormat("en-CA", {
            timeZone: "America/Los_Angeles",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
          }).format(new Date(fields["Due Date"] + "T00:00:00Z"))
        : null,
      status: fields.Status || "Not Complete",
      done: (fields.Status || "").trim().toLowerCase() === "complete",
      assignedRoles: (fields.Assignee || []).map(
        id => rolesById.get(id) || "Unknown role"
      )
    };
  });

  console.log("Mapped Airtable tasks:", workTasks.length);

  /* ---------- Map sessions, sites, and regions ---------- */

  const sessions = data.Session.map(session => {

    // Retrieve the site associated with this session
    const site = sitesById.get(
      session.fields.Site?.[0]
    );

    // Retrieve the region associated with this site
    const region = regionsById.get(
      site?.Region?.[0]
    );

    // Retrieve tasks associated with this session
    const sessionTasks = workTasks.filter(task =>
      data.Work.some(record =>
        record.id === task.id &&
        (record.fields.Session || []).includes(session.id)
      )
    );

    return {
      id: session.id,
      name: session.fields["Session Name"],

      // Geographic and site information
      region: region?.Name || "",
      city: region?.City || "",
      state: region?.State || "",
      site: site?.["Program Name"] || "",
      programLocation: site?.["Program Location"] || "",

      // Session tasks and dates
      tasks: sessionTasks,
      start: session.fields["Start Date"] || null,
      end: session.fields["End Date"]
        ? new Intl.DateTimeFormat("en-CA", {
            timeZone: "America/Los_Angeles",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
          }).format(new Date(session.fields["End Date"] + "T00:00:00Z"))
        : null
    };
  });

  console.log("Mapped sessions:", sessions);

  return { workTasks, sessions };
}