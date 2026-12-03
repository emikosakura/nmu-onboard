
"use strict";

const { authenticate } = require("../lib/auth");

const API = "https://api.airtable.com/v0";

function projectError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function validRecordId(id) {
  return typeof id === "string" &&
    /^rec[a-zA-Z0-9]{14}$/.test(id);
}

function validDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) return false;

  const date = new Date(value + "T00:00:00Z");

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

exports.handler = async function(event) {
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };

  function respond(statusCode, body) {
    return {
      statusCode,
      headers,
      body: JSON.stringify(body)
    };
  }

  if (event.httpMethod !== "POST") {
    return respond(405, {
      success: false,
      error: "Method not allowed."
    });
  }

  const {
    AIRTABLE_TOKEN,
    AIRTABLE_BASE_ID
  } = process.env;

  async function airtable(
    table,
    method = "GET",
    path = "",
    body
  ) {
    const url =
      `${API}/${AIRTABLE_BASE_ID}/` +
      encodeURIComponent(table) + path;

    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${AIRTABLE_TOKEN}`,
        "Content-Type": "application/json"
      },
      ...(body ? {
        body: JSON.stringify(body)
      } : {})
    });

    if (!response.ok) {
      console.error(
        "Airtable project request failed:",
        table,
        response.status,
        await response.text()
      );

      throw projectError(
        `Unable to process ${table} records.`,
        502
      );
    }

    return response.json();
  }

  async function fetchTable(table) {
    const records = [];
    let offset;

    do {
      const result = await airtable(
        table,
        "GET",
        offset
          ? "?offset=" + encodeURIComponent(offset)
          : ""
      );

      records.push(...result.records);
      offset = result.offset;

    } while (offset);

    return records;
  }

  let createdSessionId = null;
  const createdWorkIds = [];

  try {
    // Verify user permissions on the server.
    const authorization =
      event.headers.authorization ||
      event.headers.Authorization ||
      "";

    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : null;

    const user = await authenticate(token);

    if (user.permission !== "Admin") {
      throw projectError(
        "Only Admins can create projects.",
        403
      );
    }

    // Parse request.
    let body;

    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      throw projectError("Invalid request body.", 400);
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      throw projectError("Invalid request body.", 400);
    }

    const {
      siteId,
      newSite,
      templateId,
      programType,
      startDate,
      duration
    } = body;

    // Validate existing or new site information.
    if (newSite) {
      if (
        typeof newSite.name !== "string" ||
        !newSite.name.trim() ||
        typeof newSite.city !== "string" ||
        !newSite.city.trim() ||
        typeof newSite.state !== "string" ||
        !/^[A-Za-z]{2}$/.test(newSite.state.trim())
      ) {
        throw projectError(
          "Enter a valid site name, city, and two-letter state abbreviation.",
          400
        );
      }
    } else if (!validRecordId(siteId)) {
      throw projectError(
        "Select a valid site.",
        400
      );
    }

    if (!validRecordId(templateId)) {
      throw projectError(
        "Select a valid template.",
        400
      );
    }

    const programTypes = [
      "Swim Safely Series (SSS)",
      "Learn to Swim (LTS)"
    ];

    if (!programTypes.includes(programType)) {
      throw projectError(
        "Invalid program type.",
        400
      );
    }

    if (!validDate(startDate)) {
      throw projectError(
        "Invalid start date.",
        400
      );
    }

    if (
      !Number.isInteger(duration) ||
      duration < 1 ||
      duration > 365
    ) {
      throw projectError(
        "Duration must be between 1 and 365 days.",
        400
      );
    }

    // Retrieve and validate the selected template.
    const template = await airtable(
      "Template List",
      "GET",
      "/" + templateId
    );

    if (template.fields.Status !== "Active") {
      throw projectError(
        "This template is not active.",
        400
      );
    }

    const stepIds = [
      ...new Set(template.fields.Steps || [])
    ];

    if (!stepIds.length) {
      throw projectError(
        "This template does not contain any tasks.",
        400
      );
    }

    // Retrieve template steps before creating records.
    const allSteps = await fetchTable("Steps");

    const stepsById = new Map(
      allSteps.map(record => [record.id, record])
    );

    const steps = stepIds.map(
      id => stepsById.get(id)
    );

    if (steps.some(step => !step)) {
      throw projectError(
        "One or more template steps could not be found.",
        400
      );
    }

    // Resolve an existing site or create a new one.
    let site;

    if (newSite) {
      const siteName = newSite.name.trim();
      const city = newSite.city.trim();
      const state = newSite.state.trim().toUpperCase();

      const regionName = `${city} ${state}`;

      const regions = await fetchTable("Region");

      let region = regions.find(record =>
        (record.fields.Name || "")
          .trim()
          .toLowerCase() === regionName.toLowerCase()
      );

      // Reuse an existing region whenever possible.
      if (!region) {
        region = await airtable(
          "Region",
          "POST",
          "",
          {
            fields: {
              "Name": regionName
            }
          }
        );
      }

      const sites = await fetchTable("Site");

      // Avoid duplicate sites within the same region.
      site = sites.find(record =>
        (record.fields["Program Name"] || "")
          .trim()
          .toLowerCase() === siteName.toLowerCase() &&
        (record.fields.Region || []).includes(region.id)
      );

      if (!site) {
        site = await airtable(
          "Site",
          "POST",
          "",
          {
            fields: {
              "Program Name": siteName,
              "Region": [region.id]
            }
          }
        );
      }

    } else {
      site = await airtable(
        "Site",
        "GET",
        "/" + siteId
      );
    }

    // Check for an existing matching session.
    const sessions = await fetchTable("Session");

    const duplicate = sessions.some(record => {
      const fields = record.fields;

      return (
        (fields.Site || []).includes(site.id) &&
        String(fields["Start Date"] || "")
          .slice(0, 10) === startDate &&
        fields["Program Type"] === programType
      );
    });

    if (duplicate) {
      throw projectError(
        "A matching project already exists.",
        409
      );
    }

    // Create the Session.
    // Airtable calculates Session Name and End Date.
    const session = await airtable(
      "Session",
      "POST",
      "",
      {
        fields: {
          "Site": [site.id],
          "Template": [template.id],
          "Program Type": programType,
          "Start Date": startDate,
          "Duration (Days)": duration
        }
      }
    );

    createdSessionId = session.id;

    // Generate one Work record per template step.
    const workRecords = steps.map(step => ({
        fields: {
          "Session": [createdSessionId],
          "Steps": [step.id],
          "Status": "Not Started"
        }
      }));

    // Create Work records in batches of 10.
    for (
      let i = 0;
      i < workRecords.length;
      i += 10
    ) {
      const batch = workRecords.slice(i, i + 10);

      const result = await airtable(
        "Work",
        "POST",
        "",
        { records: batch }
      );

      createdWorkIds.push(
        ...result.records.map(record => record.id)
      );

      // Reduce the risk of Airtable rate limiting.
      await new Promise(
        resolve => setTimeout(resolve, 250)
      );
    }

    return respond(200, {
      success: true,
      projectId: createdSessionId,
      siteId: site.id,
      taskCount: createdWorkIds.length
    });

  } catch (error) {
    console.error(
      "createProject failed:",
      error.message
    );

    // Attempt to remove partially created records.
    let cleanupFailed = false;

    if (createdSessionId) {
      try {
        const work = await fetchTable("Work");

        const ids = [...new Set([
          ...createdWorkIds,
          ...work.filter(record =>
            (record.fields.Session || [])
              .includes(createdSessionId)
          ).map(record => record.id)
        ])];

        for (let i = 0; i < ids.length; i += 10) {
          const params = new URLSearchParams();

          ids.slice(i, i + 10).forEach(id => {
            params.append("records[]", id);
          });

          await airtable(
            "Work",
            "DELETE",
            "?" + params.toString()
          );

          await new Promise(
            resolve => setTimeout(resolve, 250)
          );
        }

        await airtable(
          "Session",
          "DELETE",
          "/" + createdSessionId
        );

      } catch (cleanupError) {
        cleanupFailed = true;

        console.error(
          "Project cleanup failed:",
          createdSessionId,
          cleanupError.message
        );
      }
    }

    return respond(
      error.statusCode || 500,
      {
        success: false,
        error: cleanupFailed
          ? "Project creation failed. Partial records may exist. Check Airtable before retrying."
          : error.statusCode
            ? error.message
            : "Unable to create project."
      }
    );
  }
};
