"use strict";

/* ---------- Shared filtering functions ---------- */

// Get unique, non-empty values for a filter
function getFilterOptions(items, field) {
  return [...new Set(
    items.map(item => item[field]).filter(Boolean)
  )].sort((a, b) => a.localeCompare(b));
}

// Check whether an item matches the selected filters
function matchesFilters(item, filters) {
  return Object.entries(filters).every(([field, value]) => {
    return value === "All" || item[field] === value;
  });
}

// Generate a filter dropdown
function renderFilterSelect(id, label, options, selected) {
  let h = '<select class="select" id="' + esc(id) +
    '" aria-label="Filter by ' + esc(label) + '">';

  h += '<option value="All">All ' + esc(label) + '</option>';

  options.forEach(function(option) {
    h += '<option value="' + esc(option) + '"' +
      (selected === option ? ' selected' : '') +
      '>' + esc(option) + '</option>';
  });

  h += '</select>';

  return h;
}