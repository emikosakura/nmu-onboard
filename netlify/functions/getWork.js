
const AIRTABLE_API_URL = "https://api.airtable.com/v0";

exports.handler = async function () {
  const { AIRTABLE_TOKEN, AIRTABLE_BASE_ID } = process.env;

  if (!AIRTABLE_TOKEN || !AIRTABLE_BASE_ID) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: "Missing Airtable environment variables",
      }),
    };
  }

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
          Authorization: `Bearer ${AIRTABLE_TOKEN}`,
        },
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

  try {
    const tableNames = ["Work", "Steps", "Session", "Site", "Region", "Roles", "Template List"];

    const results = await Promise.all(
      tableNames.map((tableName) => fetchTable(tableName))
    );

    const data = Object.fromEntries(
      tableNames.map((tableName, index) => [
        tableName,
        results[index],
      ])
    );

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
      body: JSON.stringify(data),
    };
  } catch (error) {
    console.error("Airtable fetch failed:", error.message);

    return {
      statusCode: 500,
      body: JSON.stringify({
        error: "Unable to retrieve Airtable data",
      }),
    };
  }
};
