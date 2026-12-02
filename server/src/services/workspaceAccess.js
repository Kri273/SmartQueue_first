const prisma = require("../utils/prisma");

function findWorkspaceMembership(userId, businessId) {
  return prisma.businessMember.findFirst({
    where: { userId, ...(businessId && { businessId }) },
    include: { business: true },
    orderBy: { createdAt: "asc" },
  });
}

function canManageWorkspace(role) {
  return role === "OWNER" || role === "ADMIN";
}

module.exports = { findWorkspaceMembership, canManageWorkspace };
