const userModel = require("../models/userModel");
const { dohvatiProgram } = require("../services/programService");
const { signToken } = require("../services/tokenService");
const conferenceModel = require("../models/conferenceModel");
const roleService = require("../services/roleService");

// REGISTRACIJA
exports.register = async (req, res) => {
  try {
    const { email, ime, prezime, lozinka, lozinka2 } = req.body;

    const firstName = ime;
    const lastName = prezime;
    const password = lozinka;

    if (!email || !password || !firstName || !lastName) {
      return res.status(400).send("Popuni sva obavezna polja.");
    }

    if (password !== lozinka2) {
      return res.status(400).send("Lozinke se ne podudaraju.");
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).send("Unesi ispravnu e-mail adresu.");
    }

    if (password.length < 8) {
      return res.status(400).send("Lozinka mora imati barem 8 znakova.");
    }

    const user = await userModel.createUser({
      email,
      password,
      firstName,
      lastName,
    });

    req.session.regenerate((err) => {
      if (err) {
        return res.status(500).send("Greška prilikom registracije.");
      }
      req.session.userId = user.id;
      req.session.token = signToken(user);
      res.redirect("/profile");
    });
  } catch (error) {
    if (error.message === "EMAIL_EXISTS") {
      return res.status(409).send("Korisnik s tom e-mail adresom već postoji.");
    }

    console.error(error);
    res.status(500).send("Greška prilikom registracije.");
  }
};

// PRIJAVA
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).send("Unesi e-mail i lozinku.");
    }

    const user = await userModel.findUserByEmail(email);

    const validPassword = await userModel.verifyPassword(user, password);

    if (!validPassword) {
      return res.status(401).send("Pogrešan e-mail ili lozinka.");
    }

    if (!user.isActive) {
      return res.status(403).send("Vaš korisnički račun je deaktiviran.");
    }

    req.session.regenerate((error) => {
      if (error) {
        return res.status(500).send("Greška prilikom prijave.");
      }

      req.session.userId = user.id;
      req.session.token = signToken(user);
      res.redirect("/profile");
    });
  } catch (error) {
    console.error(error);
    res.status(500).send("Greška prilikom prijave.");
  }
};

async function dohvatiKorisnika(req) {
  const user = await userModel.findUserById(req.userId);
  if (!user) return null;
  return {
    id: user.id,
    ime: user.firstName || "",
    prezime: user.lastName || "",
    ustanova: user.institution || "",
    email: user.email || "",
    orcidId: user.orcidId || null,
    isAdmin: user.isAdmin,
    isChair: await roleService.isChairOfAnyConference(user.id),
  };
}

// PRIKAZ POČETNE ZA PRIJAVLJENOG KORISNIKA (/profile i /korisnik)
exports.profile = async (req, res) => {
  try {
    const korisnik = await dohvatiKorisnika(req);

    if (!korisnik) {
      return res.redirect("/login");
    }

    const conferences = await conferenceModel.getUserConferences(korisnik.id);

    return res.render("registriraniKorisnik/pocetna", {
      korisnik,
      conferences,
      aktivno: "pocetna",
    });
  } catch (error) {
    console.error("Greška pri učitavanju profila:", error);
    return res.status(500).send("Greška prilikom učitavanja profila.");
  }
};

exports.predaja = async (req, res) => {
  const korisnik = await dohvatiKorisnika(req);
  if (!korisnik) return res.redirect("/login");
  res.render("registriraniKorisnik/predaja", {
    korisnik,
    aktivno: "predaja",
  });
};

exports.mojiRadovi = async (req, res) => {
  const korisnik = await dohvatiKorisnika(req);
  if (!korisnik) return res.redirect("/login");
  res.render("registriraniKorisnik/moji-radovi", {
    korisnik,
    radovi: [],
    aktivno: "radovi",
  });
};

exports.program = async (req, res) => {
  const korisnik = await dohvatiKorisnika(req);
  if (!korisnik) return res.redirect("/login");

  try {
    res.render("registriraniKorisnik/program", {
      korisnik,
      sekcije: await dohvatiProgram(),
      aktivno: "program",
    });
  } catch (error) {
    console.error("Greška pri dohvatu programa:", error);
    res.status(500).send("Greška pri dohvatu programa.");
  }
};

