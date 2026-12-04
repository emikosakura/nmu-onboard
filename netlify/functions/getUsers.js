"use strict";

const { authenticate } = require("../lib/auth");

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

  if (event.httpMethod !== "GET") {
    return respond(405, { error: "Method not allowed." });
  }

  try {
    const authorization =
      event.headers.authorization ||
      event.headers.Authorization || "";

    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : null;

    const user = await authenticate(token);

    if (user.permission !== "Admin") {
      return respond(403, {
        error: "Administrator access required."
      });
    }

    const {
      AIRTABLE_TOKEN,
      AIRTABLE_BASE_ID
    } = process.env;

    const users = [];
    let offset;

    do {
      const url = new URL(
        `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/Users`
      );

      if (offset) {
        url.searchParams.set("offset", offset);
      }

      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${AIRTABLE_TOKEN}`
        }
      });

      if (!response.ok) {
        throw new Error("Unable to retrieve users.");
      }

      const data = await response.json();

      users.push(...data.records.map(record => ({
        id: record.id,
        email: record.fields["Email Address"] || "",
        firstName: record.fields["First Name"] || "",
        lastName: record.fields["Last Name"] || "",
        permission: record.fields.Rights || "",
        status: record.fields.Status || "",
        roleIds: record.fields.Roles || [],
        created: record.fields.Created || null
      })));

      offset = data.offset;

    } while (offset);

    return respond(200, {
      success: true,
      users
    });

  } catch (error) {
    console.error("getUsers:", error.message);

    return respond(error.statusCode || 500, {
      error: error.statusCode
        ? error.message
        : "Unable to retrieve users."
    });
  }
};