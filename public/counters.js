const counters = document.querySelector("[data-count-template]");
const official = document.querySelector("[data-official-template]");
const spots = document.querySelector(".spots");

async function updateCounters() {
  try {
    const response = await fetch("/stats.json", { cache: "no-store" });
    if (!response.ok) return;
    const stats = await response.json();
    counters.textContent = counters.dataset.countTemplate
      .replace("{cooks}", stats.realCooks).replace("{plans}", stats.plansCreated).replace("{steps}", stats.stepsTexted);
    official.textContent = stats.official ? official.dataset.officialTemplate.replace("{count}", stats.official.real_users) : "";
    spots.hidden = !stats.spotsAlmostGone;
  } catch {
    // Keep the last rendered counts while the service reconnects.
  }
}

if (counters && official && spots) {
  void updateCounters();
  setInterval(updateCounters, 30000);
}
