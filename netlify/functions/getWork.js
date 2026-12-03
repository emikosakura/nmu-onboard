
"use strict";

const { authenticate } = require("../lib/auth");

const AIRTABLE_API_URL = "https://api.airtable.com/v0";

exports.handler = async function (event) {
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };

  if (event.httpMethod !== "GET") {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({
        error: "Method not allowed."
      })
    };
  }

  try {
    // Verify the user's identity and Airtable permissions
    const authorization =
      event.headers.authorization ||
      event.headers.Authorization ||
      "";

    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : null;

    await authenticate(token);

    const {
      AIRTABLE_TOKEN,
      AIRTABLE_BASE_ID
    } = process.env;

    // Retrieve all records, including paginated results
    async function fetchTable(tableName) {
      const records = [];
      let offset;

      do {
        const url = new URL(
          `${AIRTABLE_API_URL}/${AIRTABLE_BASE_ID}/${encodeURIComponent(tableName)}`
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
          throw new Error(
            `Failed to fetch ${tableName} (HTTP ${response.status})`
          );
        }

        const data = await response.json();

        records.push(...data.records);
        offset = data.offset;

      } while (offset);

      return records;
    }

    const tableNames = [
      "Work",
      "Steps",
      "Session",
      "Site",
      "Region",
      "Roles",
      "Template List"
    ];

    const results = await Promise.all(
      tableNames.map(tableName => fetchTable(tableName))
    );

    const data = Object.fromEntries(
      tableNames.map((tableName, index) => [
        tableName,
        results[index]
      ])
    );

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(data)
    };

  } catch (error) {
    console.error("getWork failed:", error.message);

    return {
      statusCode: error.statusCode || 500,
      headers,
      body: JSON.stringify({
        error: error.statusCode
          ? error.message
          : "Unable to retrieve Airtable data."
      })
    };
  }
};
