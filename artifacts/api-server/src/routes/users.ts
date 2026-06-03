import { Router, type IRouter } from "express";
import { db, usersTable } from "@workspace/db";
import { eq, ilike, or, sql, and } from "drizzle-orm";
import { SearchUsersQueryParams } from "@workspace/api-zod";

const router: IRouter = Router();

// GET /api/users/search
router.get("/users/search", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const userId = req.user.id;
  const parsed = SearchUsersQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Missing search query" });
    return;
  }
  const { q } = parsed.data;

  const users = await db
    .select()
    .from(usersTable)
    .where(
      and(
        sql`${usersTable.id} != ${userId}`,
        or(
          ilike(usersTable.firstName, `%${q}%`),
          ilike(usersTable.lastName, `%${q}%`),
          ilike(usersTable.email, `%${q}%`),
        ),
      ),
    )
    .limit(20);

  res.json(
    users.map((u) => ({
      id: u.id,
      username: null,
      firstName: u.firstName,
      lastName: u.lastName,
      profileImageUrl: u.profileImageUrl,
      bio: null,
    })),
  );
});

// GET /api/users/me
router.get("/users/me", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const userId = req.user.id;
  const users = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);

  if (!users[0]) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json({
    id: users[0].id,
    username: null,
    firstName: users[0].firstName,
    lastName: users[0].lastName,
    profileImageUrl: users[0].profileImageUrl,
    bio: null,
  });
});

export default router;
