// Mock-up only: Pause is instant with no confirmation; Resume asks once (SITE_DESIGN.md §5.2).
const pause = document.getElementById("pause");
const state = document.getElementById("maya-state");

pause.addEventListener("click", () => {
  const paused = pause.getAttribute("aria-pressed") === "true";
  if (paused && !window.confirm("Resume Maya? She will start answering people again.")) return;
  pause.setAttribute("aria-pressed", String(!paused));
  pause.textContent = paused ? "Pause Maya" : "Resume Maya";
  state.className = paused ? "pill running" : "pill paused";
  state.firstElementChild.textContent = paused ? "Maya: Running" : "Maya: Paused";
});
