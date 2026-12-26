import { col, db, plain } from "@/lib/firebase/admin";
import { route } from "@/lib/security/http";
import { listAccounts } from "@/lib/services/accounts";
import { postDocId, type PostDoc } from "@/lib/services/posts";
import type { CommentDoc } from "@/types";

/** Which post received a comment, what was answered, and whether a person approved it. */
export const GET = route({ access: "viewer" }, async ({ tenantId }) => {
  const s = await col("comments").where("tenantId", "==", tenantId).orderBy("receivedAt", "desc").limit(100).get();
  const rows = s.docs.map((d) => ({ ...plain<CommentDoc>(d.data()), id: d.id })).filter((c) => c.postId);
  const keys = [...new Set(rows.map((c) => postDocId(c.accountId, c.postId!)))];
  const [posts, accounts] = await Promise.all([keys.length ? db().getAll(...keys.map((k) => col("posts").doc(k))) : [], listAccounts(tenantId)]);
  const text = new Map(posts.filter((p) => p.data()?.tenantId === tenantId).map((p) => [p.id, (p.data() as PostDoc).text ?? ""])), names = new Map(accounts.map((a) => [a.id, a.name]));
  return { rows: rows.map((c) => {
    const post = postDocId(c.accountId, c.postId!);
    return { id: c.id, platform: c.platform, accountName: names.get(c.accountId) ?? c.accountId, post, postText: (text.get(post) ?? "").slice(0, 160), postKnown: text.has(post), commentText: c.commentText, reply: c.publishedReply ?? c.suggestedReply, published: c.processingStatus === "published", approvalStatus: c.approvalStatus, processingStatus: c.processingStatus, decisionSource: c.decisionSource, receivedAt: c.receivedAt, repliedAt: c.repliedAt };
  }) };
});
