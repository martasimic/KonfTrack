const express = require("express");
const router = express.Router();

const invitationController = require("../controllers/invitationController");
const committeeController = require("../controllers/committeeController");
const requireLogin = require("../middleware/authMiddleware");
const { requireConferenceRole, requireAnyChair } = require("../middleware/roleMiddleware");
const { getViewUser } = require("../services/viewUserService");

// ---------- Stranice ----------
router.get("/ppo", requireLogin, requireAnyChair, async (req, res) => {
  const korisnik = await getViewUser(req.userId);
  res.render("ppo", { korisnik, aktivno: "ppo" });
});

router.get("/korisnik/pozivnice", requireLogin, async (req, res) => {
  const korisnik = await getViewUser(req.userId);
  res.render("pozivnice", { korisnik, aktivno: "pozivnice" });
});

// ---------- Pozvani korisnik ----------
router.get("/api/me/invitations", requireLogin, invitationController.listMine);
router.post("/api/invitations/:id/accept", requireLogin, invitationController.accept);
router.post("/api/invitations/:id/decline", requireLogin, invitationController.decline);

// ---------- Predsjednik ----------
router.get(
  "/api/me/chaired-conferences",
  requireLogin,
  requireAnyChair,
  committeeController.myChaired,
);

const chair = [requireLogin, requireConferenceRole("chair")];
router.get(
  "/api/conferences/:conferenceId/invitations",
  ...chair,
  invitationController.listForConference,
);
router.post("/api/conferences/:conferenceId/invitations", ...chair, invitationController.create);
router.delete(
  "/api/conferences/:conferenceId/invitations/:invitationId",
  ...chair,
  invitationController.cancel,
);

router.get("/api/conferences/:conferenceId/decisions", ...chair, committeeController.decisions);
router.get("/api/conferences/:conferenceId/statistics", ...chair, committeeController.statistics);
router.post(
  "/api/conferences/:conferenceId/papers/:paperId/decision",
  ...chair,
  committeeController.decide,
);
// ---------- Recenzent ----------
router.get(
  "/api/conferences/:conferenceId/my-reviews",
  requireLogin,
  requireConferenceRole("reviewer"),
  committeeController.myReviews,
);

module.exports = router;
