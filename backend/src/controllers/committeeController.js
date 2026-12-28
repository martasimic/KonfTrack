const prisma = require("../config/prisma");

// Razlika najvišeg i najnižeg ocjene od koje se rad označava kao "neslaganje" (ljestvica −3…+3)
const PRAG_NESLAGANJA = 3;
const ODLUKE = ["accepted", "revision_needed", "rejected"];
const NE_MOZE_ODLUCITI = ["draft", "withdrawn", "final_submitted", "in_program"];
// GET /api/me/chaired-conferences – konferencije kojima korisnik upravlja (admin vidi sve)
exports.myChaired = async (req, res) => {
  try {
    const where = req.user.isAdmin
      ? {}
      : {
          OR: [
            { chair_id: req.user.id },
            { conference_roles: { some: { user_id: req.user.id, role: "chair" } } },
          ],
        };
    const conferences = await prisma.conferences.findMany({
      where,
            select: { id: true, name: true, published: true, status: true },
      orderBy: { id: "asc" },
    });
    res.json(conferences);
  } catch (error) {
    console.error("Greška pri dohvatu konferencija:", error);
    res.status(500).json({ error: "Greška pri dohvatu konferencija." });
  }
};

// GET /api/conferences/:conferenceId/decisions  (predsjednik)
exports.decisions = async (req, res) => {
  try {
    const papers = await prisma.papers.findMany({
      where: { conference_id: req.conferenceId, status: { not: "draft" } },
      include: { review_assignments: { select: { score: true } } },
      orderBy: { id: "asc" },
    });

    res.json(
      papers.map((p) => {
        const scores = p.review_assignments.map((r) => r.score).filter((s) => s !== null);
        const average = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
        return {
          paperId: p.id,
          title: p.title,
          topic: p.topic,
          status: p.status,
          reviewsAssigned: p.review_assignments.length,
          reviewsReceived: scores.length,
          averageScore: average === null ? null : Math.round(average * 100) / 100,
          disagreement:
            scores.length > 1 && Math.max(...scores) - Math.min(...scores) >= PRAG_NESLAGANJA,
        };
      }),
    );
  } catch (error) {
    console.error("Greška pri dohvatu odluka:", error);
    res.status(500).json({ error: "Greška pri dohvatu odluka." });
  }
};
// POST /api/conferences/:conferenceId/papers/:paperId/decision  (predsjednik)
// body: { "decision": "accepted" | "revision_needed" | "rejected" }
exports.decide = async (req, res) => {
  try {
    const paperId = Number(req.params.paperId);
    const { decision } = req.body;

    if (!Number.isInteger(paperId)) {
      return res.status(400).json({ error: "Neispravan ID rada." });
    }
    if (!ODLUKE.includes(decision)) {
      return res
        .status(400)
        .json({ error: "Odluka mora biti accepted, revision_needed ili rejected." });
    }

    const paper = await prisma.papers.findUnique({ where: { id: paperId } });
    if (!paper || paper.conference_id !== req.conferenceId) {
      return res.status(404).json({ error: "Rad nije pronađen na ovoj konferenciji." });
    }
    if (NE_MOZE_ODLUCITI.includes(paper.status)) {
      return res.status(409).json({
        error: "Za rad u stanju '" + paper.status + "' nije moguće donijeti odluku.",
      });
    }

    const azuriran = await prisma.papers.update({
      where: { id: paper.id },
      data: { status: decision },
    });
    res.json({ paperId: azuriran.id, status: azuriran.status });
  } catch (error) {
    console.error("Greška pri donošenju odluke:", error);
    res.status(500).json({ error: "Greška pri donošenju odluke." });
  }
};
// GET /api/conferences/:conferenceId/my-reviews  (recenzent)
// Odgovor namjerno ne sadrži autore ni putanje datoteka: nazivi datoteka mogu otkriti identitet.
exports.myReviews = async (req, res) => {
  try {
    const [conference, assignments] = await Promise.all([
      prisma.conferences.findUnique({
        where: { id: req.conferenceId },
        select: { review_deadline: true },
      }),
      prisma.review_assignments.findMany({
        where: { reviewer_id: req.user.id, papers: { conference_id: req.conferenceId } },
        include: {
          papers: {
            select: { id: true, title: true, abstract: true, keywords: true, topic: true },
          },
        },
        orderBy: { id: "asc" },
      }),
    ]);

    res.json({
      reviewDeadline: conference ? conference.review_deadline : null,
      assignments: assignments.map((a) => ({
        assignmentId: a.id,
        paper: a.papers,
        reviewed: a.reviewed_at !== null,
        score: a.score,
        expertiseScore: a.expertise_score,
      })),
    });
  } catch (error) {
    console.error("Greška pri dohvatu recenzija:", error);
    res.status(500).json({ error: "Greška pri dohvatu recenzija." });
  }
};

// GET /api/conferences/:conferenceId/statistics  (predsjednik)
exports.statistics = async (req, res) => {
  try {
    const [papers, assignments] = await Promise.all([
      prisma.papers.findMany({
        where: { conference_id: req.conferenceId, status: { not: "draft" } },
        select: { topic: true, status: true },
      }),
      prisma.review_assignments.findMany({
        where: { papers: { conference_id: req.conferenceId } },
        include: { users: { select: { id: true, first_name: true, last_name: true } } },
      }),
    ]);

    const byTopic = {};
    papers.forEach((p) => {
      const topic = p.topic || "Bez teme";
      byTopic[topic] = (byTopic[topic] || 0) + 1;
    });

    const accepted = papers.filter((p) =>
      ["accepted", "final_submitted", "in_program"].includes(p.status),
    );

    const durations = assignments
      .filter((a) => a.assigned_at && a.reviewed_at)
      .map((a) => (a.reviewed_at - a.assigned_at) / 3600000);

    const load = {};
    assignments.forEach((a) => {
      if (!a.users) return;
      const entry = (load[a.users.id] ||= {
        reviewerId: a.users.id,
        name: `${a.users.first_name} ${a.users.last_name}`,
        assigned: 0,
        completed: 0,
      });
      entry.assigned += 1;
      if (a.reviewed_at) entry.completed += 1;
    });

    res.json({
      submittedTotal: papers.length,
      papersByTopic: byTopic,
      acceptedShare: papers.length ? accepted.length / papers.length : null,
      averageReviewHours: durations.length
        ? durations.reduce((a, b) => a + b, 0) / durations.length
        : null,
      reviewerLoad: Object.values(load),
    });
  } catch (error) {
    console.error("Greška pri dohvatu statistike:", error);
    res.status(500).json({ error: "Greška pri dohvatu statistike." });
  }
};
