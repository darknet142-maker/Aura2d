import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CornerDownRight, Flag, Send, ShieldAlert, ThumbsUp, X } from 'lucide-react';
import { AccessibleModal } from '../../../shared/ui/AccessibleModal';
import { CensoredSafeText } from '../../../shared/ui/CensoredSafeText';
import { detectLinksOrScriptsPreview } from '../../../shared/security/contentSanitizerAndCensor';
import { reportSharedFeedCommentRemote } from '../../../services/remoteServerSync';
import type { FeedCommentItem, SocialFeedPost } from '../types/social-feed.types';
import { formatExactDateTimeFr, formatRelativeTimeFr } from '../services/feed-format.service';
import { FeedAvatar } from './FeedAvatar';

const MAX_COMMENT_LENGTH = 400;

export interface RecoCommentsDrawerProps {
  post: SocialFeedPost | null;
  currentUserId: string;
  onClose: () => void;
  onSubmitComment: (postId: string, body: string, parentId?: string | null) => void;
  onToggleCommentLike?: (postId: string, commentId: string) => void;
  onOpenUserProfile: (userId: string) => void;
}

export const RecoCommentsDrawer: React.FC<RecoCommentsDrawerProps> = ({
  post,
  currentUserId,
  onClose,
  onSubmitComment,
  onToggleCommentLike,
  onOpenUserProfile,
}) => {
  const [draft, setDraft] = useState('');
  const [policyConfirmedForDraft, setPolicyConfirmedForDraft] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<{ id: string; authorName: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reportedCommentIds, setReportedCommentIds] = useState<Record<string, boolean>>({});
  const inputRef = useRef<HTMLInputElement | null>(null);

  const draftPolicyCheck = useMemo(() => detectLinksOrScriptsPreview(draft), [draft]);
  const needsDraftPolicyConfirm =
    draftPolicyCheck.hasViolation && policyConfirmedForDraft !== draft.trim();

  useEffect(() => {
    if (!post) {
      setReplyingTo(null);
      setDraft('');
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [post?.id]);

  const { rootComments, repliesByParentId } = useMemo(() => {
    const roots: FeedCommentItem[] = [];
    const byParent = new Map<string, FeedCommentItem[]>();
    if (!post) return { rootComments: roots, repliesByParentId: byParent };
    for (const item of post.comments) {
      if (!item.parentId) {
        roots.push(item);
      } else {
        const list = byParent.get(item.parentId) ?? [];
        list.push(item);
        byParent.set(item.parentId, list);
      }
    }
    return { rootComments: roots, repliesByParentId: byParent };
  }, [post]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!post || !trimmed || submitting) return;
    if (draftPolicyCheck.hasViolation && policyConfirmedForDraft !== trimmed) {
      setPolicyConfirmedForDraft(trimmed);
      return;
    }
    setSubmitting(true);
    onSubmitComment(post.id, draft, replyingTo?.id ?? null);
    setDraft('');
    setPolicyConfirmedForDraft(null);
    setReplyingTo(null);
    window.setTimeout(() => setSubmitting(false), 160);
  };

  const startReply = (root: FeedCommentItem) => {
    setReplyingTo({ id: root.id, authorName: root.authorName });
    window.setTimeout(() => inputRef.current?.focus(), 30);
  };

  const renderCommentRow = (c: FeedCommentItem, isReply: boolean) => {
    const liked = c.likedByUserIds.includes(currentUserId);
    const relTime = formatRelativeTimeFr(c.createdAtIso) || c.createdAtLabel;
    const exactTime = formatExactDateTimeFr(c.createdAtIso);

    return (
      <div key={c.id} className="flex items-start gap-2.5">
        <button
          type="button"
          onClick={() => { onClose(); onOpenUserProfile(c.authorId); }}
          aria-label={`Voir le profil de ${c.authorName}`}
          className="shrink-0 mt-0.5 rounded-full focus-visible:outline-2 focus-visible:outline-[#DE1B34] cursor-pointer"
        >
          <FeedAvatar initials={c.authorAvatar} size="sm" />
        </button>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => { onClose(); onOpenUserProfile(c.authorId); }}
              className="text-xs font-semibold text-[#F4F5F7] hover:underline truncate cursor-pointer"
            >
              {c.authorName}
            </button>
            <span className="text-[11px] text-[#6B7285]" aria-hidden="true">·</span>
            <time dateTime={c.createdAtIso} title={exactTime} className="text-[11px] text-[#6B7285] shrink-0 tabular-nums">
              {relTime}
            </time>
          </div>

          <p className="text-[13.5px] leading-relaxed text-[#E6E8EE] break-words">
            <CensoredSafeText text={c.body} approvedByAdmin={Boolean(c.censorApprovedByAdmin)} />
          </p>

          <div className="flex items-center gap-3 pt-0.5">
            {onToggleCommentLike && post && (
              <button
                type="button"
                onClick={() => onToggleCommentLike(post.id, c.id)}
                aria-pressed={liked}
                aria-label={`Aimer le commentaire de ${c.authorName} (${c.likedByUserIds.length})`}
                className={`inline-flex items-center gap-1 text-xs py-1 transition-colors duration-150 cursor-pointer ${
                  liked ? 'text-[#DE1B34] font-medium' : 'text-[#8F96A8] hover:text-[#F4F5F7]'
                }`}
              >
                <ThumbsUp className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} strokeWidth={1.5} />
                <span className="tabular-nums">{c.likedByUserIds.length}</span>
              </button>
            )}

            {!isReply && (
              <button
                type="button"
                onClick={() => startReply(c)}
                className="inline-flex items-center gap-1 text-xs py-1 text-[#8F96A8] hover:text-[#F4F5F7] transition-colors duration-150 cursor-pointer"
              >
                <CornerDownRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Répondre</span>
              </button>
            )}

            {post && c.authorId !== currentUserId && (
              <button
                type="button"
                disabled={Boolean(reportedCommentIds[c.id])}
                onClick={() => {
                  setReportedCommentIds((prev) => ({ ...prev, [c.id]: true }));
                  void reportSharedFeedCommentRemote({
                    postId: post.id,
                    commentId: c.id,
                    reasonId: 'ABUSIVE_COMMENT',
                    commentAuthorId: c.authorId,
                    commentAuthorName: c.authorName,
                    commentBody: c.body,
                    postTitle: post.target.title,
                  });
                }}
                aria-label={`Signaler le commentaire de ${c.authorName}`}
                className={`inline-flex items-center gap-1 text-xs py-1 transition-colors duration-150 ${
                  reportedCommentIds[c.id]
                    ? 'text-amber-300 cursor-default'
                    : 'text-[#6B7285] hover:text-[#F87171] cursor-pointer'
                }`}
              >
                <Flag className="w-3 h-3" strokeWidth={1.6} aria-hidden="true" />
                <span>{reportedCommentIds[c.id] ? 'Signalé' : 'Signaler'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <AccessibleModal
      isOpen={Boolean(post)}
      onClose={onClose}
      title={post ? `Commentaires sur ${post.target.title}` : 'Commentaires'}
      description="Discussion de la communauté autour de la publication"
      contentClassName="w-full max-w-lg max-h-[84dvh] rounded-t-3xl sm:rounded-2xl bg-[#0D1018] border border-white/[0.1] flex flex-col overflow-hidden focus:outline-none"
    >
      {post && (
        <>
          <div className="px-4 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#F4F5F7] truncate tabular-nums">
                Commentaires ({post.comments.length})
              </h3>
              <p className="text-xs text-[#8F96A8] truncate">
                Autour de « {post.target.title} »
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer les commentaires"
              className="w-10 h-10 rounded-xl text-[#8F96A8] hover:text-[#F4F5F7] hover:bg-white/[0.06] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
            {rootComments.length === 0 ? (
              <p className="text-xs text-[#8F96A8] text-center py-10">
                Aucun commentaire pour le moment. Donnez le premier avis sur « {post.target.title} ».
              </p>
            ) : (
              rootComments.map((root) => {
                const replies = repliesByParentId.get(root.id) ?? [];
                return (
                  <div key={root.id} className="space-y-3">
                    {renderCommentRow(root, false)}
                    {replies.length > 0 && (
                      <div className="ml-4 pl-3 border-l border-white/[0.08] space-y-3">
                        {replies.map((reply) => renderCommentRow(reply, true))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={handleSend} className="p-3.5 border-t border-white/[0.08] bg-[#090B11] space-y-2 shrink-0">
            {replyingTo && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#131722] text-xs text-[#C9CED9]">
                <span className="truncate">
                  Réponse à <strong className="font-semibold text-[#F4F5F7]">{replyingTo.authorName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  aria-label="Annuler la réponse"
                  className="text-[#8F96A8] hover:text-[#F4F5F7] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
            )}

            {draftPolicyCheck.hasViolation && (
              <div
                role="alert"
                data-testid="comment-policy-warning"
                className={`rounded-xl border px-3 py-2 text-[11px] space-y-0.5 ${
                  draftPolicyCheck.hasScripts
                    ? 'bg-rose-500/15 border-rose-500/45 text-rose-100'
                    : 'bg-amber-500/12 border-amber-400/45 text-amber-100'
                }`}
              >
                <div className="flex items-center gap-1.5 font-extrabold">
                  {draftPolicyCheck.hasScripts ? (
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {draftPolicyCheck.hasScripts
                      ? 'Interdit : script/code détecté'
                      : 'Interdit : lien externe détecté'}
                  </span>
                </div>
                <p className="opacity-90 leading-snug">
                  Non conforme à notre politique. Si vous publiez quand même, il sera chiffré/flouté (non cliquable)
                  et signalé automatiquement aux administrateurs.
                </p>
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                maxLength={MAX_COMMENT_LENGTH}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (policyConfirmedForDraft) setPolicyConfirmedForDraft(null);
                }}
                placeholder={
                  replyingTo
                    ? `Répondre à ${replyingTo.authorName}…`
                    : `Donner votre avis sur ${post.target.title}…`
                }
                className="flex-1 min-w-0 min-h-[44px] bg-[#131722] border border-white/[0.1] rounded-xl px-3.5 text-sm text-[#F4F5F7] placeholder-[#6B7285] focus:outline-none focus:border-[#DE1B34]"
              />
              <button
                type="submit"
                disabled={!draft.trim() || submitting}
                aria-label="Publier le commentaire"
                className={`min-h-[44px] px-4 rounded-xl disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors duration-150 cursor-pointer ${
                  draftPolicyCheck.hasViolation
                    ? needsDraftPolicyConfirm
                      ? 'bg-amber-500 hover:bg-amber-400 text-[#080A0F] font-extrabold'
                      : 'bg-rose-600 hover:bg-rose-500 text-white font-extrabold'
                    : 'bg-[#DE1B34] hover:bg-[#c8182f] text-white'
                }`}
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>
                  {draftPolicyCheck.hasViolation
                    ? needsDraftPolicyConfirm
                      ? 'Continuer ?'
                      : 'Publier (censuré)'
                    : 'Publier'}
                </span>
              </button>
            </div>

            {draft.length > 320 && (
              <p className="text-[11px] text-[#8F96A8] text-right tabular-nums">
                {draft.length} / {MAX_COMMENT_LENGTH}
              </p>
            )}
          </form>
        </>
      )}
    </AccessibleModal>
  );
};
