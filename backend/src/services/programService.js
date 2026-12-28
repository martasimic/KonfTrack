const prisma = require("../config/prisma");

// "20. 05. 2027. 09:00 – 10:30 CEST" u zoni konferencije
function formatTermin(pocetak, kraj, zona) {
  if (!pocetak) return "—";
  const z = zona || "Europe/Zagreb";

  const datum = new Intl.DateTimeFormat("hr-HR", {
    timeZone: z,
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(pocetak);

  if (!kraj) return datum + " (" + z + ")";

  const vrijemeKraja = new Intl.DateTimeFormat("hr-HR", {
    timeZone: z,
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(kraj);

  return datum + " – " + vrijemeKraja;
}

// Sekcije samo onih konferencija čiji je program objavljen
async function dohvatiProgram() {
  const sekcije = await prisma.sections.findMany({
    where: { conferences: { program_published: true } },
    include: {
      conferences: { select: { name: true, time_zone: true } },
      users: { select: { first_name: true, last_name: true } },
    },
    orderBy: [{ conference_id: "asc" }, { start_time: "asc" }],
  });

  return sekcije.map((s) => ({
    naziv: s.conferences.name + ": " + (s.topic || "Bez teme"),
    dvorana: s.room || "—",
    termin: formatTermin(s.start_time, s.end_time, s.conferences.time_zone),
    predsjedavajuci: s.users ? s.users.first_name + " " + s.users.last_name : "—",
  }));
}

module.exports = { dohvatiProgram };