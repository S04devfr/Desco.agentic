const { PrismaClient } = require("@prisma/client");

// Yagona Prisma instance — butun ilova bo'ylab shu bittasi ishlatiladi.
const prisma = new PrismaClient();

module.exports = { prisma };
