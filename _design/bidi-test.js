// Text direction test page (design draft, SITE_DESIGN.md \u00A76 rule 4).
// Names keep what was typed, but direction-control characters are removed for display,
// and the page says so. User text is always inserted with textContent, never as HTML.

// U+202A-U+202E (embeddings and overrides), U+2066-U+2069 (isolates), U+200E/U+200F (marks).
const BIDI_CONTROLS = /[\u202A-\u202E\u2066-\u2069\u200E\u200F]/g;

function displayName(typed) {
  const shown = typed.replace(BIDI_CONTROLS, "");
  return { shown, hadControls: shown !== typed };
}

// A made-up name with a right-to-left override before "gnp.exe".
const typed = "Eve\u202Egnp.exe";

document.getElementById("raw-name").textContent = typed;
const { shown, hadControls } = displayName(typed);
document.getElementById("safe-name").textContent = shown;
document.getElementById("name-warning").hidden = !hadControls;

// The Pause button toggles its pressed state, to check its look. It does nothing else here.
for (const button of document.querySelectorAll(".button.pause")) {
  button.addEventListener("click", () => {
    const pressed = button.getAttribute("aria-pressed") === "true";
    button.setAttribute("aria-pressed", String(!pressed));
    button.textContent = pressed ? "Pause Maya" : "Resume Maya";
  });
}
