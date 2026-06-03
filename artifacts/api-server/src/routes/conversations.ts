import { Router, type IRouter } from "express";
import { db, conversationsTable, conversationParticipantsTable, messagesTable, usersTable } from "@workspace/db";
import { eq, and, desc, sql, inArray } from "drizzle-orm";
import {
  GetConversationParams,
  CreateConversationBody,
  MarkConversationReadParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

// GET /api/conversations
router.get("/conversations", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const userId = req.user.id;

  const participations = await db
    .select()
    .from(conversationParticipantsTable)
    .where(eq(conversationParticipantsTable.userId, userId));

  if (participations.length === 0) {
    res.json([]);
    return;
  }

  const conversationIds = participations.map((p) => p.conversationId);

  const conversations = await db
    .select()
    .from(conversationsTable)
    .where(inArray(conversationsTable.id, conversationIds))
    .orderBy(desc(conversationsTable.updatedAt));

  const result = await Promise.all(
    conversations.map(async (conv) => {
      const allParticipants = await db
        .select()
        .from(conversationParticipantsTable)
        .innerJoin(usersTable, eq(conversationParticipantsTable.userId, usersTable.id))
        .where(eq(conversationParticipantsTable.conversationId, conv.id));

      const lastMessages = await db
        .select()
        .from(messagesTable)
        .where(eq(messagesTable.conversationId, conv.id))
        .orderBy(desc(messagesTable.createdAt))
        .limit(1);

      const myParticipation = participations.find((p) => p.conversationId === conv.id);
      const lastReadAt = myParticipation?.lastReadAt;

      const unreadCount = await db
        .select({ count: sql<number>`count(*)` })
        .from(messagesTable)
        .where(
          and(
            eq(messagesTable.conversationId, conv.id),
            lastReadAt
              ? sql`${messagesTable.createdAt} > ${lastReadAt}`
              : sql`1=1`,
            sql`${messagesTable.senderId} != ${userId}`,
          ),
        );

      const participants = allParticipants
        .filter((p) => p.users.id !== userId)
        .map((p) => ({
          id: p.users.id,
          username: null,
          firstName: p.users.firstName,
          lastName: p.users.lastName,
          profileImageUrl: p.users.profileImageUrl,
          bio: null,
        }));

      const lastMessage = lastMessages[0]
        ? {
            id: lastMessages[0].id,
            conversationId: lastMessages[0].conversationId,
            senderId: lastMessages[0].senderId,
            content: lastMessages[0].content,
            createdAt: lastMessages[0].createdAt.toISOString(),
            isRead: lastMessages[0].isRead,
            deletedAt: lastMessages[0].deletedAt ? lastMessages[0].deletedAt.toISOString() : null,
            senderProfile: null,
          }
        : undefined;

      return {
        id: conv.id,
        createdAt: conv.createdAt.toISOString(),
        updatedAt: conv.updatedAt.toISOString(),
        unreadCount: Number(unreadCount[0]?.count ?? 0),
        lastMessage,
        participants,
      };
    }),
  );

  res.json(result);
});

// POST /api/conversations
router.post("/conversations", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const userId = req.user.id;
  const parsed = CreateConversationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { participantId } = parsed.data;

  if (participantId === userId) {
    res.status(400).json({ error: "Cannot start a conversation with yourself" });
    return;
  }

  // Check if conversation already exists between these two users
  const myConvIds = await db
    .select({ id: conversationParticipantsTable.conversationId })
    .from(conversationParticipantsTable)
    .where(eq(conversationParticipantsTable.userId, userId));

  if (myConvIds.length > 0) {
    const ids = myConvIds.map((r) => r.id);
    const existing = await db
      .select()
      .from(conversationParticipantsTable)
      .where(
        and(
          inArray(conversationParticipantsTable.conversationId, ids),
          eq(conversationParticipantsTable.userId, participantId),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      const conv = await db
        .select()
        .from(conversationsTable)
        .where(eq(conversationsTable.id, existing[0].conversationId))
        .limit(1);

      if (conv.length > 0) {
        const participants = await db
          .select()
          .from(conversationParticipantsTable)
          .innerJoin(usersTable, eq(conversationParticipantsTable.userId, usersTable.id))
          .where(
            and(
              eq(conversationParticipantsTable.conversationId, conv[0].id),
              sql`${conversationParticipantsTable.userId} != ${userId}`,
            ),
          );

        res.status(201).json({
          id: conv[0].id,
          createdAt: conv[0].createdAt.toISOString(),
          updatedAt: conv[0].updatedAt.toISOString(),
          unreadCount: 0,
          lastMessage: undefined,
          participants: participants.map((p) => ({
            id: p.users.id,
            username: null,
            firstName: p.users.firstName,
            lastName: p.users.lastName,
            profileImageUrl: p.users.profileImageUrl,
            bio: null,
          })),
        });
        return;
      }
    }
  }

  const [newConv] = await db.insert(conversationsTable).values({}).returning();

  await db.insert(conversationParticipantsTable).values([
    { conversationId: newConv.id, userId },
    { conversationId: newConv.id, userId: participantId },
  ]);

  const otherUser = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, participantId))
    .limit(1);

  res.status(201).json({
    id: newConv.id,
    createdAt: newConv.createdAt.toISOString(),
    updatedAt: newConv.updatedAt.toISOString(),
    unreadCount: 0,
    lastMessage: undefined,
    participants: otherUser.map((u) => ({
      id: u.id,
      username: null,
      firstName: u.firstName,
      lastName: u.lastName,
      profileImageUrl: u.profileImageUrl,
      bio: null,
    })),
  });
});