// UREĐIVANJE PROFILA
exports.updateProfile = async (req, res) => {
  const { firstName, lastName, institution, expertise } = req.body;

  if (!firstName || !lastName) {
    return res.status(400).send("Ime i prezime su obavezni.");
  }

  const expertiseArray = expertise
    ? expertise
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];

  await userModel.updateUser(req.userId, {
    firstName,
    lastName,
    institution,
    expertise: expertiseArray,
  });

  res.redirect("/profile");
};

// ODJAVA
exports.logout = (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).send("Greška prilikom odjave.");
    }

    res.clearCookie("konftrack.sid");
    res.redirect("/");
  });
};

// IZDAVANJE TOKENA (OAuth 2.0 stil, password grant za vlastiti API)
exports.token = async (req, res) => {
  const { email, password } = req.body;

  const user = email ? await userModel.findUserByEmail(email) : null;

  if (!user || !(await userModel.verifyPassword(user, password))) {
    return res.status(401).json({ error: "Pogrešan e-mail ili lozinka." });
  }

  if (!user.isActive) {
    return res.status(403).json({ error: "Korisnički račun je deaktiviran." });
  }

  res.json({
    access_token: signToken(user),
    token_type: "Bearer",
    expires_in: 86400,
  });
};

// PROFIL KAO JSON (za provjeru tokena i stranicu profila)
function profilJson(user) {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    institution: user.institution,
    email: user.email,
    orcidId: user.orcidId,
    expertise: user.expertise,
    isAdmin: user.isAdmin,
    // korisnik bez lozinke prijavljuje se ORCID-om pa mu se ORCID ne smije mijenjati
    orcidLocked: !user.passwordHash,
  };
}

exports.me = async (req, res) => {
  const user = await userModel.findUserById(req.userId);
  if (!user) return res.status(404).json({ error: "Korisnik nije pronađen." });

  const roles = await roleService.getUserRoles(user.id);
  res.json({ ...profilJson(user), roles });
};

// STRANICA PROFILA (/korisnik/profil)
exports.profilStranica = async (req, res) => {
  const korisnik = await dohvatiKorisnika(req);
  if (!korisnik) return res.redirect("/login");
  res.render("registriraniKorisnik/profil", {
    korisnik,
    aktivno: "profil",
  });
};

// AŽURIRANJE PROFILA (JSON). Dopuštena su samo polja s popisa ispod,
// pa korisnik ne može sam mijenjati administrativne ovlasti (is_admin, is_active).
const ORCID_RE = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;

exports.updateMe = async (req, res) => {
  try {
    const body = req.body || {};

    const firstName = String(body.firstName ?? "").trim();
    const lastName = String(body.lastName ?? "").trim();
    const institution = String(body.institution ?? "").trim();
    const orcidId =
      String(body.orcidId ?? "")
        .trim()
        .replace(/^https?:\/\/(www\.)?orcid\.org\//i, "")
        .toUpperCase() || null;

    if (!firstName || !lastName) {
      return res.status(400).json({ error: "Ime i prezime su obavezni." });
    }
    if (firstName.length > 100 || lastName.length > 100) {
      return res.status(400).json({ error: "Ime i prezime mogu imati najviše 100 znakova." });
    }
    if (institution.length > 250) {
      return res.status(400).json({ error: "Naziv ustanove može imati najviše 250 znakova." });
    }
    if (orcidId && !ORCID_RE.test(orcidId)) {
      return res.status(400).json({ error: "Neispravan ORCID identifikator." });
    }

    const expertise = Array.isArray(body.expertise)
      ? [
          ...new Set(
            body.expertise
              .map((item) => String(item).replace(/,/g, " ").trim())
              .filter(Boolean)
              .map((item) => item.slice(0, 50)),
          ),
        ].slice(0, 20)
      : [];

    const current = await userModel.findUserById(req.userId);
    if (!current) return res.status(404).json({ error: "Korisnik nije pronađen." });

    if (!current.passwordHash && orcidId !== current.orcidId) {
      return res.status(400).json({
        error: "Prijavljeni ste putem ORCID-a pa se identifikator ne može mijenjati.",
      });
    }

    const updated = await userModel.updateUser(req.userId, {
      firstName,
      lastName,
      institution,
      orcidId,
      expertise,
    });

    res.json(profilJson(updated));
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({ error: "Taj ORCID je već povezan s drugim računom." });
    }
    console.error("Greška pri ažuriranju profila:", error);
    res.status(500).json({ error: "Greška prilikom spremanja profila." });
  }
};
