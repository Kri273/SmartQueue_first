
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const prisma = require("../utils/prisma");

// Abifunktsioon ettevõtte URL-i jaoks sobiva slug'i loomiseks
function createSlug(name) {
  const base = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 75);

  const suffix = crypto.randomBytes(4).toString("hex");

  return `${base || "ettevote"}-${suffix}`;
}

// Ettevõtte registreerimine
async function register(req, res) {
  try {
    const { businessName, email, password } = req.body ?? {};
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const normalizedBusinessName =
      typeof businessName === "string" ? businessName.trim() : "";

    if (!normalizedBusinessName || !normalizedEmail || typeof password !== "string" || !password) {
      return res.status(400).json({
        message: "Ettevõtte nimi, e-post ja parool on kohustuslikud.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: "Parool peab olema vähemalt 8 tähemärki pikk.",
      });
    }

    if (bcrypt.truncates(password)) {
      return res.status(400).json({
        message: "Parool on liiga pikk (lubatud kuni 72 baiti).",
      });
    }

    if (normalizedEmail.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ message: "Sisesta kehtiv e-posti aadress." });
    }

    if (normalizedBusinessName.length > 160) {
      return res.status(400).json({
        message: "Ettevõtte nimi on liiga pikk.",
      });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return res.status(409).json({
        message: "Selle e-posti aadressiga konto on juba olemas.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
        },
      });

      const business = await tx.business.create({
        data: {
          name: normalizedBusinessName,
          slug: createSlug(normalizedBusinessName),
        },
      });

      await tx.businessMember.create({
        data: {
          userId: user.id,
          businessId: business.id,
          role: "OWNER",
        },
      });

      return { user, business };
    });

    const token = jwt.sign(
      { sub: result.user.id },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    return res.status(201).json({
      message: "Ettevõtte konto on edukalt loodud.",
      token,
      user: {
        id: result.user.id,
        email: result.user.email,
      },
      business: {
        id: result.business.id,
        name: result.business.name,
        slug: result.business.slug,
      },
    });
  } catch (error) {
    console.error("Registration error:", error);

    if (error.code === "P2002") {
      return res.status(409).json({
        message: "Selle e-posti aadressiga konto on juba olemas.",
      });
    }

    return res.status(500).json({
      message: "Registreerimisel tekkis serveri viga.",
    });
  }
}

// Sisselogimine
async function login(req, res) {
  try {
    const { email, password } = req.body ?? {};
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!normalizedEmail || normalizedEmail.length > 320 || typeof password !== "string" || !password) {
      return res.status(400).json({
        message: "E-post ja parool on kohustuslikud.",
      });
    }

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        businessMembers: {
          include: {
            business: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(401).json({
        message: "Vale e-posti aadress või parool.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        message: "Vale e-posti aadress või parool.",
      });
    }

    const token = jwt.sign(
      { sub: user.id },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    return res.json({
      message: "Edukalt sisse logitud.",
      token,
      user: {
        id: user.id,
        email: user.email,
      },
      businesses: user.businessMembers.map((membership) => ({
        id: membership.business.id,
        name: membership.business.name,
        slug: membership.business.slug,
        role: membership.role,
      })),
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      message: "Sisselogimisel tekkis serveri viga.",
    });
  }
}


async function getMe(req, res) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      include: {
        businessMembers: {
          include: {
            business: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({
        message: "Kasutajat ei leitud.",
      });
    }

    return res.json({
      user: {
        id: user.id,
        email: user.email,
      },
      businesses: user.businessMembers.map((membership) => ({
        id: membership.business.id,
        name: membership.business.name,
        role: membership.role,
      })),
    });
  } catch (error) {
    console.error("Get user error:", error);

    return res.status(500).json({
      message: "Kasutaja andmete laadimine ebaõnnestus.",
    });
  }
}



module.exports = {
  register,
  login,
  getMe,
};