// GET /api/conversations/summary
router.get("/conversations/summary", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const userId = req.user.id;

  const participations = await db
    .select()
    .from(conversationParticipantsTable)
    .where(eq(conversationParticipantsTable.userId, userId));

  const totalConversations = participations.length;

  let totalUnread = 0;
  let activeConversations = 0;

  for (const p of participations) {
    const unread = await db
      .select({ count: sql<number>`count(*)` })
      .from(messagesTable)
      .where(
        and(
          eq(messagesTable.conversationId, p.conversationId),
          p.lastReadAt
            ? sql`${messagesTable.createdAt} > ${p.lastReadAt}`
            : sql`1=1`,
          sql`${messagesTable.senderId} != ${userId}`,
        ),
      );

    const count = Number(unread[0]?.count ?? 0);
    totalUnread += count;
    if (count > 0) activeConversations++;
  }

  res.json({ totalUnread, activeConversations, totalConversations });
});

// GET /api/conversations/:conversationId
router.get("/conversations/:conversationId", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const userId = req.user.id;
  const parsed = GetConversationParams.safeParse({ conversationId: Number(req.params.conversationId) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }
  const { conversationId } = parsed.data;

  const participation = await db
    .select()
    .from(conversationParticipantsTable)
    .where(
      and(
        eq(conversationParticipantsTable.conversationId, conversationId),
        eq(conversationParticipantsTable.userId, userId),
      ),
    )
    .limit(1);

  if (participation.length === 0) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  const conv = await db
    .select()
    .from(conversationsTable)
    .where(eq(conversationsTable.id, conversationId))
    .limit(1);

  if (!conv[0]) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  const allParticipants = await db
    .select()
    .from(conversationParticipantsTable)
    .innerJoin(usersTable, eq(conversationParticipantsTable.userId, usersTable.id))
    .where(
      and(
        eq(conversationParticipantsTable.conversationId, conversationId),
        sql`${conversationParticipantsTable.userId} != ${userId}`,
      ),
    );

  const lastReadAt = participation[0].lastReadAt;
  const unread = await db
    .select({ count: sql<number>`count(*)` })
    .from(messagesTable)
    .where(
      and(
        eq(messagesTable.conversationId, conversationId),
        lastReadAt ? sql`${messagesTable.createdAt} > ${lastReadAt}` : sql`1=1`,
        sql`${messagesTable.senderId} != ${userId}`,
      ),
    );

  const lastMessages = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.conversationId, conversationId))
    .orderBy(desc(messagesTable.createdAt))
    .limit(1);

  const lastMessage = lastMessages[0]
    ? {
        id: lastMessages[0].id,
        conversationId: lastMessages[0].conversationId,
        senderId: lastMessages[0].senderId,
        content: lastMessages[0].content,
        createdAt: lastMessages[0].createdAt.toISOString(),
        isRead: lastMessages[0].isRead,
        deletedAt: lastMessages[0].deletedAt ? lastMessages[0].deletedAt.toISOString() : null,
        senderProfile: null,
      }
    : undefined;

  res.json({
    id: conv[0].id,
    createdAt: conv[0].createdAt.toISOString(),
    updatedAt: conv[0].updatedAt.toISOString(),
    unreadCount: Number(unread[0]?.count ?? 0),
    lastMessage,
    participants: allParticipants.map((p) => ({
      id: p.users.id,
      username: null,
      firstName: p.users.firstName,
      lastName: p.users.lastName,
      profileImageUrl: p.users.profileImageUrl,
      bio: null,
    })),
  });
});

// POST /api/conversations/:conversationId/read
router.post("/conversations/:conversationId/read", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const userId = req.user.id;
  const parsed = MarkConversationReadParams.safeParse({ conversationId: Number(req.params.conversationId) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }
  const { conversationId } = parsed.data;

  await db
    .update(conversationParticipantsTable)
    .set({ lastReadAt: new Date() })
    .where(
      and(
        eq(conversationParticipantsTable.conversationId, conversationId),
        eq(conversationParticipantsTable.userId, userId),
      ),
    );

  await db
    .update(messagesTable)
    .set({ isRead: true })
    .where(
      and(
        eq(messagesTable.conversationId, conversationId),
        sql`${messagesTable.senderId} != ${userId}`,
      ),
    );

  res.json({ success: true });
});

export default router;
