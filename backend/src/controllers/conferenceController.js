const prisma = require("../config/prisma");

//Teme su u bazi spremljene kao jedan tekst pa ih rastavlja u listu
function razdvojiTeme(topics) {
  return (topics || "")
    .split(/[,;\n]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

// Samo podaci koji smiju biti javni (nikad predsjednikova e-pošta, uloge i sl.)
function javniOblik(k) {
  return {
    id: k.id,
    name: k.name,
    location: k.location,
    startDate: k.start_date,
    endDate: k.end_date,
    topics: razdvojiTeme(k.topics),
    submissionDeadline: k.submission_deadline,
    reviewDeadline: k.review_deadline,
    notificationDeadline: k.notification_deadline,
    finalDeadline: k.final_deadline,
    maxPages: k.max_pages,
    timeZone: k.time_zone,
    programPublished: k.program_published,
  };
}

// GET /api/conferences
// objavljene konferencije kojima rok za predaju još nije istekao
exports.getOpenConferences = async (req, res) => {
  try {
    const konferencije = await prisma.conferences.findMany({
      where: {
        published: true,
        OR: [{ submission_deadline: null }, { submission_deadline: { gt: new Date() } }],
      },
      orderBy: { id: "asc" },
    });

    res.json(
      konferencije.map((k) => ({
        id: k.id,
        name: k.name,
        location: k.location,
        startDate: k.start_date,
        endDate: k.end_date,
        topics: razdvojiTeme(k.topics),
        submissionDeadline: k.submission_deadline,
        maxPages: k.max_pages,
        timeZone: k.time_zone,
      })),
    );
  } catch (error) {
    console.error("Greška pri dohvatu konferencija:", error);
    res.status(500).json({ error: "Greška pri dohvatu konferencija." });
  }
};

// GET /api/conferences/public  (javno, bez prijave)
exports.getPublicConferences = async (req, res) => {
  try {
    const konferencije = await prisma.conferences.findMany({
      where: { published: true },
      orderBy: { start_date: "asc" },
    });
    res.json(konferencije.map(javniOblik));
  } catch (error) {
    console.error("Greška pri dohvatu javnih konferencija:", error);
    res.status(500).json({ error: "Greška pri dohvatu konferencija." });
  }
};

// GET /api/conferences/public/:id  (javno, bez prijave)
exports.getPublicConference = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Neispravan ID konferencije." });
    }
    const k = await prisma.conferences.findFirst({ where: { id, published: true } });
    if (!k) return res.status(404).json({ error: "Konferencija nije pronađena." });
    res.json(javniOblik(k));
  } catch (error) {
    console.error("Greška pri dohvatu konferencije:", error);
    res.status(500).json({ error: "Greška pri dohvatu konferencije." });
  }
};

// PATCH /api/conferences/:conferenceId/publish  (predsjednik)   body: { "published": true | false }
exports.setPublished = async (req, res) => {
  try {
    if (typeof req.body.published !== "boolean") {
      return res.status(400).json({ error: "Polje 'published' mora biti true ili false." });
    }
    const k = await prisma.conferences.findUnique({ where: { id: req.conferenceId } });
    if (!k) return res.status(404).json({ error: "Konferencija nije pronađena." });
    if (req.body.published && k.status !== "approved") {
      return res.status(409).json({ error: "Konferenciju prvo mora odobriti administrator." });
    }
    const azurirana = await prisma.conferences.update({
      where: { id: req.conferenceId },
      data: { published: req.body.published },
    });
    res.json({ id: azurirana.id, published: azurirana.published });
  } catch (error) {
    console.error("Greška pri objavi konferencije:", error);
    res.status(500).json({ error: "Greška pri objavi konferencije." });
  }
};