"use strict";

/* ---------- Document permissions ---------- */

function canManageTaskDocuments(t) {
  return (
    authenticatedUser?.permission === "Admin" ||
    (
      authenticatedUser?.permission === "Contributor" &&
      isAssignedToMe(t)
    )
  );
}

/* ---------- Document section ---------- */

function renderTaskDocuments(t) {
  const links = t.documentLinks || [];
  const canManage = canManageTaskDocuments(t);

  return `
    <div class="task-documents">

      <div class="task-documents-heading">
        <h3>Related Documents</h3>

        ${canManage ? `
          <button type="button"
            class="btn btn-ghost btn-sm"
            data-doc-add>
            ${icon("plus", 14)} Add Link
          </button>
        ` : ""}
      </div>

      <div class="task-document-list">

        ${links.length ? links.map((link, i) => `
          <div class="task-document-row">

            <a class="task-document-link"
              href="${esc(link.url)}"
              target="_blank"
              rel="noopener noreferrer">

              <svg width="18" height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <path d="M14 2v6h6"/>
                <path d="M8 13h8M8 17h8"/>
              </svg>

              <span>${esc(link.name)}</span>
              <span class="task-document-external">↗</span>

            </a>

            ${canManage ? `
              <button type="button"
                class="link-btn"
                data-doc-edit="${i}">
                Edit
              </button>

              <button type="button"
                class="link-btn task-document-remove"
                data-doc-remove="${i}">
                Remove
              </button>
            ` : ""}

          </div>
        `).join("") : `
          <p class="task-documents-empty">
            No documents linked yet.
          </p>
        `}

      </div>

      <div class="task-document-editor" hidden></div>

      <p class="task-document-error"
        role="alert"></p>

      <p class="task-document-hint">
        Document access is managed through Google Drive.
      </p>

    </div>
  `;
}

/* ---------- Document interactions ---------- */

function bindTaskDocuments(dialog, t) {
  const container = dialog.querySelector(
    "#taskDocumentsSection"
  );

  if (!container) return;

  let saving = false;

  function showEditor(index = null) {
    const links = t.documentLinks || [];
    const existing = index === null ? null : links[index];

    const editor = container.querySelector(
      ".task-document-editor"
    );

    editor.hidden = false;

    editor.innerHTML = `
      <label for="taskDocumentName">
        Document name
      </label>

      <input type="text"
        id="taskDocumentName"
        maxlength="150"
        placeholder="e.g. Marketing Guidelines"
        value="${esc(existing?.name || "")}">

      <label for="taskDocumentUrl">
        Google Drive URL
      </label>

      <input type="url"
        id="taskDocumentUrl"
        maxlength="2048"
        placeholder="https://drive.google.com/..."
        value="${esc(existing?.url || "")}">

      <div class="task-document-editor-actions">

        <button type="button"
          class="btn btn-ghost btn-sm"
          data-doc-cancel>
          Cancel
        </button>

        <button type="button"
          class="btn btn-teal btn-sm"
          data-doc-save="${index === null ? "new" : index}">
          Save Link
        </button>

      </div>
    `;

    editor.querySelector("#taskDocumentName").focus();
  }

  async function saveLinks(links) {
    if (saving || !canManageTaskDocuments(t)) return;

    saving = true;

    const errorBox = container.querySelector(
      ".task-document-error"
    );

    errorBox.textContent = "";

    const buttons = container.querySelectorAll("button");

    buttons.forEach(button => button.disabled = true);

    try {
      await persistTaskUpdate(t.id, {
        documentLinks: links
      });

      container.innerHTML = renderTaskDocuments(t);

    } catch (error) {
      errorBox.textContent = error.message;

    } finally {
      saving = false;

      container.querySelectorAll("button").forEach(
        button => button.disabled = false
      );
    }
  }

  container.addEventListener("click", async event => {
    const button = event.target.closest("button");

    if (!button || saving || !canManageTaskDocuments(t)) {
      return;
    }

    const links = [...(t.documentLinks || [])];

    if (button.hasAttribute("data-doc-add")) {
      showEditor();
      return;
    }

    if (button.hasAttribute("data-doc-edit")) {
      showEditor(Number(button.dataset.docEdit));
      return;
    }

    if (button.hasAttribute("data-doc-cancel")) {
      container.querySelector(
        ".task-document-editor"
      ).hidden = true;

      return;
    }

    if (button.hasAttribute("data-doc-remove")) {
      const index = Number(button.dataset.docRemove);

      if (!links[index]) return;

      if (!window.confirm(
        `Remove "${links[index].name}" from this task?`
      )) return;

      links.splice(index, 1);

      await saveLinks(links);
      return;
    }

    if (button.hasAttribute("data-doc-save")) {
      const name = container.querySelector(
        "#taskDocumentName"
      ).value.trim();

      const url = container.querySelector(
        "#taskDocumentUrl"
      ).value.trim();

      const errorBox = container.querySelector(
        ".task-document-error"
      );

      if (!name || !url) {
        errorBox.textContent =
          "Enter a document name and URL.";
        return;
      }

      const link = { name, url };

      if (button.dataset.docSave === "new") {
        links.push(link);
      } else {
        const index = Number(button.dataset.docSave);

        if (!links[index]) return;

        links[index] = link;
      }

      await saveLinks(links);
    }
  });
}