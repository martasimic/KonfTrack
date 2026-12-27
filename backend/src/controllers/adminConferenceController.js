const prisma = require("../config/prisma");
const env = require("../config/env");
const { sendMail } = require("../services/mailService");

// Statusi konferencije: pending → approved | rejected (rejected se može vratiti u pending).
// Status "published" ne mijenja se ovdje (objava javne stranice nije dio odobravanja).
const PRIJELAZI = {
  pending: ["approved", "rejected"],
  rejected: ["pending"],
  approved: [],
  published: [],
};

function conferenceJson(c) {
  return {
    id: c.id,
    name: c.name,
    location: c.location,
    startDate: c.start_date,
    endDate: c.end_date,
    status: c.status,
    chair: c.users
      ? {
          id: c.users.id,
          firstName: c.users.first_name,
          lastName: c.users.last_name,
          email: c.users.email,
        }
      : null,
  };
}

function parseDate(value) {
  if (value === undefined || value === null || value === "") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

async function findTarget({ userId, email }) {
  if (userId) return prisma.users.findUnique({ where: { id: Number(userId) } });
  if (email)
    return prisma.users.findUnique({ where: { email: String(email).toLowerCase().trim() } });
  return null;
}

// GET /api/admin/conferences?status=pending
exports.list = async (req, res) => {
  try {
    const status = req.query.status ? String(req.query.status) : null;
    const conferences = await prisma.conferences.findMany({
      where: status ? { status } : {},
      include: { users: true },
      orderBy: { id: "desc" },
    });
    res.json(conferences.map(conferenceJson));
  } catch (error) {
    console.error("Greška pri dohvatu konferencija:", error);
    res.status(500).json({ error: "Greška pri dohvatu konferencija." });
  }
};

// POST /api/admin/conferences  { name, location?, startDate?, endDate? }
// Nova konferencija uvijek ulazi kao "pending" i tek je odobrenjem postaje vidljiva.
exports.create = async (req, res) => {
  try {
    const body = req.body || {};
    const name = String(body.name || "").trim();
    if (!name) return res.status(400).json({ error: "Naziv konferencije je obavezan." });
    if (name.length > 250)
      return res.status(400).json({ error: "Naziv je predug (najviše 250 znakova)." });

    const startDate = parseDate(body.startDate);
    const endDate = parseDate(body.endDate);
    if (startDate === undefined || endDate === undefined) {
      return res.status(400).json({ error: "Neispravan datum." });
    }
    if (startDate && endDate && endDate < startDate) {
      return res.status(400).json({ error: "Datum završetka ne može biti prije datuma početka." });
    }

    const created = await prisma.conferences.create({
      data: {
        name,
        location: body.location ? String(body.location).trim().slice(0, 250) : null,
        start_date: startDate,
        end_date: endDate,
        status: "pending",
      },
      include: { users: true },
    });
    res.status(201).json(conferenceJson(created));
  } catch (error) {
    console.error("Greška pri stvaranju konferencije:", error);
    res.status(500).json({ error: "Greška pri stvaranju konferencije." });
  }
};

// PUT /api/admin/conferences/:id/chair  { email | userId }
// Imenuje (ili mijenja) predsjednika. Predsjednik je uvijek samo jedan.
exports.setChair = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id))
      return res.status(400).json({ error: "Neispravan ID konferencije." });

    const conference = await prisma.conferences.findUnique({ where: { id } });
    if (!conference) return res.status(404).json({ error: "Konferencija nije pronađena." });

    const target = await findTarget(req.body || {});
    if (!target)
      return res.status(404).json({ error: "Korisnik s tom e-poštom nije registriran u sustavu." });
    if (target.is_active === false) {
      return res.status(400).json({ error: "Korisnički račun je deaktiviran." });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.conferences.update({
        where: { id },
        data: { chair_id: target.id },
        include: { users: true },
      });
      // prethodni predsjednik gubi ulogu na ovoj konferenciji
      await tx.conference_roles.deleteMany({
        where: { conference_id: id, role: "chair", user_id: { not: target.id } },
      });
      await tx.conference_roles.upsert({
        where: {
          user_id_conference_id_role: { user_id: target.id, conference_id: id, role: "chair" },
        },
        update: {},
        create: { user_id: target.id, conference_id: id, role: "chair", assigned_by: req.user.id },
      });
      return result;
    });

    if (conference.chair_id !== target.id) {
      await sendMail({
        to: target.email,
        subject: `Imenovani ste predsjednikom programskog odbora: ${conference.name}`,
        text:
          `Poštovani/a ${target.first_name},\n\n` +
          `administrator vas je imenovao predsjednikom programskog odbora konferencije "${conference.name}".\n` +
          `Konferencijom upravljate na: ${env.APP_URL}/ppo\n\nKonfTrack`,
      });
    }

    res.json(conferenceJson(updated));
  } catch (error) {
    console.error("Greška pri imenovanju predsjednika:", error);
    res.status(500).json({ error: "Greška pri imenovanju predsjednika." });
  }
};

// PATCH /api/admin/conferences/:id/status  { status: "approved" | "rejected" | "pending" }
exports.changeStatus = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const status = req.body && req.body.status;
    if (!Number.isInteger(id))
      return res.status(400).json({ error: "Neispravan ID konferencije." });
    if (!Object.keys(PRIJELAZI).includes(status))
      return res.status(400).json({ error: "Nepoznat status." });

    const conference = await prisma.conferences.findUnique({
      where: { id },
      include: { users: true },
    });
    if (!conference) return res.status(404).json({ error: "Konferencija nije pronađena." });

    const current = conference.status || "pending";
    if (!PRIJELAZI[current].includes(status)) {
      return res
        .status(409)
        .json({ error: `Promjena statusa iz "${current}" u "${status}" nije dopuštena.` });
    }
    // bez predsjednika odobrena konferencija nema tko upravlja
    if (status === "approved" && !conference.chair_id) {
      return res
        .status(400)
        .json({ error: "Prije odobrenja imenujte predsjednika programskog odbora." });
    }

    const updated = await prisma.conferences.update({
      where: { id },
      data: { status },
      include: { users: true },
    });

    if (status === "approved" && conference.users) {
      await sendMail({
        to: conference.users.email,
        subject: `Konferencija je odobrena: ${conference.name}`,
        text:
          `Poštovani/a ${conference.users.first_name},\n\n` +
          `konferencija "${conference.name}" je odobrena. Podatke i teme možete urediti na: ${env.APP_URL}/ppo\n\nKonfTrack`,
      });
    }

    res.json(conferenceJson(updated));
  } catch (error) {
    console.error("Greška pri promjeni statusa konferencije:", error);
    res.status(500).json({ error: "Greška pri promjeni statusa konferencije." });
  }
};
