const express = require("express");
const router = express.Router();

const adminController = require("../controllers/adminController");
const requireLogin = require("../middleware/authMiddleware");
const userModel = require("../models/userModel");
const conferenceAdminController = require("../controllers/adminConferenceController");
const { getViewUser } = require("../services/viewUserService");
const { requireAdmin } = require("../middleware/roleMiddleware");

// Stranice
router.get("/admin", requireLogin, requireAdmin, async (req, res) => {
  const user = await userModel.findUserById(req.userId);
  res.render("admin", {
    korisnik: {
      ime: user.firstName,
      prezime: user.lastName,
      ustanova: user.institution || "",
      isAdmin: true,
    },
    aktivno: "admin",
  });
});

/**
 * @openapi
 * /api/admin/users:
 *   get:
 *     summary: Popis korisnika (samo administrator)
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: search, schema: { type: string } }
 *       - { in: query, name: page, schema: { type: integer } }
 *     responses:
 *       200: { description: Popis korisnika }
 *       403: { description: Nije administrator }
 */
router.get("/api/admin/users", requireLogin, requireAdmin, adminController.listUsers);

/**
 * @openapi
 * /api/admin/users/{id}/deactivate:
 *   patch:
 *     summary: Deaktivacija korisničkog računa
 *     tags: [Admin]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Deaktivirani korisnik }
 *       403: { description: Nije administrator }
 */
router.patch(
  "/api/admin/users/:id/deactivate",
  requireLogin,
  requireAdmin,
  adminController.deactivateUser,
);
router.patch(
  "/api/admin/users/:id/activate",
  requireLogin,
  requireAdmin,
  adminController.activateUser,
);
router.put("/api/admin/users/:id/admin", requireLogin, requireAdmin, adminController.setAdmin);

// ---------- Konferencije: odobravanje i imenovanje predsjednika (F-004) ----------
router.get("/admin/konferencije", requireLogin, requireAdmin, async (req, res) => {
  const korisnik = await getViewUser(req.userId);
  res.render("admin-konferencije", { korisnik, aktivno: "admin-konferencije" });
});

router.get("/api/admin/conferences", requireLogin, requireAdmin, conferenceAdminController.list);
router.post("/api/admin/conferences", requireLogin, requireAdmin, conferenceAdminController.create);
router.patch(
  "/api/admin/conferences/:id/status",
  requireLogin,
  requireAdmin,
  conferenceAdminController.changeStatus,
);
router.put(
  "/api/admin/conferences/:id/chair",
  requireLogin,
  requireAdmin,
  conferenceAdminController.setChair,
);

module.exports = router;
