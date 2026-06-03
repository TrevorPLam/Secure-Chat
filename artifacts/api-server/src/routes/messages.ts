import { Router, type IRouter } from "express";
import { db, messagesTable, conversationParticipantsTable, conversationsTable, usersTable } from "@workspace/db";
import { eq, and, desc, sql } from "drizzle-orm";
import { ListMessagesParams, SendMessageParams, SendMessageBody, DeleteMessageParams } from "@workspace/api-zod";

const router: IRouter = Router();

// GET /api/conversations/:conversationId/messages
router.get("/conversations/:conversationId/messages", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const userId = req.user.id;
  const parsed = ListMessagesParams.safeParse({ conversationId: Number(req.params.conversationId) });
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

  const messages = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.conversationId, conversationId))
    .orderBy(messagesTable.createdAt)
    .limit(100);

  // Fetch all unique senders
  const senderIds = [...new Set(messages.map((m) => m.senderId))];
  const senders =
    senderIds.length > 0
      ? await db
          .select()
          .from(usersTable)
          .where(sql`${usersTable.id} = ANY(ARRAY[${sql.join(senderIds.map((id) => sql`${id}`), sql`, `)}]::text[])`)
      : [];

  const senderMap = new Map(senders.map((s) => [s.id, s]));

  const result = messages.map((m) => {
    const sender = senderMap.get(m.senderId);
    return {
      id: m.id,
      conversationId: m.conversationId,
      senderId: m.senderId,
      content: m.content,
      createdAt: m.createdAt.toISOString(),
      isRead: m.isRead,
      deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
      senderProfile: sender
        ? {
            id: sender.id,
            username: null,
            firstName: sender.firstName,
            lastName: sender.lastName,
            profileImageUrl: sender.profileImageUrl,
            bio: null,
          }
        : null,
    };
  });

  res.json(result);
});

// POST /api/conversations/:conversationId/messages
router.post("/conversations/:conversationId/messages", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const userId = req.user.id;
  const paramsParsed = SendMessageParams.safeParse({ conversationId: Number(req.params.conversationId) });
  if (!paramsParsed.success) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }
  const { conversationId } = paramsParsed.data;

  const bodyParsed = SendMessageBody.safeParse(req.body);
  if (!bodyParsed.success) {
    res.status(400).json({ error: bodyParsed.error.message });
    return;
  }
  const { content } = bodyParsed.data;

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

  const [message] = await db
    .insert(messagesTable)
    .values({ conversationId, senderId: userId, content })
    .returning();

  // Update conversation updatedAt
  await db
    .update(conversationsTable)
    .set({ updatedAt: new Date() })
    .where(eq(conversationsTable.id, conversationId));

  const sender = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);

  res.status(201).json({
    id: message.id,
    conversationId: message.conversationId,
    senderId: message.senderId,
    content: message.content,
    createdAt: message.createdAt.toISOString(),
    isRead: message.isRead,
    deletedAt: null,
    senderProfile: sender[0]
      ? {
          id: sender[0].id,
          username: null,
          firstName: sender[0].firstName,
          lastName: sender[0].lastName,
          profileImageUrl: sender[0].profileImageUrl,
          bio: null,
        }
      : null,
  });
});

// DELETE /api/messages/:messageId
router.delete("/messages/:messageId", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const userId = req.user.id;
  const parsed = DeleteMessageParams.safeParse({ messageId: Number(req.params.messageId) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid message ID" });
    return;
  }
  const { messageId } = parsed.data;

  const message = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.id, messageId))
    .limit(1);

  if (!message[0]) {
    res.status(404).json({ error: "Message not found" });
    return;
  }

  if (message[0].senderId !== userId) {
    res.status(403).json({ error: "Cannot delete another user's message" });
    return;
  }

  await db
    .update(messagesTable)
    .set({ deletedAt: new Date(), content: "" })
    .where(eq(messagesTable.id, messageId));

  res.json({ success: true });
});

export default router;
